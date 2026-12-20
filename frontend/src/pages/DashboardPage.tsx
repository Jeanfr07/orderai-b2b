import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRightLeft, Ban, CheckCheck, FileText, MessageCircle, Printer, RotateCcw, Truck, Wallet } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { keys, useConvertQuote, useDashboard, useOrders, useResetDemo, useUpdateStatus } from '../api/hooks';
import { SalesByChannelChart } from '../components/SalesByChannelChart';
import { EmptyState, ErrorState, SourceBadge, Spinner, StatusBadge } from '../components/ui';
import { WhatsAppModal } from '../components/WhatsAppModal';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatInt, formatSoles, STATUS_LABEL } from '../lib/format';
import type { OrderDetail, OrderStatus, OrderSummary } from '../types';

function KpiTile({ label, value, hint, icon, tone = 'slate' }: { label: string; value: string; hint?: ReactNode; icon: ReactNode; tone?: 'slate' | 'amber' }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between text-sm text-slate-500">
        {label}
        <span className={tone === 'amber' ? 'text-amber-600' : 'text-slate-400'}>{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function DashboardPage() {
  const dashboard = useDashboard();
  const toast = useToast();
  const reset = useResetDemo();

  const onReset = () => {
    reset.mutate(undefined, {
      onSuccess: () => toast('success', 'Datos de demo restaurados: stock, pedidos y Kardex como nuevos.'),
      onError: (error) => toast('error', error instanceof ApiError ? error.message : 'No se pudo restaurar la demo'),
    });
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard comercial</h1>
          <p className="text-sm text-slate-500">KPIs calculados en SQL sobre pedidos confirmados y despachados.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={onReset} disabled={reset.isPending}>
          <RotateCcw className={`size-4 ${reset.isPending ? 'animate-spin' : ''}`} /> Restaurar datos demo
        </button>
      </div>

      {dashboard.isPending ? (
        <Spinner label="Calculando KPIs…" />
      ) : dashboard.isError ? (
        <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiTile
              label="Ventas del mes"
              value={formatSoles(dashboard.data.salesMonth.total)}
              icon={<Wallet className="size-4" />}
              hint={`${dashboard.data.salesMonth.orders} pedidos · mes anterior ${formatSoles(dashboard.data.salesMonth.previousMonthTotal)}`}
            />
            <KpiTile
              label="Cotizaciones abiertas"
              value={formatInt(dashboard.data.openQuotes.count)}
              icon={<FileText className="size-4" />}
              hint={`${formatSoles(dashboard.data.openQuotes.total)} por cerrar`}
            />
            <KpiTile
              label="Ticket promedio (30 días)"
              value={formatSoles(dashboard.data.salesPeriod.averageTicket)}
              icon={<CheckCheck className="size-4" />}
              hint={`${dashboard.data.pendingOrders} pedido(s) pendiente(s) de confirmar`}
            />
            <KpiTile
              label="SKUs en stock crítico"
              value={formatInt(dashboard.data.criticalSkus.length)}
              icon={<AlertTriangle className="size-4" />}
              tone="amber"
              hint="Stock igual o menor al mínimo"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-5 lg:col-span-1">
              <h2 className="font-semibold">Ventas por canal</h2>
              <p className="mb-3 text-xs text-slate-500">Últimos {dashboard.data.periodDays} días, con IGV</p>
              <SalesByChannelChart data={dashboard.data.salesByChannel} />
            </div>
            <div className="card p-5">
              <h2 className="font-semibold">Top 5 productos</h2>
              <p className="mb-3 text-xs text-slate-500">Por venta sin IGV, últimos {dashboard.data.periodDays} días</p>
              {dashboard.data.topProducts.length === 0 ? (
                <EmptyState title="Sin ventas en el periodo" />
              ) : (
                <ol className="space-y-2 text-sm">
                  {dashboard.data.topProducts.map((product, index) => (
                    <li key={product.sku} className="flex items-center gap-3">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold">{index + 1}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {product.name}
                        <span className="block text-xs text-slate-500">
                          {product.sku} · {formatInt(product.quantity)} und
                        </span>
                      </span>
                      <span className="tabular-nums">{formatSoles(product.revenue)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div className="card p-5">
              <h2 className="font-semibold">Reponer pronto</h2>
              <p className="mb-3 text-xs text-slate-500">SKUs en o bajo su stock mínimo</p>
              {dashboard.data.criticalSkus.length === 0 ? (
                <EmptyState title="Todo el inventario está sobre el mínimo" />
              ) : (
                <ul className="space-y-2 text-sm">
                  {dashboard.data.criticalSkus.map((sku) => (
                    <li key={sku.id} className="flex items-center gap-2">
                      <AlertTriangle className="size-4 shrink-0 text-amber-500" aria-label="Crítico" />
                      <Link to={`/kardex?productId=${sku.id}`} className="min-w-0 flex-1 truncate hover:underline">
                        {sku.name}
                        <span className="block text-xs text-slate-500">{sku.sku}</span>
                      </Link>
                      <span className="text-xs whitespace-nowrap tabular-nums">
                        <strong>{sku.stock}</strong> / mín. {sku.minStock}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}

      <OrdersTable />
    </section>
  );
}

const FILTERS: Array<{ value: OrderStatus | undefined; label: string }> = [
  { value: undefined, label: 'Todos' },
  ...(['quote', 'pending', 'confirmed', 'shipped', 'cancelled'] as const).map((value) => ({ value, label: STATUS_LABEL[value] })),
];

function OrdersTable() {
  const [status, setStatus] = useState<OrderStatus | undefined>();
  const [confirmCancel, setConfirmCancel] = useState<number | null>(null);
  const [waOrder, setWaOrder] = useState<OrderDetail | null>(null);
  const orders = useOrders(status);
  const convert = useConvertQuote();
  const updateStatus = useUpdateStatus();
  const toast = useToast();
  const queryClient = useQueryClient();

  const onError = (error: unknown) => toast('error', error instanceof ApiError ? error.message : 'Operación fallida');
  const busy = convert.isPending || updateStatus.isPending;

  const changeStatus = (order: OrderSummary, next: OrderStatus, message: string) =>
    updateStatus.mutate(
      { id: order.id, status: next },
      {
        onSuccess: () => {
          setConfirmCancel(null);
          toast('success', message);
        },
        onError,
      },
    );

  const openWhatsApp = async (id: number) => {
    try {
      const detail = await queryClient.fetchQuery({ queryKey: keys.order(id), queryFn: () => api<OrderDetail>(`/api/orders/${id}`) });
      setWaOrder(detail);
    } catch (error) {
      onError(error);
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-4">
        <h2 className="mr-auto font-semibold">Cotizaciones y pedidos</h2>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar por estado">
          {FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              onClick={() => setStatus(filter.value)}
              aria-pressed={status === filter.value}
              className={`rounded-full px-3 py-1 text-xs font-medium ${status === filter.value ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {orders.isPending ? (
        <Spinner />
      ) : orders.isError ? (
        <div className="p-5">
          <ErrorState error={orders.error} onRetry={() => orders.refetch()} />
        </div>
      ) : orders.data.length === 0 ? (
        <div className="p-5">
          <EmptyState title="No hay registros con este estado" />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-2 font-medium">Código</th>
                <th className="px-3 py-2 font-medium">Cliente</th>
                <th className="px-3 py-2 font-medium">Canal</th>
                <th className="px-3 py-2 font-medium">Estado</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
                <th className="px-3 py-2 font-medium">Fecha</th>
                <th className="px-5 py-2 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.data.map((order) => (
                <tr key={order.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-2.5">
                    <span className="font-mono text-xs font-semibold">{order.code}</span>
                    {order.quoteCode && <span className="block text-[11px] text-slate-400">desde {order.quoteCode}</span>}
                  </td>
                  <td className="max-w-56 truncate px-3 py-2.5">{order.companyName}</td>
                  <td className="px-3 py-2.5">
                    <SourceBadge source={order.source} />
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={order.status} expired={order.isExpired} />
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums">{formatSoles(order.total)}</td>
                  <td className="px-3 py-2.5 text-xs whitespace-nowrap text-slate-500">{formatDateTime(order.createdAt)}</td>
                  <td className="px-5 py-2.5">
                    <div className="flex justify-end gap-1">
                      {order.status === 'quote' && !order.isExpired && (
                        <button
                          type="button"
                          className="btn-ghost text-brand-700"
                          disabled={busy}
                          onClick={() =>
                            convert.mutate(order.id, {
                              onSuccess: (converted) => toast('success', `${order.code} → ${converted.code}. Stock descontado.`),
                              onError,
                            })
                          }
                        >
                          <ArrowRightLeft className="size-3.5" /> Convertir
                        </button>
                      )}
                      {order.status === 'pending' && (
                        <button type="button" className="btn-ghost text-indigo-700" disabled={busy} onClick={() => changeStatus(order, 'confirmed', `${order.code} confirmado`)}>
                          <CheckCheck className="size-3.5" /> Confirmar
                        </button>
                      )}
                      {order.status === 'confirmed' && (
                        <button type="button" className="btn-ghost text-emerald-700" disabled={busy} onClick={() => changeStatus(order, 'shipped', `${order.code} despachado`)}>
                          <Truck className="size-3.5" /> Despachar
                        </button>
                      )}
                      {['quote', 'pending', 'confirmed'].includes(order.status) &&
                        (confirmCancel === order.id ? (
                          <button
                            type="button"
                            className="btn-ghost bg-red-50 text-red-700"
                            disabled={busy}
                            onClick={() =>
                              changeStatus(order, 'cancelled', order.status === 'confirmed' ? `${order.code} anulado: stock devuelto al Kardex` : `${order.code} anulado`)
                            }
                          >
                            <Ban className="size-3.5" /> ¿Anular?
                          </button>
                        ) : (
                          <button type="button" className="btn-ghost text-red-600" disabled={busy} onClick={() => setConfirmCancel(order.id)}>
                            <Ban className="size-3.5" /> Anular
                          </button>
                        ))}
                      <Link to={`/cotizaciones/${order.id}/imprimir`} target="_blank" className="btn-ghost" aria-label={`Imprimir ${order.code}`}>
                        <Printer className="size-3.5" />
                      </Link>
                      <button type="button" className="btn-ghost text-[#1f9d55]" onClick={() => openWhatsApp(order.id)} aria-label={`Enviar ${order.code} por WhatsApp`}>
                        <MessageCircle className="size-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <WhatsAppModal order={waOrder} onClose={() => setWaOrder(null)} />
    </div>
  );
}
