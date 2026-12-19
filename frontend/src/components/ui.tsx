import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { SOURCE_COLOR, SOURCE_LABEL, STATUS_LABEL } from '../lib/format';
import type { OrderSource, OrderStatus } from '../types';

export function Spinner({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500" role="status">
      <Loader2 className="size-4 animate-spin" />
      {label}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
      <Inbox className="size-8 text-slate-400" />
      <p className="font-medium text-slate-700">{title}</p>
      {children && <div className="text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Ocurrió un error inesperado';
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-6 py-10 text-center" role="alert">
      <AlertTriangle className="size-7 text-red-500" />
      <p className="text-sm text-red-800">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary">
          <RefreshCw className="size-4" /> Reintentar
        </button>
      )}
    </div>
  );
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  quote: 'bg-sky-50 text-sky-800 ring-sky-200',
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  confirmed: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
  shipped: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export function StatusBadge({ status, expired }: { status: OrderStatus; expired?: boolean }) {
  if (expired) {
    return <span className="badge bg-red-50 text-red-700 ring-red-200">Vencida</span>;
  }
  return <span className={`badge ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function SourceBadge({ source }: { source: OrderSource }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
      <span className="size-2 rounded-full" style={{ backgroundColor: SOURCE_COLOR[source] }} aria-hidden />
      {SOURCE_LABEL[source]}
    </span>
  );
}

export function StockBadge({ stock, minStock }: { stock: number; minStock: number }) {
  if (stock === 0) return <span className="badge bg-red-50 text-red-700 ring-red-200">Agotado</span>;
  if (stock <= minStock) return <span className="badge bg-amber-50 text-amber-800 ring-amber-200">Stock crítico · {stock}</span>;
  return <span className="badge bg-emerald-50 text-emerald-800 ring-emerald-200">En stock · {stock}</span>;
}
