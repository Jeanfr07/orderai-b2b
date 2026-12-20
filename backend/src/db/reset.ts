import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool } from './pool.js';

const here = dirname(fileURLToPath(import.meta.url));

/** Ejecuta schema.sql + seed.sql (funciona desde src/ con tsx y desde dist/). */
export async function resetDemoData(): Promise<void> {
  const [schema, seed] = await Promise.all([
    readFile(join(here, 'schema.sql'), 'utf8'),
    readFile(join(here, 'seed.sql'), 'utf8'),
  ]);
  const client = await getPool().connect();
  try {
    await client.query(schema);
    await client.query(seed);
  } finally {
    client.release();
  }
}
