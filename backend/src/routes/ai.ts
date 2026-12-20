import { Router } from 'express';
import { z } from 'zod';
import { aiLimiter } from '../middleware/rateLimit.js';
import { runAgent } from '../services/aiAgent.js';

export const aiRouter = Router();

const chatSchema = z.object({
  message: z.string().trim().min(2, 'Escribe tu consulta').max(1000, 'Máximo 1000 caracteres'),
  // Continúa la conversación usando el estado guardado por la Interactions API.
  interactionId: z.string().trim().min(1).max(200).optional(),
});

/** Agente Gemini con function calling + rate limit estricto (20 req/min). */
aiRouter.post('/chat', aiLimiter, async (req, res) => {
  const { message, interactionId } = chatSchema.parse(req.body);
  const result = await runAgent({ message, channel: 'ai_assistant', previousInteractionId: interactionId });
  res.json({ data: result });
});
