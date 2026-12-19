import { formatSoles } from '../lib/money.js';

/**
 * Formatea cotizaciones y respuestas para WhatsApp (texto plano con *negritas*)
 * y arma enlaces wa.me prellenados. No depende de Meta Business API.
 */

export interface FormattableOrder {
  code: string;
  status: string;
  subtotal: number;
  igv: number;
  total: number;
  expiresAt: string | Date | null;
  customer: { companyName: string; ruc: string; contactName?: string };
  items: Array<{ sku: string; name: string; unit: string; quantity: number; unitPrice: number; lineTotal: number }>;
}

const dateFormatter = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Lima',
});

export function formatDatePe(value: string | Date): string {
  return dateFormatter.format(new Date(value));
}

export function formatQuoteMessage(order: FormattableOrder, companyName = 'OrderAI B2B'): string {
  const isQuote = order.code.startsWith('COT');
  const title = isQuote ? 'Cotización' : 'Pedido';
  const greeting = order.customer.contactName ? `Hola ${order.customer.contactName.split(' ')[0]}, ` : 'Hola, ';

  const lines = [
    `${greeting}te comparto ${isQuote ? 'la cotización' : 'el pedido'} de *${companyName}*:`,
    '',
    `*${title} ${order.code}*`,
    `Cliente: ${order.customer.companyName}`,
    `RUC: ${order.customer.ruc}`,
    '',
    ...order.items.map(
      (item) =>
        `• ${item.quantity} ${item.unit} × ${item.name} (${item.sku})\n   ${formatSoles(item.unitPrice)} c/u = ${formatSoles(item.lineTotal)}`,
    ),
    '',
    `Subtotal: ${formatSoles(order.subtotal)}`,
    `IGV (18 %): ${formatSoles(order.igv)}`,
    `*Total: ${formatSoles(order.total)}*`,
  ];
  if (isQuote && order.expiresAt) lines.push(`Válida hasta: ${formatDatePe(order.expiresAt)}`);
  lines.push('', isQuote ? 'Responde *CONFIRMO* para convertirla en pedido.' : 'Gracias por tu compra.');
  return lines.join('\n');
}

/** Convierte el Markdown típico de un LLM al formato de WhatsApp. */
export function toWhatsAppText(markdown: string): string {
  return markdown
    .replace(/\*\*(.+?)\*\*/g, '*$1*')
    .replace(/__(.+?)__/g, '_$1_')
    .replace(/^#{1,6}\s+(.+)$/gm, '*$1*')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Enlace wa.me con texto prellenado. Sin teléfono abre el selector de chats
 * (recomendado en la demo: los teléfonos de los clientes son ficticios).
 */
export function buildWhatsAppLink(text: string, phone?: string | null): string {
  const digits = phone?.replace(/\D/g, '') ?? '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
