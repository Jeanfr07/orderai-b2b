import { AlertTriangle, Search } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useCategories, useProducts } from '../api/hooks';
import { Catalog } from '../components/Catalog';
import { EmptyState, ErrorState, Spinner } from '../components/ui';

export function CatalogPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<number | undefined>();
  const [lowStock, setLowStock] = useState(false);
  const deferredSearch = useDeferredValue(search.trim());

  const categories = useCategories();
  const products = useProducts({ search: deferredSearch || undefined, category, lowStock });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Catálogo B2B</h1>
          <p className="text-sm text-slate-500">Precios en soles sin IGV, stock en tiempo real desde PostgreSQL.</p>
        </div>
        <p className="text-sm text-slate-500">{products.data ? `${products.data.length} productos` : ''}</p>
      </div>

      <div className="card flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar productos</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Buscar por nombre, SKU o categoría…" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={80} />
        </label>
        <select className="input md:w-64" value={category ?? ''} onChange={(event) => setCategory(event.target.value ? Number(event.target.value) : undefined)} aria-label="Filtrar por categoría">
          <option value="">Todas las categorías</option>
          {categories.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.productCount})
            </option>
          ))}
        </select>
        <label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${lowStock ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-300 bg-white text-slate-700'}`}>
          <input type="checkbox" className="accent-amber-600" checked={lowStock} onChange={(event) => setLowStock(event.target.checked)} />
          <AlertTriangle className="size-4" /> Solo stock crítico
        </label>
      </div>

      {products.isPending ? (
        <Spinner label="Cargando catálogo…" />
      ) : products.isError ? (
        <ErrorState error={products.error} onRetry={() => products.refetch()} />
      ) : products.data.length === 0 ? (
        <EmptyState title="No hay productos que coincidan">Prueba con otro término o quita los filtros.</EmptyState>
      ) : (
        <div className={products.isFetching ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <Catalog products={products.data} />
        </div>
      )}
    </section>
  );
}
