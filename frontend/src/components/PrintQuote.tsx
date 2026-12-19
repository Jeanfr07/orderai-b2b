import { formatDate, formatDateTime, formatSoles, STATUS_LABEL } from '../lib/format';
import type { OrderDetail } from '../types';

/** Documento A4 de la cotización/pedido. Se imprime o guarda como PDF con window.print(). */
export function PrintQuote({ order }: { order: OrderDetail }) {
  const isQuote = order.code.startsWith('COT');
  return (
    <article className="mx-auto max-w-3xl bg-white p-10 text-[13px] text-slate-800 shadow-sm print:max-w-none print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-5">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="size-12" />
          <div>
            <p className="text-lg font-bold">OrderAI B2B · Distribuidora Industrial Demo S.A.C.</p>
            <p className="text-slate-500">RUC 20604455660 (ficticio) · Av. Ejército 000, Yanahuara, Arequipa</p>
            <p className="text-slate-500">ventas@orderai-demo.example · +51 900 000 000</p>
          </div>
        </div>
        <div className="min-w-44 rounded-lg border-2 border-slate-900 px-4 py-3 text-center">
          <p className="text-xs font-semibold tracking-wider uppercase">{isQuote ? 'Cotización' : 'Pedido'}</p>
          <p className="font-mono text-lg font-bold">{order.code}</p>
          {order.quoteCode && <p className="text-xs text-slate-500">Origen: {order.quoteCode}</p>}
        </div>
      </header>

      <section className="grid grid-cols-2 gap-6 py-5">
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase">Cliente</p>
          <p className="font-semibold">{order.customer.companyName}</p>
          <p>RUC: {order.customer.ruc}</p>
          <p>Atención: {order.customer.contactName}</p>
          <p>{order.customer.city}</p>
        </div>
        <div className="text-right">
          <p>
            <span className="text-slate-500">Fecha de emisión:</span> {formatDateTime(order.createdAt)}
          </p>
          {isQuote && order.expiresAt && (
            <p>
              <span className="text-slate-500">Válida hasta:</span> <strong>{formatDate(order.expiresAt)}</strong>
            </p>
          )}
          <p>
            <span className="text-slate-500">Estado:</span> {order.isExpired ? 'Vencida' : STATUS_LABEL[order.status]}
          </p>
          <p>
            <span className="text-slate-500">Moneda:</span> Soles (PEN)
          </p>
        </div>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-slate-900 text-left text-xs text-white uppercase print:bg-slate-900">
            <th className="px-3 py-2">#</th>
            <th className="px-3 py-2">SKU</th>
            <th className="px-3 py-2">Descripción</th>
            <th className="px-3 py-2 text-right">Cant.</th>
            <th className="px-3 py-2 text-right">P. unit. sin IGV</th>
            <th className="px-3 py-2 text-right">Importe</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item, index) => (
            <tr key={item.productId} className="border-b border-slate-200 break-inside-avoid">
              <td className="px-3 py-2">{index + 1}</td>
              <td className="px-3 py-2 font-mono text-xs">{item.sku}</td>
              <td className="px-3 py-2">{item.name}</td>
              <td className="px-3 py-2 text-right tabular-nums">
                {item.quantity} {item.unit}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">{formatSoles(item.unitPrice)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatSoles(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex justify-end">
        <dl className="w-64 space-y-1">
          <div className="flex justify-between">
            <dt className="text-slate-500">Op. gravada</dt>
            <dd className="tabular-nums">{formatSoles(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">IGV (18 %)</dt>
            <dd className="tabular-nums">{formatSoles(order.igv)}</dd>
          </div>
          <div className="flex justify-between border-t-2 border-slate-900 pt-1 text-base font-bold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatSoles(order.total)}</dd>
          </div>
        </dl>
      </div>

      <footer className="mt-10 space-y-1 border-t border-slate-200 pt-4 text-xs text-slate-500">
        {isQuote && <p>Precios sujetos a disponibilidad de stock al momento de confirmar el pedido. Validez indicada arriba.</p>}
        <p>Forma de pago: transferencia o crédito a 30 días para clientes aprobados. Entrega en Arequipa en 24–48 h.</p>
        <p>Documento generado por OrderAI B2B con datos 100 % ficticios. No es un comprobante de pago electrónico SUNAT.</p>
      </footer>
    </article>
  );
}
