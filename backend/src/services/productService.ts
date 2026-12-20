import { query, withTransaction } from '../db/pool.js';
import { HttpError, notFound } from '../lib/httpError.js';
import type { CreateProductInput, StockAdjustmentInput } from '../schemas/index.js';

export interface Product {
  id: number;
  sku: string;
  name: string;
  categoryId: number;
  categoryName: string;
  unit: string;
  unitPrice: number;
  stock: number;
  minStock: number;
  imageUrl: string | null;
  active: boolean;
  lowStock: boolean;
}

const PRODUCT_COLUMNS = `
  p.id, p.sku, p.name, p.category_id AS "categoryId", c.name AS "categoryName",
  p.unit, p.unit_price::float8 AS "unitPrice", p.stock, p.min_stock AS "minStock",
  p.image_url AS "imageUrl", p.active, (p.stock <= p.min_stock) AS "lowStock"`;

export interface ProductFilters {
  search?: string;
  category?: number;
  lowStock?: boolean;
  limit?: number;
}

/** Búsqueda por nombre, SKU o categoría (ILIKE parametrizado, nunca concatenado). */
export async function listProducts(filters: ProductFilters = {}): Promise<Product[]> {
  const search = filters.search ? `%${filters.search.replace(/[%_\\]/g, '\\$&')}%` : null;
  const result = await query<Product>(
    `SELECT ${PRODUCT_COLUMNS}
     FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.active
       AND ($1::text IS NULL OR p.name ILIKE $1 OR p.sku ILIKE $1 OR c.name ILIKE $1)
       AND ($2::int IS NULL OR p.category_id = $2)
       AND ($3::boolean IS NOT TRUE OR p.stock <= p.min_stock)
     ORDER BY (p.stock <= p.min_stock) DESC, p.sku
     LIMIT $4`,
    [search, filters.category ?? null, filters.lowStock ?? null, filters.limit ?? 200],
  );
  return result.rows;
}

export async function getProduct(id: number): Promise<Product> {
  const result = await query<Product>(
    `SELECT ${PRODUCT_COLUMNS} FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = $1`,
    [id],
  );
  const product = result.rows[0];
  if (!product) throw notFound('Producto');
  return product;
}

export async function listCategories(): Promise<Array<{ id: number; name: string; productCount: number }>> {
  const result = await query<{ id: number; name: string; productCount: number }>(
    `SELECT c.id, c.name, count(p.id)::int AS "productCount"
     FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.active
     GROUP BY c.id ORDER BY c.id`,
  );
  return result.rows;
}

/** Alta rápida de producto: si trae stock inicial genera un IN en el Kardex. */
export async function createProduct(input: CreateProductInput): Promise<Product> {
  const id = await withTransaction(async (client) => {
    const category = await client.query('SELECT 1 FROM categories WHERE id = $1', [input.categoryId]);
    if (category.rowCount === 0) throw new HttpError(422, 'INVALID_CATEGORY', 'La categoría no existe');

    const inserted = await client.query<{ id: number }>(
      `INSERT INTO products (sku, name, category_id, unit, unit_price, stock, min_stock, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        input.sku,
        input.name,
        input.categoryId,
        input.unit,
        input.unitPrice,
        input.stock,
        input.minStock,
        input.imageUrl ?? null,
      ],
    );
    const productId = inserted.rows[0]!.id;

    if (input.stock > 0) {
      await client.query(
        `INSERT INTO inventory_movements (product_id, movement_type, quantity, balance_after, reason)
         VALUES ($1, 'IN', $2, $2, 'Stock inicial (alta de producto)')`,
        [productId, input.stock],
      );
    }
    return productId;
  });
  return getProduct(id);
}

/**
 * Ajuste manual: IN suma unidades; ADJUSTMENT aplica un delta con signo
 * (p. ej. -2 por merma). El WHERE stock + delta >= 0 impide saldos negativos.
 */
export async function adjustStock(productId: number, input: StockAdjustmentInput): Promise<Product> {
  await withTransaction(async (client) => {
    const updated = await client.query<{ stock: number }>(
      `UPDATE products SET stock = stock + $1
       WHERE id = $2 AND stock + $1 >= 0
       RETURNING stock`,
      [input.quantity, productId],
    );
    if (updated.rowCount === 0) {
      const exists = await client.query<{ stock: number }>('SELECT stock FROM products WHERE id = $1', [productId]);
      if (exists.rowCount === 0) throw notFound('Producto');
      throw new HttpError(
        409,
        'INSUFFICIENT_STOCK',
        `El ajuste dejaría stock negativo (stock actual: ${exists.rows[0]!.stock})`,
      );
    }
    await client.query(
      `INSERT INTO inventory_movements (product_id, movement_type, quantity, balance_after, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [productId, input.type, input.quantity, updated.rows[0]!.stock, input.reason],
    );
  });
  return getProduct(productId);
}
