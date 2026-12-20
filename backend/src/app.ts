import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { getEnv } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { adminRouter } from './routes/admin.js';
import { aiRouter } from './routes/ai.js';
import { customersRouter } from './routes/customers.js';
import { dashboardRouter } from './routes/dashboard.js';
import { healthRouter } from './routes/health.js';
import { inventoryRouter } from './routes/inventory.js';
import { ordersRouter } from './routes/orders.js';
import { categoriesRouter, productsRouter } from './routes/products.js';
import { webhooksRouter } from './routes/webhooks.js';

/**
 * Construye la app de Express SIN abrir puertos, para que Supertest pueda
 * probar las rutas directamente. server.ts es quien llama a listen().
 */
export function createApp(): Express {
  const env = getEnv();
  const app = express();

  // Render/Vercel ponen un proxy delante: necesario para que el rate limit use la IP real.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Sin Origin = curl, health checks de Render o Supertest.
        if (!origin || env.CORS_ORIGIN.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    res.json({ name: 'OrderAI B2B API', docs: '/api/health' });
  });

  app.use('/api/health', healthRouter);
  app.use('/api', apiLimiter);
  app.use('/api/categories', categoriesRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/inventory', inventoryRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/webhooks', webhooksRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
