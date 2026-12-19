import { z } from 'zod';

/**
 * Variables de entorno validadas al arrancar. Si falta algo crítico el proceso
 * termina con un mensaje claro en lugar de fallar más tarde en una petición.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string({ error: 'DATABASE_URL es obligatoria (cadena de conexión de Neon/PostgreSQL)' })
    .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL debe empezar con postgresql://'),
  GEMINI_API_KEY: z
    .string({ error: 'GEMINI_API_KEY es obligatoria (créala gratis en aistudio.google.com/apikey)' })
    .min(10, 'GEMINI_API_KEY parece incompleta'),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim().replace(/\/$/, ''))
        .filter(Boolean),
    ),
  WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  DEMO_RESET_KEY: z.string().optional(),
  QUOTE_VALIDITY_DAYS: z.coerce.number().int().min(1).max(90).default(15),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const detail = result.error.issues
      .map((issue) => `  • ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuración inválida. Revisa tu archivo .env:\n${detail}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Devuelve el entorno validado (se valida una sola vez). */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
