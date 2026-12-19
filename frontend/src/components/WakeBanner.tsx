import { Loader2, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useHealth } from '../api/hooks';

/**
 * Banner sutil: el backend gratuito de Render se duerme tras 15 min sin
 * tráfico y tarda ~1 min en despertar. Solo aparece si /api/health demora.
 */
export function WakeBanner() {
  const health = useHealth();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!health.isPending) return;
    const timer = setTimeout(() => setSlow(true), 2500);
    return () => clearTimeout(timer);
  }, [health.isPending]);

  if (health.isError) {
    return (
      <div className="flex items-center justify-center gap-2 bg-red-50 px-4 py-2 text-sm text-red-800 print:hidden" role="alert">
        <WifiOff className="size-4" /> No se pudo conectar con el servidor. Revisa la URL de la API o intenta en un minuto.
      </div>
    );
  }
  if (health.isPending && slow) {
    return (
      <div className="flex items-center justify-center gap-2 bg-amber-50 px-4 py-2 text-sm text-amber-900 print:hidden" role="status">
        <Loader2 className="size-4 animate-spin" />
        Despertando el servidor gratuito… la primera carga puede tardar hasta ~60 s.
      </div>
    );
  }
  if (health.data?.db === 'down') {
    return (
      <div className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 print:hidden" role="status">
        La base de datos se está reactivando. Reintentando…
      </div>
    );
  }
  return null;
}
