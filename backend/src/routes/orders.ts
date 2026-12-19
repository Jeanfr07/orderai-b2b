import { Router } from 'express';
import { writeLimiter } from '../middleware/rateLimit.js';
import { createOrderSchema, idParamSchema, orderQuerySchema, updateStatusSchema } from '../schemas/index.js';
import { convertQuote, createOrder, getOrder, listOrders, updateOrderStatus } from '../services/orderService.js';

export const ordersRouter = Router();

ordersRouter.get('/', async (req, res) => {
  const filters = orderQuerySchema.parse(req.query);
  res.json({ data: await listOrders(filters) });
});

ordersRouter.get('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ data: await getOrder(id) });
});

/** status "quote" no toca stock; "confirmed" descuenta stock en transacción + Kardex. */
ordersRouter.post('/', writeLimiter, async (req, res) => {
  const input = createOrderSchema.parse(req.body);
  res.status(201).json({ data: await createOrder(input) });
});

ordersRouter.post('/:id/convert', writeLimiter, async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ data: await convertQuote(id) });
});

ordersRouter.patch('/:id/status', writeLimiter, async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { status, reason } = updateStatusSchema.parse(req.body);
  res.json({ data: await updateOrderStatus(id, status, reason) });
});
