import { describe, expect, it } from 'vitest';
import { formatSoles, previewTotals, SOURCE_COLOR, SOURCE_LABEL } from './format';

describe('format (frontend)', () => {
  it('la vista previa del carrito calcula IGV 18 % igual que el servidor', () => {
    expect(previewTotals([{ unitPrice: 3.9, quantity: 50 }, { unitPrice: 12.9, quantity: 20 }])).toEqual({ subtotal: 453, igv: 81.54, total: 534.54 });
    expect(previewTotals([])).toEqual({ subtotal: 0, igv: 0, total: 0 });
  });

  it('formatea soles', () => {
    expect(formatSoles(1234.5)).toBe('S/ 1,234.50');
  });

  it('cada canal tiene etiqueta y color fijo', () => {
    expect(Object.keys(SOURCE_LABEL)).toEqual(Object.keys(SOURCE_COLOR));
  });
});
