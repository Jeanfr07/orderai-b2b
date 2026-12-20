import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { closePool } from './db/pool.js';

let env;
try {
  env = getEnv();
} catch (error) {
  // Falla rápido y claro si falta DATABASE_URL, GEMINI_API_KEY, etc.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const app = createApp();
const server = app.listen(env.PORT, () => {
  console.log(`🚀 OrderAI B2B API escuchando en http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

const shutdown = (signal: string) => {
  console.log(`${signal} recibido, cerrando…`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
