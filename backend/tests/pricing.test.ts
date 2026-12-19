import { describe, expect, it } from 'vitest';
import { calculateTotals, formatSoles, lineTotal, round2, toCents } from '../src/lib/money.js';

describe('cálculo de subtotal, IGV 18 % y total', () => {
  it('suma líneas y aplica IGV 18 % sobre el subtotal', () => {
    const totals = calculateTotals([
      { quantity: 50, unitPrice: 3.9 }, // 195.00
      { quantity: 20, unitPrice: '12.90' }, // 258.00 (NUMERIC llega como string desde pg)
    ]);
    expect(totals).toEqual({ subtotal: 453, igv: 81.54, total: 534.54 });
  });

  it('redondea el IGV a 2 decimales (half-up)', () => {
    // 0.25 × 18 % = 0.045 → 0.05
    expect(calculateTotals([{ quantity: 1, unitPrice: 0.25 }])).toEqual({ subtotal: 0.25, igv: 0.05, total: 0.3 });
    // 3 × 0.85 = 2.55 → IGV 0.459 → 0.46
    expect(calculateTotals([{ quantity: 3, unitPrice: 0.85 }])).toEqual({ subtotal: 2.55, igv: 0.46, total: 3.01 });
  });

  it('evita errores de coma flotante trabajando en céntimos', () => {
    // En float puro 0.1 + 0.2 = 0.30000000000000004
    const totals = calculateTotals([
      { quantity: 1, unitPrice: 0.1 },
      { quantity: 1, unitPrice: 0.2 },
    ]);
    expect(totals.subtotal).toBe(0.3);
    expect(totals.total).toBe(round2(totals.subtotal + totals.igv));
    expect(lineTotal({ quantity: 1500, unitPrice: 0.85 })).toBe(1275);
    expect(toCents('699.00')).toBe(69_900);
  });

  it('total siempre es subtotal + IGV', () => {
    for (const price of [0.01, 1.99, 7.5, 89, 549, 1234.56]) {
      for (const quantity of [1, 3, 7, 1000]) {
        const { subtotal, igv, total } = calculateTotals([{ quantity, unitPrice: price }]);
        expect(toCents(total)).toBe(toCents(subtotal) + toCents(igv));
      }
    }
  });

  it('formatea en soles peruanos', () => {
    expect(formatSoles(1234.5)).toBe('S/ 1,234.50');
    expect(formatSoles('0.85')).toBe('S/ 0.85');
  });
});
