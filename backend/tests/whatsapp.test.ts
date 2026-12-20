import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentResult } from '../src/services/aiAgent.js';
import { buildWhatsAppLink, formatQuoteMessage, toWhatsAppText } from '../src/services/whatsappFormatter.js';
import { fakeDb } from './helpers/fakePg.js';

vi.mock('pg', async () => (await import('./helpers/fakePg.js')).fakePgModule);

// El CI nunca llama a Gemini: el agente se reemplaza por una respuesta fija.
const runAgent = vi.fn<(...args: unknown[]) => Promise<AgentResult>>();
vi.mock('../src/services/aiAgent.js', () => ({ runAgent: (...args: unknown[]) => runAgent(...args) }));

const { createApp } = await import('../src/app.js');
const app = createApp();

const quote = {
  id: 42,
  code: 'COT-2026-010',
  status: 'quote',
  subtotal: 453,
  igv: 81.54,
  total: 534.54,
  expiresAt: '2027-01-03T15:00:00.000Z',
  customer: { companyName: 'Minera Cerro Ficticio S.A.C.', ruc: '20456123784', contactName: 'Rosa Quispe' },
  items: [
    { sku: 'CD-001', name: 'Disco de corte metal 4½" x 1 mm', unit: 'und', quantity: 50, unitPrice: 3.9, lineTotal: 195 },
    { sku: 'SI-001', name: 'Guantes de cuero reforzado (par)', unit: 'par', quantity: 20, unitPrice: 12.9, lineTotal: 258 },
  ],
};

describe('whatsappFormatter', () => {
  it('arma el mensaje de cotización en soles con IGV y vencimiento', () => {
    const text = formatQuoteMessage(quote);
    expect(text).toContain('Hola Rosa, te comparto la cotización de *OrderAI B2B*');
    expect(text).toContain('*Cotización COT-2026-010*');
    expect(text).toContain('RUC: 20456123784');
    expect(text).toContain('• 50 und × Disco de corte metal 4½" x 1 mm (CD-001)');
    expect(text).toContain('S/ 3.90 c/u = S/ 195.00');
    expect(text).toContain('IGV (18 %): S/ 81.54');
    expect(text).toContain('*Total: S/ 534.54*');
    expect(text).toContain('Válida hasta: 03/01/2027');
  });

  it('usa el título Pedido para códigos PED sin línea de vencimiento', () => {
    const text = formatQuoteMessage({ ...quote, code: 'PED-2026-011', status: 'confirmed', expiresAt: null });
    expect(text).toContain('*Pedido PED-2026-011*');
    expect(text).not.toContain('Válida hasta');
  });

  it('genera enlaces wa.me con el texto codificado', () => {
    expect(buildWhatsAppLink('Total: S/ 10 & más')).toBe('https://wa.me/?text=Total%3A%20S%2F%2010%20%26%20m%C3%A1s');
    expect(buildWhatsAppLink('hola', '+51 900-000-101')).toBe('https://wa.me/51900000101?text=hola');
  });

  it('convierte Markdown del modelo a formato WhatsApp', () => {
    expect(toWhatsAppText('## Resumen\n**Total:** S/ 10\n- item')).toBe('*Resumen*\n*Total:* S/ 10\n• item');
  });
});

describe('POST /api/webhooks/whatsapp', () => {
  beforeEach(() => {
    runAgent.mockReset();
    // El número 51900000101 pertenece a un cliente registrado.
    fakeDb.reset((sql) =>
      sql.includes('FROM customers WHERE ruc = $1 OR phone = $1')
        ? {
            rows: [
              { id: 1, companyName: 'Minera Cerro Ficticio S.A.C.', ruc: '20456123784', contactName: 'Rosa Quispe', phone: '51900000101', email: null, city: 'Arequipa' },
            ],
          }
        : { rows: [] },
    );
  });

  it('reutiliza el agente en canal whatsapp_sim y devuelve texto + cotización', async () => {
    runAgent.mockResolvedValue({
      reply: '**Listo**, generé la cotización COT-2026-010.',
      quote: quote as unknown as AgentResult['quote'],
      toolCalls: [{ tool: 'create_quote_draft', args: {}, ok: true, ms: 12 }],
      interactionId: 'int_123',
      model: 'gemini-3.5-flash-lite',
    });

    const response = await request(app)
      .post('/api/webhooks/whatsapp')
      .send({ from: '51900000101', text: 'Cotízame 50 discos CD-001 y 20 guantes' });

    expect(response.status).toBe(200);
    const [input] = runAgent.mock.calls[0] as [{ message: string; channel: string }];
    expect(input.channel).toBe('whatsapp_sim');
    expect(input.message).toContain('Minera Cerro Ficticio S.A.C.');
    expect(input.message).toContain('Cotízame 50 discos');

    expect(response.body.data).toMatchObject({
      to: '51900000101',
      customer: { id: 1, companyName: 'Minera Cerro Ficticio S.A.C.' },
      reply: '*Listo*, generé la cotización COT-2026-010.',
      interactionId: 'int_123',
    });
    expect(response.body.data.quoteMessage).toContain('*Total: S/ 534.54*');
    expect(response.body.data.whatsappUrl).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });

  it('acepta el payload estilo WhatsApp Cloud API', async () => {
    runAgent.mockResolvedValue({ reply: 'Hola', quote: null, toolCalls: [], interactionId: null, model: 'm' });
    const response = await request(app)
      .post('/api/webhooks/whatsapp')
      .send({
        object: 'whatsapp_business_account',
        entry: [{ changes: [{ value: { contacts: [{ profile: { name: 'Rosa' } }], messages: [{ from: '51900000101', type: 'text', text: { body: '¿Tienen cascos?' } }] } }] }],
      });

    expect(response.status).toBe(200);
    expect((runAgent.mock.calls[0]![0] as { message: string }).message).toContain('¿Tienen cascos?');
  });

  it('rechaza mensajes inválidos sin llamar al agente', async () => {
    const response = await request(app).post('/api/webhooks/whatsapp').send({ from: 'abc', text: '' });
    expect(response.status).toBe(400);
    expect(runAgent).not.toHaveBeenCalled();
  });
});
