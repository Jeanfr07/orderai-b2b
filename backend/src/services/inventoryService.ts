import type { DbClient } from '../db/pool.js';
import { query } from '../db/pool.js';
import { HttpError } from '../lib/httpError.js';

export interface StockLine {
  productId: number;
  sku: string;
  quantity: number;
}

export interface StockShortage {
  productId: number;
  sku: string;
  name: string;
  requested: number;
  available: number;
}

/**
 * Descuenta stock de forma ATÓMICA y registra la salida (OUT) en el Kardex.
 * El UPDATE solo afecta la fila si stock >= cantidad, así dos pedidos
 * simultáneos nunca pueden sobrevender. Si alguna línea no alcanza se lanza
 * 409 y withTransaction hace ROLLBACK de todo (pedido, ítems y movimientos).
 * Las líneas se procesan ordenadas por id para evitar deadlocks entre pedidos.
 */
export async function reserveStock(
  client: DbClient,
  lines: StockLine[],
  orderId: number,
  reason: string,
): Promise<void> {
  const sorted = [...lines].sort((a, b) => a.productId - b.productId);
  const shortages: StockShortage[] = [];

  for (const line of sorted) {
    const updated = await client.query<{ id: number; stock: number }>(
      `UPDATE products SET stock = stock - $1
       WHERE id = $2 AND stock >= $1
       RETURNING id, stock`,
      [line.quantity, line.productId],
    );

    if (updated.rowCount === 0) {
      const current = await client.query<{ name: string; stock: number }>(
        'SELECT name, stock FROM products WHERE id = $1',
        [line.productId],
      );
      shortages.push({
        productId: line.productId,
        sku: line.sku,
        name: current.rows[0]?.name ?? line.sku,
        requested: line.quantity,
        available: current.rows[0]?.stock ?? 0,
      });
      continue;
    }

    await client.query(
      `INSERT INTO inventory_movements (product_id, order_id, movement_type, quantity, balance_after, reason)
       VALUES ($1, $2, 'OUT', $3, $4, $5)`,
      [line.productId, orderId, -line.quantity, updated.rows[0]!.stock, reason],
    );
  }

  if (shortages.length > 0) {
    const detail = shortages.map((s) => `${s.sku} (pides ${s.requested}, hay ${s.available})`).join(', ');
    throw new HttpError(409, 'INSUFFICIENT_STOCK', `Stock insuficiente para: ${detail}`, { shortages });
  }
}

/** Devuelve al inventario las unidades de un pedido anulado (IN en el Kardex). */
export async function releaseStock(
  client: DbClient,
  lines: StockLine[],
  orderId: number,
  reason: string,
): Promise<void> {
  const sorted = [...lines].sort((a, b) => a.productId - b.productId);
  for (const line of sorted) {
    const updated = await client.query<{ stock: number }>(
      'UPDATE products SET stock = stock + $1 WHERE id = $2 RETURNING stock',
      [line.quantity, line.productId],
    );
    await client.query(
      `INSERT INTO inventory_movements (product_id, order_id, movement_type, quantity, balance_after, reason)
       VALUES ($1, $2, 'IN', $3, $4, $5)`,
      [line.productId, orderId, line.quantity, updated.rows[0]!.stock, reason],
    );
  }
}

export interface MovementRow {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  orderId: number | null;
  orderCode: string | null;
  movementType: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export async function listMovements(filters: { productId?: number; limit: number }): Promise<MovementRow[]> {
  const result = await query<MovementRow>(
    `SELECT m.id, m.product_id AS "productId", p.sku, p.name AS "productName",
            m.order_id AS "orderId", o.code AS "orderCode",
            m.movement_type AS "movementType", m.quantity, m.balance_after AS "balanceAfter",
            m.reason, m.created_at AS "createdAt"
     FROM inventory_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN orders o ON o.id = m.order_id
     WHERE ($1::int IS NULL OR m.product_id = $1)
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $2`,
    [filters.productId ?? null, filters.limit],
  );
  return result.rows;
}
