import { Router } from 'express';
import { writeLimiter } from '../middleware/rateLimit.js';
import { createCustomerSchema, customerQuerySchema } from '../schemas/index.js';
import { createCustomer, listCustomers } from '../services/customerService.js';

export const customersRouter = Router();

customersRouter.get('/', async (req, res) => {
  const { search } = customerQuerySchema.parse(req.query);
  res.json({ data: await listCustomers(search) });
});

customersRouter.post('/', writeLimiter, async (req, res) => {
  const input = createCustomerSchema.parse(req.body);
  res.status(201).json({ data: await createCustomer(input) });
});
