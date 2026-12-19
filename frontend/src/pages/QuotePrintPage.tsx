import { ArrowLeft, MessageCircle, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useOrder } from '../api/hooks';
import { PrintQuote } from '../components/PrintQuote';
import { ErrorState, Spinner } from '../components/ui';
import { WhatsAppModal } from '../components/WhatsAppModal';

/** /cotizaciones/:id/imprimir → vista limpia para imprimir o guardar como PDF. */
export function QuotePrintPage() {
  const id = Number(useParams().id);
  const order = useOrder(id);
  const [showWhatsApp, setShowWhatsApp] = useState(false);

  useEffect(() => {
    if (order.data) document.title = `${order.data.code} · ${order.data.customer.companyName}`;
  }, [order.data]);

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center gap-2 px-4 print:hidden">
        <Link to="/dashboard" className="btn-ghost">
          <ArrowLeft className="size-4" /> Volver
        </Link>
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn-whatsapp" onClick={() => setShowWhatsApp(true)} disabled={!order.data}>
            <MessageCircle className="size-4" /> WhatsApp
          </button>
          <button type="button" className="btn-primary" onClick={() => window.print()} disabled={!order.data}>
            <Printer className="size-4" /> Imprimir / Guardar PDF
          </button>
        </div>
      </div>
      {!Number.isInteger(id) || id <= 0 ? (
        <div className="mx-auto max-w-3xl px-4">
          <ErrorState error={new Error('Identificador de cotización inválido')} />
        </div>
      ) : order.isPending ? (
        <Spinner label="Cargando documento…" />
      ) : order.isError ? (
        <div className="mx-auto max-w-3xl px-4">
          <ErrorState error={order.error} onRetry={() => order.refetch()} />
        </div>
      ) : (
        <PrintQuote order={order.data} />
      )}
      <WhatsAppModal order={showWhatsApp ? (order.data ?? null) : null} onClose={() => setShowWhatsApp(false)} />
    </div>
  );
}
