import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb, type FakeResult } from './helpers/fakePg.js';

vi.mock('pg', async () => (await import('./helpers/fakePg.js')).fakePgModule);

const { createApp } = await import('../src/app.js');
const app = createApp();

const PRODUCTS = [
  { id: 1, sku: 'CD-001', name: 'Disco de corte 4½"', unit_price: '3.90', active: true },
  { id: 10, sku: 'HE-004', name: 'Rotomartillo SDS Plus', unit_price: '699.00', active: true },
];
const STOCK: Record<number, number> = { 1: 850, 10: 3 };

/** Simula PostgreSQL para el flujo de creación de pedidos. */
function orderFlow(sql: string, params: unknown[]): FakeResult {
  if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return {};
  if (sql.startsWith('SELECT id FROM customers')) return { rows: [{ id: 1 }] };
  if (sql.startsWith('SELECT id, sku, name, unit_price')) return { rows: PRODUCTS };
  if (sql.includes('pg_advisory_xact_lock')) return { rows: [{}] };
  if (sql.includes('max(split_part')) return { rows: [{ last: 7 }] };
  if (sql.startsWith('INSERT INTO orders')) return { rows: [{ id: 99 }] };
  if (sql.startsWith('INSERT INTO order_items')) return { rowCount: 2 };
  if (sql.startsWith('UPDATE products SET stock = stock - $1')) {
    const [quantity, productId] = params as [number, number];
    // Igual que el WHERE stock >= $1 real: sin filas si no alcanza.
    if (STOCK[productId]! < quantity) return { rows: [], rowCount: 0 };
    return { rows: [{ id: productId, stock: STOCK[productId]! - quantity }] };
  }
  if (sql.startsWith('SELECT name, stock FROM products')) {
    const id = params[0] as number;
    return { rows: [{ name: PRODUCTS.find((p) => p.id === id)!.name, stock: STOCK[id] }] };
  }
  if (sql.startsWith('INSERT INTO inventory_movements')) return { rowCount: 1 };
  throw new Error(`SQL no esperado en la prueba: ${sql}`);
}

beforeEach(() => fakeDb.reset(orderFlow));

describe('POST /api/orders · transacción y stock', () => {
  it('hace ROLLBACK y responde 409 con el SKU que no alcanzó', async () => {
    const response = await request(app)
      .post('/api/orders')
      .send({ customerId: 1, status: 'confirmed', items: [{ productId: 1, quantity: 10 }, { productId: 10, quantity: 5 }] });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(response.body.error.details.shortages).toEqual([
      { productId: 10, sku: 'HE-004', name: 'Rotomartillo SDS Plus', requested: 5, available: 3 },
    ]);

    const statements = fakeDb.statements();
    expect(statements).toContain('BEGIN');
    expect(statements).toContain('ROLLBACK');
    expect(statements).not.toContain('COMMIT');
  });

  it('usa el precio de la base de datos e ignora el unitPrice enviado por el cliente', async () => {
    // Para 'quote' no se descuenta stock; la respuesta final requiere getOrder,
    // así que verificamos lo que se intentó insertar antes de cortar el flujo.
    fakeDb.reset((sql, params) => {
      if (sql.startsWith('SELECT o.id')) throw Object.assign(new Error('fin de la prueba'), { stop: true });
      return orderFlow(sql, params);
    });

    await request(app)
      .post('/api/orders')
      .send({ customerId: 1, status: 'quote', items: [{ productId: 1, quantity: 50, unitPrice: 0.01 }] });

    const insert = fakeDb.log.find((entry) => entry.sql.includes('INSERT INTO orders'))!;
    const [code, , status, , subtotal, igv, total] = insert.params;
    expect(code).toMatch(/^COT-\d{4}-008$/);
    expect(status).toBe('quote');
    expect([subtotal, igv, total]).toEqual([195, 35.1, 230.1]);
    expect(fakeDb.statements().some((sql) => sql.startsWith('UPDATE products'))).toBe(false);
  });
});

describe('Validación Zod en la frontera HTTP', () => {
  it('rechaza cantidades negativas o cero con 400 sin tocar la base de datos', async () => {
    const response = await request(app)
      .post('/api/orders')
      .send({ customerId: 1, items: [{ productId: 1, quantity: -3 }] });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0]).toMatchObject({ path: 'items.0.quantity' });
    expect(fakeDb.log).toHaveLength(0);
  });

  it('rechaza un estado inválido', async () => {
    const response = await request(app).patch('/api/orders/1/status').send({ status: 'entregado' });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('status');
  });

  it('valida el RUC: 11 dígitos y dígito verificador módulo 11', async () => {
    const base = { companyName: 'Empresa Prueba S.A.C.', contactName: 'Ana Prueba' };

    const short = await request(app).post('/api/customers').send({ ...base, ruc: '2045612378' });
    expect(short.status).toBe(400);
    expect(short.body.error.details[0].message).toMatch(/11 dígitos/);

    const badDigit = await request(app).post('/api/customers').send({ ...base, ruc: '20456123785' });
    expect(badDigit.status).toBe(400);
    expect(badDigit.body.error.details[0].message).toMatch(/verificador/);
    expect(fakeDb.log).toHaveLength(0);
  });

  it('rechaza filtros de query inválidos', async () => {
    const response = await request(app).get('/api/orders?status=archivado');
    expect(response.status).toBe(400);
  });

  it('responde 400 ante JSON malformado y 404 en rutas inexistentes', async () => {
    const malformed = await request(app).post('/api/orders').set('Content-Type', 'application/json').send('{mal');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_JSON');

    const missing = await request(app).get('/api/no-existe');
    expect(missing.status).toBe(404);
  });
});
