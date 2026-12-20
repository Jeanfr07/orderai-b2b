import { Bolt, Disc3, Drill, HardHat, Package, Plus } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatSoles } from '../lib/format';
import type { Product } from '../types';
import { StockBadge } from './ui';

const CATEGORY_ICON: Record<string, typeof Package> = {
  'Corte y Desbaste': Disc3,
  'Herramientas Eléctricas': Drill,
  'Seguridad Industrial': HardHat,
  Fijación: Bolt,
};

export function ProductCard({ product }: { product: Product }) {
  const cart = useCart();
  const toast = useToast();
  const Icon = CATEGORY_ICON[product.categoryName] ?? Package;
  const outOfStock = product.stock === 0;

  return (
    <article className="card flex flex-col overflow-hidden transition hover:shadow-md">
      <div className="relative grid h-28 place-items-center bg-gradient-to-br from-slate-100 to-slate-50">
        {product.imageUrl ? (
          <img src={product.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <Icon className="size-12 text-slate-400" strokeWidth={1.25} aria-hidden />
        )}
        <span className="absolute top-2 left-2 rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 shadow-sm">{product.sku}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs text-slate-500">{product.categoryName}</p>
        <h3 className="line-clamp-2 min-h-10 text-sm leading-snug font-semibold">{product.name}</h3>
        <div className="mt-auto flex items-end justify-between gap-2">
          <div>
            <p className="text-lg font-bold tabular-nums">{formatSoles(product.unitPrice)}</p>
            <p className="text-[11px] text-slate-500">por {product.unit} · sin IGV</p>
          </div>
          <StockBadge stock={product.stock} minStock={product.minStock} />
        </div>
        <button
          type="button"
          className="btn-primary mt-1 w-full"
          disabled={outOfStock}
          onClick={() => {
            cart.add(product);
            toast('success', `${product.sku} agregado al carrito`);
          }}
        >
          <Plus className="size-4" /> {outOfStock ? 'Sin stock' : 'Agregar'}
        </button>
      </div>
    </article>
  );
}

export function Catalog({ products }: { products: Product[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
