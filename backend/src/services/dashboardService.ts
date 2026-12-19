import { query } from '../db/pool.js';

export interface DashboardSummary {
  periodDays: number;
  salesMonth: { total: number; orders: number; previousMonthTotal: number };
  salesPeriod: { total: number; orders: number; averageTicket: number };
  openQuotes: { count: number; total: number; expiringSoon: number };
  pendingOrders: number;
  criticalSkus: Array<{ id: number; sku: string; name: string; stock: number; minStock: number }>;
  salesByChannel: Array<{ source: 'web' | 'ai_assistant' | 'whatsapp_sim'; orders: number; total: number }>;
  topProducts: Array<{ sku: string; name: string; quantity: number; revenue: number }>;
}

/** Ventas = pedidos confirmados o despachados (las cotizaciones y anulados no suman). */
const SOLD = `status IN ('confirmed', 'shipped')`;

/** KPIs 100 % en SQL. days define la ventana de canales, top productos y ticket promedio. */
export async function getDashboardSummary(days = 30): Promise<DashboardSummary> {
  const [month, period, quotes, pending, critical, channels, top] = await Promise.all([
    query<{ total: number; orders: number; previous: number }>(
      `SELECT
         COALESCE(sum(total) FILTER (WHERE created_at >= date_trunc('month', now())), 0)::float8 AS total,
         count(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS orders,
         COALESCE(sum(total) FILTER (WHERE created_at >= date_trunc('month', now()) - interval '1 month'
                                       AND created_at <  date_trunc('month', now())), 0)::float8 AS previous
       FROM orders WHERE ${SOLD}`,
    ),
    query<{ total: number; orders: number }>(
      `SELECT COALESCE(sum(total), 0)::float8 AS total, count(*)::int AS orders
       FROM orders WHERE ${SOLD} AND created_at >= now() - make_interval(days => $1)`,
      [days],
    ),
    query<{ count: number; total: number; expiring: number }>(
      `SELECT count(*)::int AS count, COALESCE(sum(total), 0)::float8 AS total,
              count(*) FILTER (WHERE expires_at < now() + interval '3 days')::int AS expiring
       FROM orders WHERE status = 'quote' AND (expires_at IS NULL OR expires_at >= now())`,
    ),
    query<{ count: number }>(`SELECT count(*)::int AS count FROM orders WHERE status = 'pending'`),
    query<DashboardSummary['criticalSkus'][number]>(
      `SELECT id, sku, name, stock, min_stock AS "minStock"
       FROM products WHERE active AND stock <= min_stock
       ORDER BY (stock::float / NULLIF(min_stock, 0)) NULLS LAST, sku`,
    ),
    query<DashboardSummary['salesByChannel'][number]>(
      `SELECT s.source, count(o.id)::int AS orders, COALESCE(sum(o.total), 0)::float8 AS total
       FROM unnest(enum_range(NULL::order_source)) AS s(source)
       LEFT JOIN orders o ON o.source = s.source AND o.${SOLD}
                          AND o.created_at >= now() - make_interval(days => $1)
       GROUP BY s.source ORDER BY s.source`,
      [days],
    ),
    query<DashboardSummary['topProducts'][number]>(
      `SELECT p.sku, p.name, sum(oi.quantity)::int AS quantity,
              sum(round(oi.quantity * oi.unit_price, 2))::float8 AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       WHERE o.${SOLD} AND o.created_at >= now() - make_interval(days => $1)
       GROUP BY p.id ORDER BY revenue DESC LIMIT 5`,
      [days],
    ),
  ]);

  const periodRow = period.rows[0]!;
  const quoteRow = quotes.rows[0]!;
  const monthRow = month.rows[0]!;
  return {
    periodDays: days,
    salesMonth: { total: monthRow.total, orders: monthRow.orders, previousMonthTotal: monthRow.previous },
    salesPeriod: {
      total: periodRow.total,
      orders: periodRow.orders,
      averageTicket: periodRow.orders ? Math.round((periodRow.total / periodRow.orders) * 100) / 100 : 0,
    },
    openQuotes: { count: quoteRow.count, total: quoteRow.total, expiringSoon: quoteRow.expiring },
    pendingOrders: pending.rows[0]!.count,
    criticalSkus: critical.rows,
    salesByChannel: channels.rows,
    topProducts: top.rows,
  };
}
