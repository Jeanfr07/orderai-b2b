import pg from 'pg';
import { getEnv } from '../config/env.js';

// NUMERIC llega como string desde pg; lo dejamos así y lo convertimos con
// lib/money.ts para no perder precisión. COUNT/BIGINT (OID 20) sí a número.
pg.types.setTypeParser(20, (value) => Number.parseInt(value, 10));

export type DbClient = Pick<pg.PoolClient, 'query'>;

let pool: pg.Pool | undefined;

export function getPool(): pg.Pool {
  if (!pool) {
    const env = getEnv();
    const isLocal = /localhost|127\.0\.0\.1/.test(env.DATABASE_URL);
    pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      // Neon exige TLS; en local no.
      ssl: isLocal ? undefined : { rejectUnauthorized: true },
      max: 5,
      idleTimeoutMillis: 30_000,
      // Neon puede tardar unos segundos en despertar tras 5 min inactivo.
      connectionTimeoutMillis: 15_000,
    });
    pool.on('error', (error) => {
      console.error('[db] error inesperado en cliente inactivo:', error.message);
    });
  }
  return pool;
}

/** Consulta simple fuera de transacción. Siempre parametrizada ($1, $2...). */
export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/**
 * Ejecuta `work` dentro de BEGIN/COMMIT. Cualquier error (incluido un
 * HttpError 409 por falta de stock) provoca ROLLBACK y se relanza.
 */
export async function withTransaction<T>(work: (client: DbClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
