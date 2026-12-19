import { Router } from 'express';
import { movementQuerySchema } from '../schemas/index.js';
import { listMovements } from '../services/inventoryService.js';

export const inventoryRouter = Router();

/** Kardex: GET /api/inventory/movements?productId=&limit= */
inventoryRouter.get('/movements', async (req, res) => {
  const filters = movementQuerySchema.parse(req.query);
  res.json({ data: await listMovements(filters) });
});
