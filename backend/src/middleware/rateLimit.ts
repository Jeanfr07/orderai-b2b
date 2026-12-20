import { rateLimit, type Options } from 'express-rate-limit';

const message = (text: string) => ({ error: { code: 'RATE_LIMITED', message: text } });

const base: Partial<Options> = {
  standardHeaders: 'draft-8',
  legacyHeaders: false,
};

/** Límite general para toda la API. */
export const apiLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 600,
  message: message('Demasiadas peticiones. Intenta en unos minutos.'),
});

/** 20 req/min en el agente de IA: protege la cuota gratuita de AI Studio. */
export const aiLimiter = rateLimit({
  ...base,
  windowMs: 60 * 1000,
  limit: 20,
  message: message('Límite del asistente IA alcanzado (20 consultas por minuto). Espera un momento.'),
});

/** Webhook de WhatsApp simulado (también llama al agente). */
export const webhookLimiter = rateLimit({
  ...base,
  windowMs: 60 * 1000,
  limit: 20,
  message: message('Demasiados mensajes de WhatsApp simulados. Espera un momento.'),
});

/** Escrituras (crear pedidos, ajustar stock). */
export const writeLimiter = rateLimit({
  ...base,
  windowMs: 60 * 1000,
  limit: 60,
  message: message('Demasiadas operaciones de escritura. Espera un momento.'),
});

/** Restaurar datos demo: muy restringido. */
export const resetLimiter = rateLimit({
  ...base,
  windowMs: 10 * 60 * 1000,
  limit: 3,
  message: message('La demo ya se restauró hace poco. Intenta en 10 minutos.'),
});
