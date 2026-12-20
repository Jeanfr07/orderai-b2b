import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from './helpers/fakePg.js';

vi.mock('pg', async () => (await import('./helpers/fakePg.js')).fakePgModule);

const { createApp } = await import('../src/app.js');
const app = createApp();

describe('GET /api/health', () => {
  it('responde ok cuando PostgreSQL contesta SELECT 1', async () => {
    fakeDb.reset(() => ({ rows: [{ '?column?': 1 }] }));
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', db: 'up', model: 'gemini-3.5-flash-lite' });
    expect(fakeDb.statements()).toEqual(['SELECT 1']);
  });

  it('responde 503 degradado si la base de datos no responde', async () => {
    fakeDb.reset(() => {
      throw new Error('connection refused');
    });
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ status: 'degraded', db: 'down' });
    // No filtra el error interno al cliente
    expect(JSON.stringify(response.body)).not.toContain('refused');
  });

  it('aplica cabeceras de seguridad de helmet y CORS restringido', async () => {
    fakeDb.reset(() => ({ rows: [{}] }));
    const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['x-content-type-options']).toBe('nosniff');

    const blocked = await request(app).get('/api/health').set('Origin', 'https://sitio-malicioso.example');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });
});
