import type { MovementType, OrderSource, OrderStatus } from '../types';

const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', minimumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });
const date = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'America/Lima' });
const integer = new Intl.NumberFormat('es-PE');

/** 1234.5 → "S/ 1,234.50" */
export const formatSoles = (value: number) => soles.format(value).replace(/\u00a0/g, ' ');
export const formatDateTime = (value: string) => dateTime.format(new Date(value));
export const formatDate = (value: string) => date.format(new Date(value));
export const formatInt = (value: number) => integer.format(value);

/** Vista previa en el carrito. El servidor SIEMPRE recalcula con precios de la base de datos. */
export function previewTotals(lines: Array<{ unitPrice: number; quantity: number }>) {
  const subtotalCents = lines.reduce((sum, line) => sum + line.quantity * Math.round(line.unitPrice * 100), 0);
  const igvCents = Math.round(subtotalCents * 0.18);
  return { subtotal: subtotalCents / 100, igv: igvCents / 100, total: (subtotalCents + igvCents) / 100 };
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  quote: 'Cotización',
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  shipped: 'Despachado',
  cancelled: 'Anulado',
};

export const SOURCE_LABEL: Record<OrderSource, string> = {
  web: 'Web',
  ai_assistant: 'Asistente IA',
  whatsapp_sim: 'WhatsApp',
};

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  IN: 'Entrada',
  OUT: 'Salida',
  ADJUSTMENT: 'Ajuste',
};

/**
 * Color por canal (identidad, no rango): slots 1-3 de la paleta categórica
 * validada (azul, naranja, aqua). Se usan igual en badges y en el gráfico.
 */
export const SOURCE_COLOR: Record<OrderSource, string> = {
  web: '#257de0',
  ai_assistant: '#f47230',
  whatsapp_sim: '#00b894',
};
