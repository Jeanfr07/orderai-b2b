import { query } from '../db/pool.js';
import { HttpError } from '../lib/httpError.js';
import type { CreateCustomerInput } from '../schemas/index.js';

export interface Customer {
  id: number;
  companyName: string;
  ruc: string;
  contactName: string;
  phone: string | null;
  email: string | null;
  city: string;
}

const CUSTOMER_COLUMNS = `id, company_name AS "companyName", ruc, contact_name AS "contactName", phone, email, city`;

const likePattern = (text: string) => `%${text.replace(/[%_\\]/g, '\\$&')}%`;

export async function listCustomers(search?: string): Promise<Customer[]> {
  const result = await query<Customer>(
    `SELECT ${CUSTOMER_COLUMNS} FROM customers
     WHERE ($1::text IS NULL OR company_name ILIKE $1 OR ruc LIKE $1 OR contact_name ILIKE $1)
     ORDER BY company_name`,
    [search ? likePattern(search) : null],
  );
  return result.rows;
}

export async function createCustomer(input: CreateCustomerInput): Promise<Customer> {
  const result = await query<Customer>(
    `INSERT INTO customers (company_name, ruc, contact_name, phone, email, city)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (ruc) DO NOTHING
     RETURNING ${CUSTOMER_COLUMNS}`,
    [input.companyName, input.ruc, input.contactName, input.phone ?? null, input.email ?? null, input.city],
  );
  const customer = result.rows[0];
  if (!customer) throw new HttpError(409, 'DUPLICATE_RUC', `Ya existe un cliente con RUC ${input.ruc}`);
  return customer;
}

/**
 * Resuelve un cliente a partir de una pista libre del agente o de WhatsApp:
 * RUC exacto, teléfono, o coincidencia parcial de razón social/contacto.
 * Ignora palabras genéricas ("S.A.C.", "empresa") para no confundir clientes.
 */
export async function findCustomerByHint(hint: string): Promise<Customer[]> {
  const clean = hint.trim();
  const digits = clean.replace(/\D/g, '');
  if (digits.length === 11) {
    const byRuc = await query<Customer>(`SELECT ${CUSTOMER_COLUMNS} FROM customers WHERE ruc = $1 OR phone = $1`, [
      digits,
    ]);
    if (byRuc.rows.length > 0) return byRuc.rows;
  }

  const stopWords = new Set(['sac', 's.a.c.', 'sa', 's.a.', 'eirl', 'e.i.r.l.', 'srl', 's.r.l.', 'empresa', 'de', 'la', 'el', 'del', 'para']);
  const words = clean
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length >= 3 && !stopWords.has(word))
    .map((word) => word.replace(/[%_\\]/g, '\\$&'));
  if (words.length === 0) return [];

  // Cuenta cuántas palabras coinciden y devuelve los mejores candidatos.
  const result = await query<Customer & { score: number }>(
    `SELECT ${CUSTOMER_COLUMNS},
            (SELECT count(*) FROM unnest($1::text[]) w
             WHERE company_name ILIKE '%' || w || '%' OR contact_name ILIKE '%' || w || '%')::int AS score
     FROM customers
     ORDER BY score DESC, company_name
     LIMIT 3`,
    [words],
  );
  const best = result.rows[0]?.score ?? 0;
  if (best === 0) return [];
  return result.rows.filter((row) => row.score === best).map(({ score: _score, ...customer }) => customer);
}
