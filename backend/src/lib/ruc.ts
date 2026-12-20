/**
 * Validación de RUC peruano: 11 dígitos, prefijo válido (10, 15, 16, 17, 20)
 * y dígito verificador por módulo 11 (pesos 5,4,3,2,7,6,5,4,3,2).
 */
const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;
const VALID_PREFIXES = new Set(['10', '15', '16', '17', '20']);

export function rucCheckDigit(firstTen: string): number {
  const sum = WEIGHTS.reduce((acc, weight, index) => acc + weight * Number(firstTen[index]), 0);
  const digit = 11 - (sum % 11);
  if (digit === 10) return 0;
  if (digit === 11) return 1;
  return digit;
}

export function isValidRuc(ruc: string): boolean {
  if (!/^\d{11}$/.test(ruc)) return false;
  if (!VALID_PREFIXES.has(ruc.slice(0, 2))) return false;
  return rucCheckDigit(ruc.slice(0, 10)) === Number(ruc[10]);
}
