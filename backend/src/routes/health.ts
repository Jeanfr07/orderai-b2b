import { Router } from 'express';
import { getEnv } from '../config/env.js';
import { query } from '../db/pool.js';

export const healthRouter = Router();

/** Estado de la API + ping ligero a PostgreSQL (SELECT 1). */
healthRouter.get('/', async (_req, res) => {
  const started = performance.now();
  try {
    await query('SELECT 1');
    res.json({
      status: 'ok',
      db: 'up',
      dbLatencyMs: Math.round(performance.now() - started),
      model: getEnv().GEMINI_MODEL,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'down', timestamp: new Date().toISOString() });
  }
});
