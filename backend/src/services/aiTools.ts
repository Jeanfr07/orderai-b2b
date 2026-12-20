import { z } from 'zod';
import { query } from '../db/pool.js';
import { HttpError } from '../lib/httpError.js';
import type { OrderSource } from '../schemas/index.js';
import { findCustomerByHint, listCustomers } from './customerService.js';
import { getDashboardSummary } from './dashboardService.js';
import { createOrder, findOrders, getOrder, type OrderDetail } from './orderService.js';
import { formatDatePe } from './whatsappFormatter.js';
import { getProduct, listProducts, type Product } from './productService.js';

/**
 * Herramientas tipadas que el modelo puede invocar (function calling).
 * El modelo NUNCA escribe SQL: solo elige una de estas 4 funciones y sus
 * argumentos se validan con Zod antes de tocar la base de datos.
 */

export const TOOL_DECLARATIONS = [
  {
    type: 'function' as const,
    name: 'search_products',
    description:
      'Busca productos del catálogo por nombre, SKU o categoría y devuelve precio unitario sin IGV y stock REAL. Úsala antes de cotizar o responder sobre disponibilidad.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Texto a buscar: nombre, SKU (ej. CD-001) o categoría. Vacío para listar.' },
        only_low_stock: { type: 'boolean', description: 'true para devolver solo productos en o bajo su stock mínimo.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_business_summary',
    description:
      'Lee los KPIs del negocio: ventas del mes y del periodo, cotizaciones abiertas, pedidos pendientes, SKUs críticos, ventas por canal y top 5 productos.',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Ventana en días para ventas por canal y top productos (1-365). Por defecto 30.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'get_order_status',
    description: 'Consulta el estado, total e ítems de un pedido (PED-AAAA-NNN) o cotización (COT-AAAA-NNN), o los últimos de una empresa.',
    parameters: {
      type: 'object',
      properties: {
        code_or_company: { type: 'string', description: 'Código PED-/COT- o parte de la razón social o RUC.' },
      },
      required: ['code_or_company'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_quote_draft',
    description:
      'Crea y guarda una cotización con precios e IGV calculados por el servidor. Valida stock real: si algún ítem no alcanza NO crea nada y devuelve los faltantes para que pidas confirmación al cliente.',
    parameters: {
      type: 'object',
      properties: {
        customer_hint: { type: 'string', description: 'Razón social, nombre de contacto o RUC del cliente.' },
        items: {
          type: 'array',
          description: 'Productos a cotizar.',
          items: {
            type: 'object',
            properties: {
              product: { type: 'string', description: 'SKU exacto (preferido) o nombre del producto.' },
              quantity: { type: 'integer', description: 'Cantidad entera mayor a 0.' },
            },
            required: ['product', 'quantity'],
          },
        },
        notes: { type: 'string', description: 'Observaciones opcionales para la cotización.' },
      },
      required: ['customer_hint', 'items'],
    },
  },
];

export type ToolName = (typeof TOOL_DECLARATIONS)[number]['name'];

const argSchemas = {
  search_products: z.object({
    query: z.string().max(80).default(''),
    only_low_stock: z.boolean().optional(),
  }),
  get_business_summary: z.object({ days: z.number().int().min(1).max(365).default(30) }),
  get_order_status: z.object({ code_or_company: z.string().trim().min(2).max(80) }),
  create_quote_draft: z.object({
    customer_hint: z.string().trim().min(2).max(120),
    items: z
      .array(z.object({ product: z.string().trim().min(1).max(120), quantity: z.number().int().positive().max(100_000) }))
      .min(1)
      .max(20),
    notes: z.string().trim().max(300).optional(),
  }),
} satisfies Record<ToolName, z.ZodType>;

export interface ToolContext {
  source: Extract<OrderSource, 'ai_assistant' | 'whatsapp_sim'>;
}

export interface ToolOutcome {
  /** Lo que ve el modelo (JSON serializable). */
  result: unknown;
  isError?: boolean;
  /** Cotización creada, para que el frontend pinte la tarjeta con botones. */
  quote?: OrderDetail;
}

const compactProduct = (p: Product) => ({
  sku: p.sku,
  name: p.name,
  category: p.categoryName,
  unit: p.unit,
  unit_price_sin_igv: p.unitPrice,
  stock: p.stock,
  min_stock: p.minStock,
  low_stock: p.lowStock,
});

/** Resuelve un producto por SKU exacto o, si no, por coincidencia de nombre. */
async function resolveProduct(text: string): Promise<{ product?: Product; candidates: Product[] }> {
  const sku = text.trim().toUpperCase();
  if (/^[A-Z]{2,4}-\d{3,5}$/.test(sku)) {
    const exact = await query<{ id: number }>('SELECT id FROM products WHERE sku = $1 AND active', [sku]);
    if (exact.rows[0]) {
      const product = await getProduct(exact.rows[0].id);
      return { product, candidates: [product] };
    }
  }
  let candidates = await listProducts({ search: text, limit: 5 });
  if (candidates.length === 0) {
    // Búsqueda por palabras: "discos de corte 4½" → todas las palabras significativas.
    const words = text.split(/\s+/).filter((word) => word.length >= 4);
    for (const word of words) {
      candidates = await listProducts({ search: word, limit: 5 });
      if (candidates.length > 0) break;
    }
  }
  return { product: candidates.length === 1 ? candidates[0] : undefined, candidates };
}

export async function executeTool(name: string, rawArgs: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  switch (name) {
    case 'search_products': {
      const args = argSchemas.search_products.parse(rawArgs ?? {});
      const products = await listProducts({ search: args.query || undefined, lowStock: args.only_low_stock, limit: 15 });
      return { result: { count: products.length, products: products.map(compactProduct) } };
    }

    case 'get_business_summary': {
      const args = argSchemas.get_business_summary.parse(rawArgs ?? {});
      return { result: await getDashboardSummary(args.days) };
    }

    case 'get_order_status': {
      const args = argSchemas.get_order_status.parse(rawArgs);
      const orders = await findOrders(args.code_or_company);
      if (orders.length === 0) return { result: { found: false, message: 'No se encontró ese pedido o cotización.' } };
      const first = orders[0]!;
      const detail = orders.length === 1 ? await getOrder(first.id) : undefined;
      return {
        result: {
          found: true,
          orders: orders.map((o) => ({
            code: o.code,
            quote_code: o.quoteCode,
            status: o.status,
            company: o.companyName,
            total_con_igv: o.total,
            fecha: formatDatePe(o.createdAt),
            vence_el: o.expiresAt ? formatDatePe(o.expiresAt) : null,
            expired: o.isExpired,
          })),
          items: detail?.items.map((i) => ({ sku: i.sku, name: i.name, quantity: i.quantity, unit_price: i.unitPrice })),
        },
      };
    }

    case 'create_quote_draft': {
      const args = argSchemas.create_quote_draft.parse(rawArgs);

      const customers = await findCustomerByHint(args.customer_hint);
      if (customers.length !== 1) {
        const options = customers.length > 1 ? customers : await listCustomers();
        return {
          isError: true,
          result: {
            status: customers.length > 1 ? 'ambiguous_customer' : 'customer_not_found',
            message: 'Pide al usuario que confirme el cliente (razón social o RUC).',
            options: options.map((c) => ({ company: c.companyName, ruc: c.ruc })),
          },
        };
      }
      const customer = customers[0]!;

      const resolved: Array<{ product: Product; quantity: number }> = [];
      const unresolved: Array<{ requested: string; candidates: Array<ReturnType<typeof compactProduct>> }> = [];
      for (const item of args.items) {
        const { product, candidates } = await resolveProduct(item.product);
        if (product) resolved.push({ product, quantity: item.quantity });
        else unresolved.push({ requested: item.product, candidates: candidates.map(compactProduct) });
      }
      if (unresolved.length > 0) {
        return {
          isError: true,
          result: {
            status: 'product_not_resolved',
            message: 'Usa el SKU exacto. Si hay varios candidatos, pregunta al usuario cuál desea.',
            unresolved,
          },
        };
      }

      const shortages = resolved
        .filter(({ product, quantity }) => quantity > product.stock)
        .map(({ product, quantity }) => ({ sku: product.sku, name: product.name, requested: quantity, available: product.stock }));
      if (shortages.length > 0) {
        return {
          isError: true,
          result: {
            status: 'insufficient_stock',
            message: 'No se creó la cotización. Informa los faltantes y pide confirmación para ajustar cantidades.',
            shortages,
          },
        };
      }

      try {
        const quote = await createOrder({
          customerId: customer.id,
          status: 'quote',
          source: ctx.source,
          items: resolved.map(({ product, quantity }) => ({ productId: product.id, quantity })),
          notes: args.notes,
        });
        return {
          quote,
          result: {
            status: 'created',
            code: quote.code,
            customer: quote.companyName,
            ruc: quote.customer.ruc,
            items: quote.items.map((i) => ({ sku: i.sku, name: i.name, quantity: i.quantity, unit_price: i.unitPrice, line_total: i.lineTotal })),
            subtotal: quote.subtotal,
            igv_18: quote.igv,
            total: quote.total,
            // Fecha en hora de Lima para que el modelo no la recalcule desde UTC.
            vence_el: quote.expiresAt ? formatDatePe(quote.expiresAt) : null,
          },
        };
      } catch (error) {
        if (error instanceof HttpError) return { isError: true, result: { status: 'error', message: error.message } };
        throw error;
      }
    }

    default:
      return { isError: true, result: { status: 'unknown_tool', message: `Herramienta desconocida: ${name}` } };
  }
}
