import { Router } from 'express';
import { writeLimiter } from '../middleware/rateLimit.js';
import {
  createProductSchema,
  idParamSchema,
  productQuerySchema,
  stockAdjustmentSchema,
} from '../schemas/index.js';
import { adjustStock, createProduct, getProduct, listCategories, listProducts } from '../services/productService.js';

export const productsRouter = Router();

productsRouter.get('/', async (req, res) => {
  const filters = productQuerySchema.parse(req.query);
  res.json({ data: await listProducts(filters) });
});

productsRouter.get('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ data: await getProduct(id) });
});

productsRouter.post('/', writeLimiter, async (req, res) => {
  const input = createProductSchema.parse(req.body);
  res.status(201).json({ data: await createProduct(input) });
});

/** Ajuste manual de stock → movimiento IN o ADJUSTMENT en el Kardex. */
productsRouter.patch('/:id/stock', writeLimiter, async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const input = stockAdjustmentSchema.parse(req.body);
  res.json({ data: await adjustStock(id, input) });
});

export const categoriesRouter = Router();

categoriesRouter.get('/', async (_req, res) => {
  res.json({ data: await listCategories() });
});
