/**
 * Doble de prueba del driver `pg`. Sustituye a Pool para que el código REAL
 * de db/pool.ts (withTransaction con BEGIN/COMMIT/ROLLBACK) se ejecute sin
 * una base de datos. Cada prueba define cómo responder a cada SQL.
 */
export interface FakeResult {
  rows?: unknown[];
  rowCount?: number;
}

export type QueryHandler = (sql: string, params: unknown[]) => FakeResult | Promise<FakeResult>;

export const fakeDb = {
  handler: (() => ({ rows: [], rowCount: 0 })) as QueryHandler,
  log: [] as Array<{ sql: string; params: unknown[] }>,
  reset(handler: QueryHandler) {
    this.handler = handler;
    this.log = [];
  },
  /** SQL ejecutados, normalizados a una línea. */
  statements(): string[] {
    return this.log.map((entry) => entry.sql.replace(/\s+/g, ' ').trim());
  },
};

async function run(sql: string, params: unknown[] = []) {
  fakeDb.log.push({ sql, params });
  const result = await fakeDb.handler(sql.replace(/\s+/g, ' ').trim(), params);
  const rows = result.rows ?? [];
  return { rows, rowCount: result.rowCount ?? rows.length };
}

class FakePool {
  on() {
    return this;
  }
  query(sql: string, params?: unknown[]) {
    return run(sql, params);
  }
  async connect() {
    return { query: (sql: string, params?: unknown[]) => run(sql, params), release() {} };
  }
  async end() {}
}

export const fakePgModule = {
  default: { Pool: FakePool, types: { setTypeParser() {} } },
};
