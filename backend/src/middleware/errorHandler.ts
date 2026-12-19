import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../lib/httpError.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/** Errores de PostgreSQL que sí podemos explicar sin filtrar detalles internos. */
const PG_ERRORS: Record<string, { status: number; code: string; message: string }> = {
  '23505': { status: 409, code: 'DUPLICATE', message: 'El registro ya existe (valor único duplicado)' },
  '23503': { status: 422, code: 'INVALID_REFERENCE', message: 'Referencia inexistente' },
  '23514': { status: 409, code: 'CONSTRAINT_VIOLATION', message: 'La operación viola una regla de negocio' },
};

export const notFoundHandler: RequestHandler = (req, res) => {
  const body: ErrorBody = { error: { code: 'NOT_FOUND', message: `Ruta no encontrada: ${req.method} ${req.path}` } };
  res.status(404).json(body);
};

/**
 * Middleware global de errores. Express 5 propaga automáticamente los errores
 * de handlers async, así que no hace falta try/catch en cada ruta.
 * Nunca devuelve stack traces ni mensajes de PostgreSQL al cliente.
 */
export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  let status = 500;
  let body: ErrorBody = { error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' } };

  if (error instanceof HttpError) {
    status = error.status;
    body = { error: { code: error.code, message: error.message, details: error.details } };
  } else if (error instanceof ZodError) {
    status = 400;
    body = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Datos inválidos',
        details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    };
  } else if (error?.type === 'entity.parse.failed') {
    status = 400;
    body = { error: { code: 'INVALID_JSON', message: 'El cuerpo de la petición no es JSON válido' } };
  } else if (error?.type === 'entity.too.large') {
    status = 413;
    body = { error: { code: 'PAYLOAD_TOO_LARGE', message: 'El cuerpo de la petición es demasiado grande' } };
  } else if (typeof error?.code === 'string' && PG_ERRORS[error.code]) {
    const known = PG_ERRORS[error.code]!;
    status = known.status;
    body = { error: { code: known.code, message: known.message } };
  }

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}:`, error);
  }
  res.status(status).json(body);
};
