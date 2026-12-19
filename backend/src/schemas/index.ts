import { z } from 'zod';
import { isValidRuc } from '../lib/ruc.js';

/** Validación Zod de todo lo que entra por HTTP (body y query params). */

export const ORDER_STATUSES = ['quote', 'pending', 'confirmed', 'shipped', 'cancelled'] as const;
export const ORDER_SOURCES = ['web', 'ai_assistant', 'whatsapp_sim'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderSource = (typeof ORDER_SOURCES)[number];

const id = z.coerce.number().int('Debe ser entero').positive('Debe ser mayor a 0');

const booleanFlag = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

export const idParamSchema = z.object({ id });

// ---------------------------------------------------------------- productos
export const productQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  category: id.optional(),
  lowStock: booleanFlag.optional(),
});

const money = z
  .number({ error: 'Debe ser un número' })
  .positive('Debe ser mayor a 0')
  .max(1_000_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, { message: 'Máximo 2 decimales' });

export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,4}-\d{3,5}$/, 'SKU con formato XX-000 (ej. CD-007)'),
  name: z.string().trim().min(3).max(160),
  categoryId: id,
  unit: z.string().trim().min(1).max(16).default('und'),
  unitPrice: money,
  stock: z.number().int().min(0).max(1_000_000).default(0),
  minStock: z.number().int().min(0).max(1_000_000).default(0),
  imageUrl: z.url().max(500).optional(),
});
export type CreateProductInput = z.infer<typeof createProductSchema>;

export const stockAdjustmentSchema = z
  .object({
    type: z.enum(['IN', 'ADJUSTMENT']),
    quantity: z.number().int('La cantidad debe ser entera').refine((q) => q !== 0, 'La cantidad no puede ser 0'),
    reason: z.string().trim().min(3, 'Indica el motivo (mín. 3 caracteres)').max(200),
  })
  .refine((data) => data.type !== 'IN' || data.quantity > 0, {
    message: 'Una entrada (IN) debe tener cantidad positiva',
    path: ['quantity'],
  });
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;

// ---------------------------------------------------------------- clientes
export const rucSchema = z
  .string()
  .trim()
  .regex(/^\d{11}$/, 'El RUC debe tener exactamente 11 dígitos')
  .refine(isValidRuc, 'RUC inválido: dígito verificador incorrecto');

export const createCustomerSchema = z.object({
  companyName: z.string().trim().min(3).max(160),
  ruc: rucSchema,
  contactName: z.string().trim().min(3).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^51\d{9}$/, 'Teléfono en formato internacional 51XXXXXXXXX')
    .optional(),
  email: z.email('Correo inválido').max(160).optional(),
  city: z.string().trim().min(2).max(80).default('Arequipa'),
});
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const customerQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
});

// ---------------------------------------------------------------- pedidos
export const orderItemSchema = z.object({
  productId: id,
  quantity: z
    .number({ error: 'La cantidad debe ser un número' })
    .int('La cantidad debe ser entera')
    .positive('La cantidad debe ser mayor a 0')
    .max(100_000),
  // Cualquier unitPrice enviado por el cliente se descarta (Zod elimina claves desconocidas).
});

export const createOrderSchema = z.object({
  customerId: id,
  status: z.enum(['quote', 'pending', 'confirmed']).default('quote'),
  source: z.enum(ORDER_SOURCES).default('web'),
  items: z.array(orderItemSchema).min(1, 'Agrega al menos un producto').max(50),
  notes: z.string().trim().max(500).optional(),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const orderQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: `Estado inválido. Usa: ${ORDER_STATUSES.join(', ')}` }).optional(),
  customerId: id.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const updateStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'shipped', 'cancelled'], {
    error: 'Estado inválido. Usa: pending, confirmed, shipped o cancelled',
  }),
  reason: z.string().trim().max(200).optional(),
});

// ---------------------------------------------------------------- Kardex
export const movementQuerySchema = z.object({
  productId: id.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
