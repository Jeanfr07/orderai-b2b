import { Bot, ExternalLink, Loader2, MessageCircle, RotateCcw, Send, Smartphone, Sparkles, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import { useAiChat, useCustomers, useWhatsAppSim } from '../api/hooks';
import type { OrderDetail, ToolTrace } from '../types';
import { QuoteCard, ToolTraceAccordion } from './QuoteCard';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant' | 'error';
  text: string;
  quote?: OrderDetail | null;
  toolCalls?: ToolTrace[];
  waLink?: string;
}

/** 3 escenarios rápidos para la demo con cliente. */
const SCENARIOS = [
  {
    label: 'Cotizar para minera',
    text: 'Cotiza 50 discos de corte de 4½" (CD-001) y 20 pares de guantes de cuero para Minera Cerro Ficticio',
  },
  { label: 'Stock crítico y ventas', text: '¿Qué productos están en stock crítico y cuánto vendimos este mes?' },
  { label: 'Estado de pedido', text: '¿En qué estado está el pedido PED-2026-003 y qué incluye?' },
];

const WA_SCENARIOS = [
  'Hola, necesito cotizar 10 cascos con ratchet y 30 lentes de seguridad',
  'Buenas, ¿tienen rotomartillos SDS Plus? Necesito 5',
  '¿Cómo va mi pedido?',
];

let nextId = 1;

/** Renderiza **negritas** (Markdown) y *negritas* (WhatsApp) sin HTML peligroso. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return (
    <>
      {parts.map((part, index): ReactNode => {
        const bold = part.match(/^\*\*([^*]+)\*\*$/) ?? part.match(/^\*([^*\n]+)\*$/);
        return bold ? <strong key={index}>{bold[1]}</strong> : <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

export function AiAssistant({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'assistant' | 'whatsapp'>('assistant');

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div className={`fixed inset-0 z-40 print:hidden ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
      <div className={`absolute inset-0 bg-slate-900/30 transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Asistente IA"
        className={`absolute inset-y-0 right-0 flex w-full max-w-lg flex-col bg-white shadow-2xl transition-transform duration-200 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3">
          <div className="grid size-8 place-items-center rounded-lg bg-brand-50">
            <Sparkles className="size-4 text-brand-600" />
          </div>
          <div>
            <h2 className="leading-tight font-semibold">Asistente comercial IA</h2>
            <p className="text-xs text-slate-500">Gemini con function calling sobre stock y pedidos reales</p>
          </div>
          <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Cerrar asistente">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex border-b border-slate-200 px-3" role="tablist">
          {(
            [
              ['assistant', 'Asistente', Bot],
              ['whatsapp', 'Simulador WhatsApp', Smartphone],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium ${
                tab === key ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
        {/* Ambas pestañas quedan montadas para conservar cada conversación. */}
        <div className={tab === 'assistant' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <AssistantChat />
        </div>
        <div className={tab === 'whatsapp' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <WhatsAppSimulator />
        </div>
      </aside>
    </div>
  );
}

function useAutoScroll(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' });
  }, [dep]);
  return ref;
}

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : 'No se pudo contactar al asistente.');

function AssistantChat() {
  const chat = useAiChat();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const scrollRef = useAutoScroll([messages.length, chat.isPending]);

  const send = (text: string) => {
    const message = text.trim();
    if (message.length < 2 || chat.isPending) return;
    setMessages((current) => [...current, { id: nextId++, role: 'user', text: message }]);
    setInput('');
    chat.mutate(
      { message, interactionId },
      {
        onSuccess: (data) => {
          setInteractionId(data.interactionId);
          setMessages((current) => [
            ...current,
            { id: nextId++, role: 'assistant', text: data.reply, quote: data.quote, toolCalls: data.toolCalls },
          ]);
        },
        onError: (error) => setMessages((current) => [...current, { id: nextId++, role: 'error', text: errorText(error) }]),
      },
    );
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    send(input);
  };

  const reset = () => {
    setMessages([]);
    setInteractionId(null);
  };

  return (
    <>
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4">
        {messages.length === 0 && (
          <div className="space-y-3 py-4 text-center">
            <Bot className="mx-auto size-10 text-slate-300" />
            <p className="text-sm text-slate-600">Pregunta por stock, KPIs o estado de pedidos, o pide una cotización con IGV.</p>
            <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">Escenarios rápidos de demo</p>
          </div>
        )}
        {messages.map((message) => (
          <div key={message.id} className={message.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                message.role === 'user'
                  ? 'rounded-br-sm bg-slate-900 text-white'
                  : message.role === 'error'
                    ? 'border border-red-200 bg-red-50 text-red-800'
                    : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800 shadow-sm'
              }`}
            >
              <RichText text={message.text} />
              {message.quote && <QuoteCard quote={message.quote} />}
              {message.toolCalls && message.toolCalls.length > 0 && (
                <div className="-mx-3.5 -mb-2.5 mt-2">
                  <ToolTraceAccordion toolCalls={message.toolCalls} />
                </div>
              )}
            </div>
          </div>
        ))}
        {chat.isPending && (
          <div className="flex items-center gap-2 text-sm text-slate-500" role="status">
            <Loader2 className="size-4 animate-spin" /> El agente está consultando inventario y pedidos…
          </div>
        )}
      </div>
      <div className="space-y-2 border-t border-slate-200 p-3">
        <div className="flex flex-wrap gap-1.5">
          {SCENARIOS.map((scenario) => (
            <button
              key={scenario.label}
              type="button"
              onClick={() => send(scenario.text)}
              disabled={chat.isPending}
              className="rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100 disabled:opacity-50"
              title={scenario.text}
            >
              {scenario.label}
            </button>
          ))}
          {messages.length > 0 && (
            <button type="button" onClick={reset} className="btn-ghost ml-auto">
              <RotateCcw className="size-3.5" /> Nueva conversación
            </button>
          )}
        </div>
        <form onSubmit={onSubmit} className="flex gap-2">
          <input
            className="input"
            placeholder="Ej.: Cotiza 10 amoladoras de 4½ para Constructora Misti"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            maxLength={1000}
            aria-label="Mensaje para el asistente"
          />
          <button type="submit" className="btn-primary" disabled={chat.isPending || input.trim().length < 2} aria-label="Enviar">
            <Send className="size-4" />
          </button>
        </form>
      </div>
    </>
  );
}

function WhatsAppSimulator() {
  const customers = useCustomers();
  const simulate = useWhatsAppSim();
  const [from, setFrom] = useState('51900000101');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const scrollRef = useAutoScroll([messages.length, simulate.isPending]);

  const send = (text: string) => {
    const message = text.trim();
    if (!message || simulate.isPending) return;
    setMessages((current) => [...current, { id: nextId++, role: 'user', text: message }]);
    setInput('');
    simulate.mutate(
      { from, text: message, interactionId },
      {
        onSuccess: (data) => {
          setInteractionId(data.interactionId);
          setMessages((current) => [
            ...current,
            {
              id: nextId++,
              role: 'assistant',
              text: data.quoteMessage ? `${data.reply}\n\n${data.quoteMessage}` : data.reply,
              quote: data.quote,
              toolCalls: data.toolCalls,
              waLink: data.whatsappUrl,
            },
          ]);
        },
        onError: (error) => setMessages((current) => [...current, { id: nextId++, role: 'error', text: errorText(error) }]),
      },
    );
  };

  const changeSender = (value: string) => {
    setFrom(value);
    setMessages([]);
    setInteractionId(null);
  };

  return (
    <>
      <div className="flex items-center gap-2 border-b border-slate-200 bg-[#075e54] px-4 py-2 text-white">
        <MessageCircle className="size-4" />
        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs">
          <span className="shrink-0 opacity-80">Escribe como:</span>
          <select
            value={from}
            onChange={(event) => changeSender(event.target.value)}
            className="min-w-0 flex-1 truncate rounded bg-white/15 px-2 py-1 text-xs text-white focus:outline-none [&>option]:text-slate-900"
          >
            {customers.data
              ?.filter((customer) => customer.phone)
              .map((customer) => (
                <option key={customer.id} value={customer.phone!}>
                  {customer.contactName} · {customer.companyName} (+{customer.phone})
                </option>
              ))}
            <option value="51999999999">Número desconocido (+51999999999)</option>
          </select>
        </label>
      </div>
      <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] px-4 py-4">
        {messages.length === 0 && (
          <p className="mx-auto max-w-xs rounded-lg bg-[#fff3c4] px-3 py-2 text-center text-xs text-slate-700 shadow-sm">
            Simula un mensaje entrante. Se envía a <code>POST /api/webhooks/whatsapp</code>, que reutiliza el mismo agente IA.
          </p>
        )}
        {messages.map((message) => (
          <div key={message.id} className={message.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={`max-w-[90%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap shadow-sm ${
                message.role === 'user' ? 'rounded-tr-none bg-[#d9fdd3]' : message.role === 'error' ? 'bg-red-50 text-red-800' : 'rounded-tl-none bg-white'
              }`}
            >
              <RichText text={message.text} />
              {message.waLink && (
                <a href={message.waLink} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#128c7e] hover:underline">
                  <ExternalLink className="size-3" /> Abrir respuesta en WhatsApp (wa.me)
                </a>
              )}
              {message.toolCalls && message.toolCalls.length > 0 && (
                <div className="-mx-3 -mb-2 mt-1">
                  <ToolTraceAccordion toolCalls={message.toolCalls} />
                </div>
              )}
            </div>
          </div>
        ))}
        {simulate.isPending && <p className="text-xs text-slate-500">escribiendo…</p>}
      </div>
      <div className="space-y-2 border-t border-slate-200 p-3">
        <div className="flex flex-wrap gap-1.5">
          {WA_SCENARIOS.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => send(text)}
              disabled={simulate.isPending}
              className="max-w-full truncate rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              {text}
            </button>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            send(input);
          }}
          className="flex gap-2"
        >
          <input className="input" placeholder="Mensaje de WhatsApp…" value={input} onChange={(event) => setInput(event.target.value)} maxLength={1000} aria-label="Mensaje de WhatsApp" />
          <button type="submit" className="btn-whatsapp" disabled={simulate.isPending || !input.trim()} aria-label="Enviar mensaje">
            <Send className="size-4" />
          </button>
        </form>
      </div>
    </>
  );
}
