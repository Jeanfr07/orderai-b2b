import { ArrowDownLeft, ArrowUpRight, History, PackagePlus, SlidersHorizontal } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAdjustStock, useMovements, useProducts } from '../api/hooks';
import { EmptyState, ErrorState, Spinner, StockBadge } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatInt, MOVEMENT_LABEL } from '../lib/format';
import type { MovementType, Product } from '../types';

const MOVEMENT_STYLE: Record<MovementType, string> = {
  IN: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  OUT: 'bg-sky-50 text-sky-800 ring-sky-200',
  ADJUSTMENT: 'bg-violet-50 text-violet-800 ring-violet-200',
};

export function KardexPage() {
  const [params, setParams] = useSearchParams();
  const productId = Number(params.get('productId')) || undefined;
  const products = useProducts({});
  const movements = useMovements(productId);
  const selected = products.data?.find((product) => product.id === productId);

  const selectProduct = (id: string) => setParams(id ? { productId: id } : {});

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Kardex de inventario</h1>
        <p className="text-sm text-slate-500">
          Cada entrada, salida y ajuste queda registrado en <code className="text-xs">inventory_movements</code> dentro de la misma transacción del pedido.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card space-y-4 p-5 lg:col-span-1">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Producto</span>
            <select className="input" value={productId ?? ''} onChange={(event) => selectProduct(event.target.value)} disabled={products.isPending}>
              <option value="">Todos los productos (últimos 200 movimientos)</option>
              {products.data?.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.sku} · {product.name}
                </option>
              ))}
            </select>
          </label>
          {selected ? (
            <>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Saldo actual</p>
                <p className="text-3xl font-bold tabular-nums">
                  {formatInt(selected.stock)} <span className="text-base font-normal text-slate-500">{selected.unit}</span>
                </p>
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  <StockBadge stock={selected.stock} minStock={selected.minStock} /> mínimo {formatInt(selected.minStock)}
                </div>
              </div>
              <AdjustStockForm product={selected} />
            </>
          ) : (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Selecciona un producto para ver su saldo y registrar entradas o ajustes manuales.</p>
          )}
        </div>

        <div className="card overflow-hidden lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
            <History className="size-4 text-slate-500" />
            <h2 className="font-semibold">Movimientos {selected ? `de ${selected.sku}` : ''}</h2>
          </div>
          {movements.isPending ? (
            <Spinner />
          ) : movements.isError ? (
            <div className="p-5">
              <ErrorState error={movements.error} onRetry={() => movements.refetch()} />
            </div>
          ) : movements.data.length === 0 ? (
            <div className="p-5">
              <EmptyState title="Sin movimientos registrados" />
            </div>
          ) : (
            <div className="max-h-[640px] overflow-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-2 font-medium">Fecha</th>
                    {!selected && <th className="px-3 py-2 font-medium">SKU</th>}
                    <th className="px-3 py-2 font-medium">Tipo</th>
                    <th className="px-3 py-2 text-right font-medium">Cantidad</th>
                    <th className="px-3 py-2 text-right font-medium">Saldo</th>
                    <th className="px-5 py-2 font-medium">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.data.map((movement) => (
                    <tr key={movement.id}>
                      <td className="px-5 py-2 text-xs whitespace-nowrap text-slate-500">{formatDateTime(movement.createdAt)}</td>
                      {!selected && (
                        <td className="px-3 py-2">
                          <button type="button" className="font-mono text-xs hover:underline" onClick={() => selectProduct(String(movement.productId))} title={movement.productName}>
                            {movement.sku}
                          </button>
                        </td>
                      )}
                      <td className="px-3 py-2">
                        <span className={`badge ${MOVEMENT_STYLE[movement.movementType]}`}>{MOVEMENT_LABEL[movement.movementType]}</span>
                      </td>
                      <td className={`px-3 py-2 text-right font-medium tabular-nums ${movement.quantity > 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
                        <span className="inline-flex items-center gap-0.5">
                          {movement.quantity > 0 ? <ArrowDownLeft className="size-3" aria-hidden /> : <ArrowUpRight className="size-3" aria-hidden />}
                          {movement.quantity > 0 ? '+' : ''}
                          {formatInt(movement.quantity)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatInt(movement.balanceAfter)}</td>
                      <td className="px-5 py-2 text-slate-600">{movement.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function AdjustStockForm({ product }: { product: Product }) {
  const adjust = useAdjustStock();
  const toast = useToast();
  const [type, setType] = useState<'IN' | 'ADJUSTMENT'>('IN');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(quantity);
    adjust.mutate(
      { id: product.id, type, quantity: value, reason },
      {
        onSuccess: (updated) => {
          toast('success', `${updated.sku}: nuevo saldo ${updated.stock}`);
          setQuantity('');
          setReason('');
        },
        onError: (error) => toast('error', error instanceof ApiError ? error.message : 'No se pudo ajustar'),
      },
    );
  };

  const value = Number(quantity);
  const valid = Number.isInteger(value) && value !== 0 && (type === 'ADJUSTMENT' || value > 0) && reason.trim().length >= 3;

  return (
    <form onSubmit={onSubmit} className="space-y-3 border-t border-slate-100 pt-4">
      <p className="text-sm font-medium">Registrar movimiento manual</p>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['IN', 'Entrada', PackagePlus],
            ['ADJUSTMENT', 'Ajuste ±', SlidersHorizontal],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setType(key)}
            aria-pressed={type === key}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm ${type === key ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-700'}`}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      <input
        className="input"
        type="number"
        step={1}
        placeholder={type === 'IN' ? 'Cantidad que ingresa (ej. 100)' : 'Delta con signo (ej. -2 por merma)'}
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
        aria-label="Cantidad"
      />
      <input
        className="input"
        placeholder={type === 'IN' ? 'Motivo (ej. Compra a proveedor F001-2345)' : 'Motivo (ej. Merma por inventario físico)'}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={200}
        aria-label="Motivo"
      />
      <button type="submit" className="btn-primary w-full" disabled={!valid || adjust.isPending}>
        {adjust.isPending ? 'Registrando…' : 'Registrar en Kardex'}
      </button>
    </form>
  );
}
