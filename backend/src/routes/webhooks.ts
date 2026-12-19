import { Router } from 'express';
import { z } from 'zod';
import { getEnv } from '../config/env.js';
import { HttpError } from '../lib/httpError.js';
import { webhookLimiter } from '../middleware/rateLimit.js';
import { runAgent } from '../services/aiAgent.js';
import { findCustomerByHint } from '../services/customerService.js';
import { buildWhatsAppLink, formatQuoteMessage, toWhatsAppText } from '../services/whatsappFormatter.js';

export const webhooksRouter = Router();

/** Formato simple para el simulador de la app. */
const simpleMessageSchema = z.object({
  from: z.string().trim().regex(/^\d{8,15}$/, 'from debe ser un número en formato internacional (ej. 51900000101)'),
  text: z.string().trim().min(1).max(1000),
  name: z.string().trim().max(80).optional(),
  interactionId: z.string().trim().max(200).optional(),
});

/** Subconjunto del payload real de WhatsApp Cloud API (mensaje de texto entrante). */
const metaPayloadSchema = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              value: z.object({
                contacts: z.array(z.object({ profile: z.object({ name: z.string() }).optional() })).optional(),
                messages: z
                  .array(z.object({ from: z.string(), type: z.literal('text'), text: z.object({ body: z.string().min(1).max(1000) }) }))
                  .min(1),
              }),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});

export type IncomingMessage = z.infer<typeof simpleMessageSchema>;

/** Adaptador: normaliza cualquiera de los dos formatos a un mensaje interno. */
export function normalizeIncoming(body: unknown): IncomingMessage {
  const meta = metaPayloadSchema.safeParse(body);
  if (meta.success) {
    const value = meta.data.entry[0]!.changes[0]!.value;
    return simpleMessageSchema.parse({
      from: value.messages[0]!.from,
      text: value.messages[0]!.text.body,
      name: value.contacts?.[0]?.profile?.name,
    });
  }
  return simpleMessageSchema.parse(body);
}

/** Verificación estilo Meta (GET con hub.challenge) para cuando se conecte la API real. */
webhooksRouter.get('/whatsapp', (req, res) => {
  const token = getEnv().WHATSAPP_VERIFY_TOKEN;
  const mode = req.query['hub.mode'];
  const challenge = req.query['hub.challenge'];
  if (token && mode === 'subscribe' && req.query['hub.verify_token'] === token && typeof challenge === 'string') {
    res.type('text/plain').send(challenge);
    return;
  }
  throw new HttpError(403, 'FORBIDDEN', 'Token de verificación inválido');
});

/**
 * Webhook simulado de WhatsApp: reutiliza el MISMO agente de IA que el panel
 * web (canal whatsapp_sim) y devuelve el texto listo para WhatsApp + la
 * cotización estructurada si se generó una.
 */
webhooksRouter.post('/whatsapp', webhookLimiter, async (req, res) => {
  const incoming = normalizeIncoming(req.body);

  // Si el número pertenece a un cliente registrado, se lo damos como contexto al agente.
  const [customer] = await findCustomerByHint(incoming.from);
  const context = customer
    ? `[Mensaje de WhatsApp de ${customer.contactName}, de ${customer.companyName} (RUC ${customer.ruc}). Si pide cotizar sin indicar empresa, usa este cliente.]\n`
    : `[Mensaje de WhatsApp del número ${incoming.from}${incoming.name ? ` (${incoming.name})` : ''}, cliente no registrado.]\n`;

  const result = await runAgent({
    message: context + incoming.text,
    channel: 'whatsapp_sim',
    previousInteractionId: incoming.interactionId,
  });

  const reply = toWhatsAppText(result.reply);
  const quoteMessage = result.quote ? formatQuoteMessage(result.quote) : null;
  res.json({
    data: {
      to: incoming.from,
      customer: customer ? { id: customer.id, companyName: customer.companyName } : null,
      reply,
      quote: result.quote,
      quoteMessage,
      whatsappUrl: buildWhatsAppLink(quoteMessage ?? reply),
      toolCalls: result.toolCalls,
      interactionId: result.interactionId,
    },
  });
});
