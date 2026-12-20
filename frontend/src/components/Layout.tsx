import { Bot, ClipboardList, LayoutDashboard, ShoppingCart, Store } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { AiAssistant } from './AiAssistant';
import { CartDrawer } from './CartDrawer';
import { WakeBanner } from './WakeBanner';

const NAV = [
  { to: '/', label: 'Catálogo', icon: Store },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/kardex', label: 'Kardex', icon: ClipboardList },
];

export function Layout() {
  const cart = useCart();
  const [aiOpen, setAiOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <WakeBanner />
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <NavLink to="/" className="flex items-center gap-2 font-bold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-8" />
            <span>
              OrderAI <span className="text-brand-600">B2B</span>
            </span>
          </NavLink>
          <nav className="ml-4 hidden items-center gap-1 sm:flex" aria-label="Principal">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                <Icon className="size-4" /> {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => setAiOpen(true)} className="btn-secondary">
              <Bot className="size-4 text-brand-600" />
              <span className="hidden sm:inline">Asistente IA</span>
            </button>
            <button type="button" onClick={cart.open} className="btn-primary relative" aria-label={`Abrir carrito (${cart.count} unidades)`}>
              <ShoppingCart className="size-4" />
              <span className="hidden sm:inline">Carrito</span>
              {cart.lines.length > 0 && (
                <span className="absolute -top-2 -right-2 grid min-w-5 place-items-center rounded-full bg-slate-900 px-1 text-[11px] font-bold">
                  {cart.lines.length}
                </span>
              )}
            </button>
          </div>
        </div>
        <nav className="flex justify-around border-t border-slate-100 sm:hidden" aria-label="Principal móvil">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 py-2 text-xs ${isActive ? 'text-brand-700' : 'text-slate-500'}`
              }
            >
              <Icon className="size-4" /> {label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-slate-400">
        Demo con datos 100 % ficticios · Precios en soles sin IGV · IGV 18 % calculado en el servidor
      </footer>

      <CartDrawer />
      <AiAssistant open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
