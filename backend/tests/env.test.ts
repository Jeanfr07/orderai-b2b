import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import { isValidRuc } from '../src/lib/ruc.js';

describe('validación de variables de entorno', () => {
  it('falla rápido con un mensaje claro si falta DATABASE_URL o GEMINI_API_KEY', () => {
    expect(() => parseEnv({})).toThrowError(/DATABASE_URL es obligatoria[\s\S]*GEMINI_API_KEY es obligatoria/);
  });

  it('aplica valores por defecto y separa los orígenes de CORS', () => {
    const env = parseEnv({
      DATABASE_URL: 'postgresql://u:p@host/db',
      GEMINI_API_KEY: 'clave-de-prueba-123',
      CORS_ORIGIN: 'https://orderai.vercel.app/, http://localhost:5173',
    });
    expect(env.PORT).toBe(4000);
    expect(env.GEMINI_MODEL).toBe('gemini-3.5-flash-lite');
    expect(env.CORS_ORIGIN).toEqual(['https://orderai.vercel.app', 'http://localhost:5173']);
  });
});

describe('RUC peruano (módulo 11)', () => {
  it.each(['20456123784', '20601234565', '20102938471'])('acepta %s', (ruc) => expect(isValidRuc(ruc)).toBe(true));
  it.each(['20456123785', '2045612378', '99456123784', '2045612378A'])('rechaza %s', (ruc) => expect(isValidRuc(ruc)).toBe(false));
});
