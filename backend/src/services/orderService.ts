import type { DbClient } from '../db/pool.js';
import { query, withTransaction } from '../db/pool.js';
import { getEnv } from '../config/env.js';
import { HttpError, notFound } from '../lib/httpError.js';
import { calculateTotals, lineTotal } from '../lib/money.js';
import type { CreateOrderInput, OrderSource, OrderStatus } from '../schemas/index.js';
import { buildWhatsAppLink, formatQuoteMessage } from './whatsappFormatter.js';
import { releaseStock, reserveStock, type StockLine } from './inventoryService.js';

export interface OrderItem {
  productId: number;
  sku: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderSummary {
  id: number;
  code: string;
  quoteCode: string | null;
  status: OrderStatus;
  source: OrderSource;
  customerId: number;
  companyName: string;
  subtotal: number;
  igv: number;
  total: number;
  itemCount: number;
  expiresAt: string | null;
  isExpired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetail extends OrderSummary {
  notes: string | null;
  customer: {
    id: number;
    companyName: string;
    ruc: string;
    contactName: string;
    phone: string | null;
    email: string | null;
    city: string;
  };
  items: OrderItem[];
  links: {
    /** Ruta del frontend con la vista imprimible (window.print → PDF). */
    print: string;
    /** Enlace wa.me con la cotización/pedido formateado en soles. */
    whatsapp: string;
    whatsappText: string;
  };
}

/**
 * Transiciones permitidas. El stock solo se mueve al ENTRAR a confirmed
 * (salida) o al pasar de confirmed a cancelled (devolución).
 * quote → confirmed se hace con POST /orders/:id/convert.
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  quote: ['cancelled'],
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/**
 * Genera COT-2026-001 / PED-2026-001. El advisory lock (liberado al terminar
 * la transacción) serializa la numeración para no repetir códigos.
 */
export async function nextOrderCode(client: DbClient, prefix: 'COT' | 'PED'): Promise<string> {
  const year = new Date().getFullYear();
  const base = `${prefix}-${year}-`;
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [base]);
  const result = await client.query<{ last: number | null }>(
    `SELECT max(split_part(code, '-', 3)::int) AS last
     FROM orders WHERE code LIKE $1 || '%'`,
    [base],
  );
  // Los códigos convertidos conservan su COT en quote_code; también los contamos.
  const fromQuotes = await client.query<{ last: number | null }>(
    `SELECT max(split_part(quote_code, '-', 3)::int) AS last
     FROM orders WHERE quote_code LIKE $1 || '%'`,
    [base],
  );
  const last = Math.max(result.rows[0]?.last ?? 0, fromQuotes.rows[0]?.last ?? 0);
  return `${base}${String(last + 1).padStart(3, '0')}`;
}

/** Une líneas repetidas del mismo producto (p. ej. dos clics en "agregar"). */
export function mergeItems(items: Array<{ productId: number; quantity: number }>) {
  const merged = new Map<number, number>();
  for (const item of items) merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
  return [...merged].map(([productId, quantity]) => ({ productId, quantity }));
}

interface PricedProduct {
  id: number;
  sku: string;
  name: string;
  unit_price: string;
  active: boolean;
}

/**
 * Crea una cotización (quote), un pedido pendiente (pending) o un pedido
 * confirmado (confirmed). Todo ocurre en UNA transacción:
 *  1. Precios reales desde SQL (jamás los del frontend).
 *  2. Subtotal, IGV 18 % y total calculados en el servidor.
 *  3. INSERT en orders y order_items.
 *  4. Si es confirmed: descuento atómico de stock + OUT en el Kardex.
 *     Si algún SKU no alcanza → 409 y ROLLBACK completo.
 */
export async function createOrder(input: CreateOrderInput): Promise<OrderDetail> {
  const items = mergeItems(input.items);

  const orderId = await withTransaction(async (client) => {
    const customer = await client.query('SELECT id FROM customers WHERE id = $1', [input.customerId]);
    if (customer.rowCount === 0) throw new HttpError(422, 'INVALID_CUSTOMER', 'El cliente no existe');

    const products = await client.query<PricedProduct>(
      'SELECT id, sku, name, unit_price::text AS unit_price, active FROM products WHERE id = ANY($1::int[])',
      [items.map((item) => item.productId)],
    );
    const byId = new Map(products.rows.map((product) => [product.id, product]));
    const missing = items.filter((item) => !byId.get(item.productId)?.active).map((item) => item.productId);
    if (missing.length > 0) {
      throw new HttpError(422, 'INVALID_PRODUCT', `Productos inexistentes o inactivos: ${missing.join(', ')}`, {
        productIds: missing,
      });
    }

    const priced = items.map((item) => {
      const product = byId.get(item.productId)!;
      return { ...item, sku: product.sku, unitPrice: product.unit_price };
    });
    const totals = calculateTotals(priced);

    const isQuote = input.status === 'quote';
    const code = await nextOrderCode(client, isQuote ? 'COT' : 'PED');
    const validityDays = getEnv().QUOTE_VALIDITY_DAYS;

    const inserted = await client.query<{ id: number }>(
      `INSERT INTO orders (code, customer_id, status, source, subtotal, igv, total, notes, expires_at)
       VALUES ($1, $2, $3::order_status, $4::order_source, $5, $6, $7, $8,
               CASE WHEN $3::order_status = 'quote' THEN now() + make_interval(days => $9::int) ELSE NULL END)
       RETURNING id`,
      [
        code,
        input.customerId,
        input.status,
        input.source,
        totals.subtotal,
        totals.igv,
        totals.total,
        input.notes ?? null,
        validityDays,
      ],
    );
    const id = inserted.rows[0]!.id;

    await client.query(
      `INSERT INTO order_items (order_id, product_id, quantity, unit_price)
       SELECT $1, unnest($2::int[]), unnest($3::int[]), unnest($4::numeric[])`,
      [id, priced.map((p) => p.productId), priced.map((p) => p.quantity), priced.map((p) => p.unitPrice)],
    );

    if (input.status === 'confirmed') {
      await reserveStock(client, priced, id, `Salida por pedido ${code}`);
    }
    return id;
  });

  return getOrder(orderId);
}

async function lockOrder(client: DbClient, id: number) {
  const result = await client.query<{
    id: number;
    code: string;
    status: OrderStatus;
    expired: boolean;
  }>(
    `SELECT id, code, status, (expires_at IS NOT NULL AND expires_at < now()) AS expired
     FROM orders WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const order = result.rows[0];
  if (!order) throw notFound('Pedido');
  return order;
}

async function orderStockLines(client: DbClient, orderId: number): Promise<StockLine[]> {
  const result = await client.query<StockLine>(
    `SELECT oi.product_id AS "productId", p.sku, oi.quantity
     FROM order_items oi JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1`,
    [orderId],
  );
  return result.rows;
}

/**
 * Convierte una cotización vigente en pedido confirmado. Respeta el precio
 * cotizado (congelado en order_items) y valida stock en la misma transacción.
 */
export async function convertQuote(id: number): Promise<OrderDetail> {
  await withTransaction(async (client) => {
    const order = await lockOrder(client, id);
    if (order.status !== 'quote') {
      throw new HttpError(409, 'INVALID_STATUS', `${order.code} no es una cotización abierta (estado: ${order.status})`);
    }
    if (order.expired) {
      throw new HttpError(409, 'QUOTE_EXPIRED', `La cotización ${order.code} está vencida. Genera una nueva.`);
    }

    const newCode = await nextOrderCode(client, 'PED');
    await client.query(
      `UPDATE orders SET code = $1, quote_code = $2, status = 'confirmed', expires_at = NULL, updated_at = now()
       WHERE id = $3`,
      [newCode, order.code, id],
    );
    const lines = await orderStockLines(client, id);
    await reserveStock(client, lines, id, `Salida por pedido ${newCode} (desde ${order.code})`);
  });
  return getOrder(id);
}

/** Cambia el estado respetando TRANSITIONS y moviendo el Kardex cuando aplica. */
export async function updateOrderStatus(id: number, status: OrderStatus, reason?: string): Promise<OrderDetail> {
  await withTransaction(async (client) => {
    const order = await lockOrder(client, id);
    if (!canTransition(order.status, status)) {
      const hint = order.status === 'quote' && status === 'confirmed' ? ' Usa "Convertir a pedido".' : '';
      throw new HttpError(
        409,
        'INVALID_TRANSITION',
        `No se puede pasar ${order.code} de ${order.status} a ${status}.${hint}`,
      );
    }

    if (order.status === 'pending' && status === 'confirmed') {
      await reserveStock(client, await orderStockLines(client, id), id, `Salida por pedido ${order.code}`);
    }
    if (order.status === 'confirmed' && status === 'cancelled') {
      const why = reason ? `: ${reason}` : '';
      await releaseStock(client, await orderStockLines(client, id), id, `Devolución por anulación de ${order.code}${why}`);
    }

    await client.query('UPDATE orders SET status = $1::order_status, updated_at = now() WHERE id = $2', [status, id]);
  });
  return getOrder(id);
}

const SUMMARY_COLUMNS = `
  o.id, o.code, o.quote_code AS "quoteCode", o.status, o.source,
  o.customer_id AS "customerId", c.company_name AS "companyName",
  o.subtotal::float8 AS subtotal, o.igv::float8 AS igv, o.total::float8 AS total,
  (SELECT count(*)::int FROM order_items oi WHERE oi.order_id = o.id) AS "itemCount",
  o.expires_at AS "expiresAt",
  (o.status = 'quote' AND o.expires_at IS NOT NULL AND o.expires_at < now()) AS "isExpired",
  o.created_at AS "createdAt", o.updated_at AS "updatedAt"`;

export async function listOrders(filters: { status?: OrderStatus; customerId?: number; limit: number }) {
  const result = await query<OrderSummary>(
    `SELECT ${SUMMARY_COLUMNS}
     FROM orders o JOIN customers c ON c.id = o.customer_id
     WHERE ($1::order_status IS NULL OR o.status = $1)
       AND ($2::int IS NULL OR o.customer_id = $2)
     ORDER BY o.created_at DESC
     LIMIT $3`,
    [filters.status ?? null, filters.customerId ?? null, filters.limit],
  );
  return result.rows;
}

export async function getOrder(id: number): Promise<OrderDetail> {
  const head = await query<OrderSummary & { notes: string | null }>(
    `SELECT ${SUMMARY_COLUMNS}, o.notes FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = $1`,
    [id],
  );
  const order = head.rows[0];
  if (!order) throw notFound('Pedido');

  const [customer, items] = await Promise.all([
    query<OrderDetail['customer']>(
      `SELECT id, company_name AS "companyName", ruc, contact_name AS "contactName", phone, email, city
       FROM customers WHERE id = $1`,
      [order.customerId],
    ),
    query<Omit<OrderItem, 'lineTotal'>>(
      `SELECT oi.product_id AS "productId", p.sku, p.name, p.unit, oi.quantity, oi.unit_price::float8 AS "unitPrice"
       FROM order_items oi JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = $1 ORDER BY oi.id`,
      [id],
    ),
  ]);

  const detail = {
    ...order,
    customer: customer.rows[0]!,
    items: items.rows.map((item) => ({ ...item, lineTotal: lineTotal(item) })),
  };
  const whatsappText = formatQuoteMessage(detail);
  return {
    ...detail,
    links: { print: `/cotizaciones/${id}/imprimir`, whatsapp: buildWhatsAppLink(whatsappText), whatsappText },
  };
}

/** Busca por código exacto (PED-/COT-, incluido el COT de origen) o por empresa. */
export async function findOrders(codeOrCompany: string, limit = 5): Promise<OrderSummary[]> {
  const term = codeOrCompany.trim().toUpperCase();
  if (/^(PED|COT)-\d{4}-\d{1,4}$/.test(term)) {
    const [prefix, year, number] = term.split('-');
    const normalized = `${prefix}-${year}-${number!.padStart(3, '0')}`;
    const result = await query<OrderSummary>(
      `SELECT ${SUMMARY_COLUMNS} FROM orders o JOIN customers c ON c.id = o.customer_id
       WHERE o.code = $1 OR o.quote_code = $1`,
      [normalized],
    );
    return result.rows;
  }
  const result = await query<OrderSummary>(
    `SELECT ${SUMMARY_COLUMNS} FROM orders o JOIN customers c ON c.id = o.customer_id
     WHERE c.company_name ILIKE $1 OR c.ruc = $2
     ORDER BY o.created_at DESC LIMIT $3`,
    [`%${codeOrCompany.trim().replace(/[%_\\]/g, '\\$&')}%`, codeOrCompany.trim(), limit],
  );
  return result.rows;
}
