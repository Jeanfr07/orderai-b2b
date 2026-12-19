import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Pruebas de integración contra PostgreSQL real. Se ejecutan solo si existe
 * TEST_DATABASE_URL (en CI lo provee un contenedor postgres:17). Cada corrida
 * recrea el esquema y el seed, así que NUNCA apuntes esto a Neon de producción.
 */
const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)('integración con PostgreSQL', async () => {
  const { createApp } = await import('../src/app.js');
  const { resetDemoData } = await import('../src/db/reset.js');
  const { closePool, query } = await import('../src/db/pool.js');
  const app = createApp();

  beforeAll(async () => {
    await resetDemoData();
  });
  afterAll(async () => {
    await closePool();
  });

  it('no sobrevende con pedidos simultáneos (descuento atómico)', async () => {
    // HE-004 tiene 3 unidades en el seed: 6 pedidos de 2 en paralelo → solo 1 entra.
    const product = await query<{ id: number }>("SELECT id FROM products WHERE sku = 'HE-004'");
    const productId = product.rows[0]!.id;
    const responses = await Promise.all(
      Array.from({ length: 6 }, () =>
        request(app).post('/api/orders').send({ customerId: 3, status: 'confirmed', items: [{ productId, quantity: 2 }] }),
      ),
    );
    const statuses = responses.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409, 409]);

    const stock = await query<{ stock: number }>('SELECT stock FROM products WHERE id = $1', [productId]);
    expect(stock.rows[0]!.stock).toBe(1);
  });

  it('cotización → pedido → anulación mantiene el Kardex cuadrado', async () => {
    const quote = await request(app).post('/api/orders').send({ customerId: 2, items: [{ productId: 7, quantity: 4 }] });
    expect(quote.status).toBe(201);
    expect(quote.body.data.code).toMatch(/^COT-\d{4}-\d{3}$/);
    expect(quote.body.data.links.whatsapp).toMatch(/^https:\/\/wa\.me\//);

    const converted = await request(app).post(`/api/orders/${quote.body.data.id}/convert`);
    expect(converted.status).toBe(200);
    expect(converted.body.data).toMatchObject({ status: 'confirmed', quoteCode: quote.body.data.code });

    const cancelled = await request(app).patch(`/api/orders/${quote.body.data.id}/status`).send({ status: 'cancelled' });
    expect(cancelled.status).toBe(200);

    // El último saldo del Kardex coincide con products.stock para TODOS los productos.
    const mismatches = await query(
      `SELECT p.sku FROM products p
       WHERE p.stock <> (SELECT balance_after FROM inventory_movements m
                         WHERE m.product_id = p.id ORDER BY created_at DESC, id DESC LIMIT 1)`,
    );
    expect(mismatches.rows).toEqual([]);
  });

  it('no permite convertir una cotización vencida', async () => {
    const expired = await query<{ id: number }>("SELECT id FROM orders WHERE code = 'COT-2026-003'");
    const response = await request(app).post(`/api/orders/${expired.rows[0]!.id}/convert`);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('QUOTE_EXPIRED');
  });

  it('calcula los KPIs del dashboard en SQL', async () => {
    const response = await request(app).get('/api/dashboard/summary');
    expect(response.status).toBe(200);
    expect(response.body.data.salesByChannel.map((c: { source: string }) => c.source)).toEqual(['web', 'ai_assistant', 'whatsapp_sim']);
    expect(response.body.data.topProducts.length).toBeLessThanOrEqual(5);
  });
});
