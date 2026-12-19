import { ArrowRightLeft, ChevronDown, FileText, MessageCircle, Printer, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useConvertQuote } from '../api/hooks';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatDate, formatSoles } from '../lib/format';
import type { OrderDetail, ToolTrace } from '../types';
import { StatusBadge } from './ui';
import { WhatsAppModal } from './WhatsAppModal';

/** Tarjeta de cotización generada por la IA con los 3 botones de acción. */
export function QuoteCard({ quote }: { quote: OrderDetail }) {
  const cart = useCart();
  const toast = useToast();
  const convert = useConvertQuote();
  const [current, setCurrent] = useState(quote);
  const [waOrder, setWaOrder] = useState<OrderDetail | null>(null);

  const onConvert = () =>
    convert.mutate(current.id, {
      onSuccess: (order) => {
        setCurrent(order);
        toast('success', `Cotización convertida en pedido ${order.code}. Stock descontado y registrado en el Kardex.`);
      },
      onError: (error) => toast('error', error instanceof ApiError ? error.message : 'No se pudo convertir'),
    });

  const isQuote = current.status === 'quote';

  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white text-sm shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
        <FileText className="size-4 text-brand-600" />
        <span className="font-semibold">{current.code}</span>
        <StatusBadge status={current.status} />
        <span className="ml-auto truncate text-xs text-slate-500">{current.companyName}</span>
      </div>
      <ul className="divide-y divide-slate-100 px-3">
        {current.items.map((item) => (
          <li key={item.productId} className="flex justify-between gap-3 py-1.5">
            <span className="text-slate-700">
              {item.quantity} × {item.name} <span className="text-xs text-slate-400">{item.sku}</span>
            </span>
            <span className="shrink-0 tabular-nums">{formatSoles(item.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <dl className="space-y-0.5 border-t border-slate-100 px-3 py-2 text-xs">
        <div className="flex justify-between text-slate-500">
          <dt>Subtotal</dt>
          <dd className="tabular-nums">{formatSoles(current.subtotal)}</dd>
        </div>
        <div className="flex justify-between text-slate-500">
          <dt>IGV 18 %</dt>
          <dd className="tabular-nums">{formatSoles(current.igv)}</dd>
        </div>
        <div className="flex justify-between text-sm font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatSoles(current.total)}</dd>
        </div>
        {isQuote && current.expiresAt && <p className="pt-1 text-slate-500">Válida hasta el {formatDate(current.expiresAt)}</p>}
      </dl>
      <div className="grid grid-cols-3 gap-1.5 border-t border-slate-100 p-2">
        <button type="button" className="btn-secondary px-2 text-xs" onClick={() => cart.loadQuote(current)}>
          <ShoppingCart className="size-3.5" /> Cargar al carrito
        </button>
        <button type="button" className="btn-primary px-2 text-xs" onClick={onConvert} disabled={!isQuote || convert.isPending}>
          <ArrowRightLeft className="size-3.5" /> {isQuote ? (convert.isPending ? 'Convirtiendo…' : 'Convertir a pedido') : 'Convertido'}
        </button>
        <button type="button" className="btn-whatsapp px-2 text-xs" onClick={() => setWaOrder(current)}>
          <MessageCircle className="size-3.5" /> WhatsApp
        </button>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-3 py-1.5">
        <Link to={current.links.print} target="_blank" className="btn-ghost">
          <Printer className="size-3.5" /> Vista imprimible / PDF
        </Link>
      </div>
      <WhatsAppModal order={waOrder} onClose={() => setWaOrder(null)} />
    </div>
  );
}

const TOOL_LABEL: Record<string, string> = {
  search_products: 'Buscar productos',
  get_business_summary: 'Resumen del negocio',
  get_order_status: 'Estado de pedido',
  create_quote_draft: 'Crear cotización',
};

/** "Ver qué consultó el agente": herramientas usadas, argumentos y latencia. */
export function ToolTraceAccordion({ toolCalls }: { toolCalls: ToolTrace[] }) {
  return (
    <details className="group border-t border-slate-100 px-3 py-1.5 text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-slate-500 hover:text-slate-800">
        <ChevronDown className="size-3.5 transition group-open:rotate-180" /> Ver qué consultó el agente ({toolCalls.length})
      </summary>
      <ol className="mt-1.5 space-y-1">
        {toolCalls.map((call, index) => (
          <li key={index} className="rounded-md bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-600">
            <span className={call.ok ? 'text-emerald-700' : 'text-amber-700'}>{call.ok ? '✓' : '!'}</span>{' '}
            <span className="font-semibold">{TOOL_LABEL[call.tool] ?? call.tool}</span> · {call.ms} ms
            <div className="truncate text-slate-400" title={JSON.stringify(call.args)}>
              {JSON.stringify(call.args)}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
