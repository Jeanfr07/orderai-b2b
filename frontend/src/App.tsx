import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { EmptyState, Spinner } from './components/ui';
import { CatalogPage } from './pages/CatalogPage';

// Carga diferida: Recharts y vistas secundarias no pesan en la primera carga del catálogo.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const KardexPage = lazy(() => import('./pages/KardexPage').then((m) => ({ default: m.KardexPage })));
const QuotePrintPage = lazy(() => import('./pages/QuotePrintPage').then((m) => ({ default: m.QuotePrintPage })));

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/cotizaciones/:id/imprimir" element={<QuotePrintPage />} />
        <Route element={<Layout />}>
          <Route index element={<CatalogPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="kardex" element={<KardexPage />} />
          <Route path="*" element={<EmptyState title="Página no encontrada" />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
