import { CheckCircle2, FileText, MessageCircle, Minus, PackageCheck, Plus, Printer, ShoppingCart, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useCreateOrder, useCustomers } from '../api/hooks';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatSoles, previewTotals } from '../lib/format';
import type { OrderDetail } from '../types';
import { EmptyState } from './ui';
import { WhatsAppModal } from './WhatsAppModal';

export function CartDrawer() {
  const cart = useCart();
  const toast = useToast();
  const customers = useCustomers();
  const createOrder = useCreateOrder();
  const [result, setResult] = useState<OrderDetail | null>(null);
  const [waOrder, setWaOrder] = useState<OrderDetail | null>(null);
  const [shortages, setShortages] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!cart.isOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !waOrder && cart.close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cart, waOrder]);

  const totals = previewTotals(cart.lines);
  const canSubmit = cart.lines.length > 0 && cart.customerId !== null && !createOrder.isPending;

  const submit = (status: 'quote' | 'confirmed') => {
    if (cart.customerId === null) return;
    setShortages({});
    createOrder.mutate(
      {
        customerId: cart.customerId,
        status,
        source: 'web',
        // Solo enviamos productId y cantidad: el precio lo pone el servidor.
        items: cart.lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
      },
      {
        onSuccess: (order) => {
          setResult(order);
          cart.clear();
          toast('success', status === 'quote' ? `Cotización ${order.code} guardada` : `Pedido ${order.code} confirmado`);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'INSUFFICIENT_STOCK' && !Array.isArray(error.details)) {
            setShortages(Object.fromEntries((error.details?.shortages ?? []).map((s) => [s.sku, s.available])));
          }
          toast('error', error instanceof ApiError ? error.message : 'No se pudo registrar');
        },
      },
    );
  };

  if (!cart.isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 print:hidden" role="dialog" aria-modal="true" aria-labelledby="cart-title">
      <div className="absolute inset-0 bg-slate-900/40" onClick={cart.close} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <ShoppingCart className="size-5 text-brand-600" />
          <h2 id="cart-title" className="text-lg font-semibold">
            Carrito y cotización
          </h2>
          <button type="button" onClick={cart.close} className="ml-auto rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Cerrar carrito">
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {result && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-emerald-900">
                <CheckCircle2 className="size-4" /> {result.status === 'quote' ? `Cotización ${result.code} registrada` : `Pedido ${result.code} registrado`}
              </p>
              <p className="mt-1 text-emerald-800">
                Total con IGV: <strong>{formatSoles(result.total)}</strong> · {result.companyName}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={result.links.print} target="_blank" className="btn-secondary text-xs">
                  <Printer className="size-3.5" /> Imprimir / PDF
                </Link>
                <button type="button" className="btn-whatsapp text-xs" onClick={() => setWaOrder(result)}>
                  <MessageCircle className="size-3.5" /> Enviar por WhatsApp
                </button>
                <button type="button" className="btn-ghost" onClick={() => setResult(null)}>
                  Cerrar aviso
                </button>
              </div>
            </div>
          )}

          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Cliente</span>
            <select
              className="input"
              aria-label="Cliente"
              value={cart.customerId ?? ''}
              onChange={(event) => cart.setCustomerId(event.target.value ? Number(event.target.value) : null)}
              disabled={customers.isPending}
            >
              <option value="">{customers.isPending ? 'Cargando clientes…' : 'Selecciona la empresa'}</option>
              {customers.data?.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.companyName} · RUC {customer.ruc}
                </option>
              ))}
            </select>
          </label>

          {cart.lines.length === 0 ? (
            <EmptyState title="Tu carrito está vacío">Agrega productos desde el catálogo o pide una cotización al asistente IA.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {cart.lines.map((line) => {
                const available = shortages[line.sku] ?? line.stock;
                const over = available !== null && line.quantity > available;
                return (
                  <li key={line.productId} className="p-3">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{line.name}</p>
                        <p className="text-xs text-slate-500">
                          {line.sku} · {formatSoles(line.unitPrice)} / {line.unit}
                        </p>
                      </div>
                      <button type="button" onClick={() => cart.remove(line.productId)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Quitar ${line.name}`}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex items-center rounded-lg border border-slate-300">
                        <button type="button" className="px-2 py-1 text-slate-600 hover:bg-slate-50" onClick={() => cart.setQuantity(line.productId, line.quantity - 1)} aria-label="Restar uno">
                          <Minus className="size-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={line.quantity}
                          onChange={(event) => cart.setQuantity(line.productId, Number(event.target.value))}
                          className="w-16 border-x border-slate-300 py-1 text-center text-sm tabular-nums focus:outline-none"
                          aria-label={`Cantidad de ${line.name}`}
                        />
                        <button type="button" className="px-2 py-1 text-slate-600 hover:bg-slate-50" onClick={() => cart.setQuantity(line.productId, line.quantity + 1)} aria-label="Sumar uno">
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <span className="ml-auto text-sm font-semibold tabular-nums">{formatSoles(line.quantity * line.unitPrice)}</span>
                    </div>
                    {over && <p className="mt-1 text-xs text-amber-700">Solo hay {available} disponibles. Un pedido confirmado se rechazará (409).</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-3 border-t border-slate-200 bg-slate-50 px-5 py-4">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between text-slate-600">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatSoles(totals.subtotal)}</dd>
            </div>
            <div className="flex justify-between text-slate-600">
              <dt>IGV (18 %)</dt>
              <dd className="tabular-nums">{formatSoles(totals.igv)}</dd>
            </div>
            <div className="flex justify-between text-base font-semibold">
              <dt>Total estimado</dt>
              <dd className="tabular-nums">{formatSoles(totals.total)}</dd>
            </div>
          </dl>
          <p className="text-xs text-slate-500">El servidor recalcula precios e IGV con los datos de la base de datos.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-secondary" disabled={!canSubmit} onClick={() => submit('quote')}>
              <FileText className="size-4" /> Guardar cotización
            </button>
            <button type="button" className="btn-primary" disabled={!canSubmit} onClick={() => submit('confirmed')}>
              <PackageCheck className="size-4" /> Confirmar pedido
            </button>
          </div>
          {cart.customerId === null && cart.lines.length > 0 && <p className="text-xs text-amber-700">Selecciona un cliente para continuar.</p>}
        </div>
      </aside>
      <WhatsAppModal order={waOrder} onClose={() => setWaOrder(null)} />
    </div>
  );
}
