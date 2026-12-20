import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatSoles, SOURCE_COLOR, SOURCE_LABEL } from '../lib/format';
import type { DashboardSummary } from '../types';

const compactSoles = new Intl.NumberFormat('es-PE', { notation: 'compact', maximumFractionDigits: 1 });

/**
 * Ventas por canal: una sola medida en 3 categorías → barras verticales.
 * Color = identidad del canal (mismo color en badges y gráfico); los textos
 * usan tintas neutras y cada barra lleva etiqueta directa con su monto.
 */
export function SalesByChannelChart({ data }: { data: DashboardSummary['salesByChannel'] }) {
  const rows = data.map((row) => ({ ...row, label: SOURCE_LABEL[row.source] }));

  return (
    <div>
      <div className="h-56" role="img" aria-label="Gráfico de ventas por canal">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 24, right: 8, bottom: 0, left: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#cbd5e1' }} tick={{ fill: '#475569', fontSize: 12 }} />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={64}
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              tickFormatter={(value: number) => `S/\u00a0${compactSoles.format(value)}`}
            />
            <Tooltip
              cursor={{ fill: '#f1f5f9' }}
              formatter={(value) => [formatSoles(Number(value)), 'Ventas con IGV']}
              labelStyle={{ color: '#0f172a', fontWeight: 600 }}
              contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
            />
            <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={56}>
              {rows.map((row) => (
                <Cell key={row.source} fill={SOURCE_COLOR[row.source]} />
              ))}
              <LabelList
                dataKey="total"
                content={({ x, y, width, value }) => (
                  <text x={Number(x) + Number(width) / 2} y={Number(y) - 8} textAnchor="middle" fill="#334155" fontSize={11} fontWeight={600}>
                    {formatSoles(Number(value))}
                  </text>
                )}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Vista de tabla: el dato nunca depende solo del color */}
      <table className="mt-3 w-full text-xs">
        <caption className="sr-only">Ventas por canal</caption>
        <thead className="text-slate-500">
          <tr>
            <th className="py-1 text-left font-medium">Canal</th>
            <th className="py-1 text-right font-medium">Pedidos</th>
            <th className="py-1 text-right font-medium">Ventas</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.source} className="border-t border-slate-100">
              <td className="py-1">
                <span className="mr-1.5 inline-block size-2 rounded-full align-middle" style={{ backgroundColor: SOURCE_COLOR[row.source] }} aria-hidden />
                {row.label}
              </td>
              <td className="py-1 text-right tabular-nums">{row.orders}</td>
              <td className="py-1 text-right tabular-nums">{formatSoles(row.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
