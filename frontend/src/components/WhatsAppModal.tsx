import { Check, Copy, ExternalLink, MessageCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { OrderDetail } from '../types';

/** Vista previa del mensaje + enlace wa.me real con la cotización en soles. */
export function WhatsAppModal({ order, onClose }: { order: OrderDetail | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!order) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [order, onClose]);

  if (!order) return null;

  const copy = async () => {
    await navigator.clipboard.writeText(order.links.whatsappText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="wa-title" onClick={onClose}>
      <div className="card w-full max-w-lg overflow-hidden" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <MessageCircle className="size-5 text-[#1f9d55]" />
          <h2 id="wa-title" className="font-semibold">
            Enviar {order.code} por WhatsApp
          </h2>
          <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>
        <div className="bg-[#efeae2] p-5">
          <div className="ml-auto max-w-[90%] rounded-xl rounded-tr-sm bg-[#d9fdd3] p-3 text-sm whitespace-pre-wrap text-slate-800 shadow-sm">
            {order.links.whatsappText}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-4">
          <button type="button" onClick={copy} className="btn-secondary">
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? 'Copiado' : 'Copiar texto'}
          </button>
          <a href={order.links.whatsapp} target="_blank" rel="noopener noreferrer" className="btn-whatsapp">
            <ExternalLink className="size-4" /> Abrir WhatsApp
          </a>
        </div>
        <p className="px-5 pb-4 text-xs text-slate-500">
          Se abre wa.me con el mensaje prellenado; eliges el contacto en WhatsApp. Los teléfonos de la demo son ficticios.
        </p>
      </div>
    </div>
  );
}
