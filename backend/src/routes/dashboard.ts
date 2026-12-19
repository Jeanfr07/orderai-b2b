import { Router } from 'express';
import { z } from 'zod';
import { getDashboardSummary } from '../services/dashboardService.js';

export const dashboardRouter = Router();

const summaryQuery = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });

dashboardRouter.get('/summary', async (req, res) => {
  const { days } = summaryQuery.parse(req.query);
  res.json({ data: await getDashboardSummary(days) });
});
