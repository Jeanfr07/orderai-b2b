import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { getEnv } from '../config/env.js';
import { resetDemoData } from '../db/reset.js';
import { HttpError } from '../lib/httpError.js';
import { resetLimiter } from '../middleware/rateLimit.js';

export const adminRouter = Router();

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Botón "Restaurar datos demo". Siempre limitado a 3 llamadas cada 10 min.
 * Si DEMO_RESET_KEY está definida, además exige el header x-demo-key.
 */
adminRouter.post('/reset-demo', resetLimiter, async (req, res) => {
  const key = getEnv().DEMO_RESET_KEY;
  if (key && !sameSecret(String(req.get('x-demo-key') ?? ''), key)) {
    throw new HttpError(403, 'FORBIDDEN', 'Restaurar la demo requiere la clave de administrador');
  }
  await resetDemoData();
  res.json({ data: { ok: true } });
});
