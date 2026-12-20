/**
 * Cálculo monetario en céntimos enteros para evitar errores de coma flotante.
 * Precios de catálogo SIN IGV; IGV peruano 18 % redondeado a 2 decimales.
 */
export const IGV_RATE = 0.18;

export interface PricedLine {
  quantity: number;
  unitPrice: number | string;
}

export interface Totals {
  subtotal: number;
  igv: number;
  total: number;
}

/** Convierte un monto (number o NUMERIC de pg como string) a céntimos. */
export function toCents(amount: number | string): number {
  const value = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  if (!Number.isFinite(value)) throw new TypeError(`Monto inválido: ${amount}`);
  return Math.round(value * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/** Redondeo comercial (half-up) a 2 decimales. */
export function round2(value: number): number {
  return fromCents(Math.round((value + Number.EPSILON) * 100));
}

export function lineTotal(line: PricedLine): number {
  return fromCents(line.quantity * toCents(line.unitPrice));
}

/** Subtotal = Σ(cantidad × precio); IGV = 18 % del subtotal; total = subtotal + IGV. */
export function calculateTotals(lines: PricedLine[]): Totals {
  const subtotalCents = lines.reduce((sum, line) => sum + line.quantity * toCents(line.unitPrice), 0);
  const igvCents = Math.round(subtotalCents * IGV_RATE);
  return {
    subtotal: fromCents(subtotalCents),
    igv: fromCents(igvCents),
    total: fromCents(subtotalCents + igvCents),
  };
}

const solesFormatter = new Intl.NumberFormat('es-PE', {
  style: 'currency',
  currency: 'PEN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 1234.5 → "S/ 1,234.50" */
export function formatSoles(amount: number | string): string {
  const value = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  return solesFormatter.format(value).replace(/\u00a0/g, ' ');
}
