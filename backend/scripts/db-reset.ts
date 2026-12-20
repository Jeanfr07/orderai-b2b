/**
 * npm run db:reset → recrea el esquema y carga los datos de demo.
 * Úsalo antes de una demo para dejar stock, pedidos y Kardex como nuevos.
 */
import { resetDemoData } from '../src/db/reset.js';
import { closePool } from '../src/db/pool.js';

try {
  await resetDemoData();
  console.log('✔ Base de datos reiniciada con datos de demo');
} catch (error) {
  console.error('✖ No se pudo reiniciar la base de datos:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closePool();
}
