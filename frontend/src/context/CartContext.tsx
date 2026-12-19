import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { OrderDetail, Product } from '../types';

export interface CartLine {
  productId: number;
  sku: string;
  name: string;
  unit: string;
  unitPrice: number;
  /** null = desconocido (línea cargada desde una cotización). */
  stock: number | null;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  customerId: number | null;
  isOpen: boolean;
  count: number;
  add: (product: Product, quantity?: number) => void;
  setQuantity: (productId: number, quantity: number) => void;
  remove: (productId: number) => void;
  clear: () => void;
  setCustomerId: (id: number | null) => void;
  loadQuote: (order: OrderDetail) => void;
  open: () => void;
  close: () => void;
}

const CartContext = createContext<CartState | null>(null);
const STORAGE_KEY = 'orderai.cart.v1';

function readStorage(): { lines: CartLine[]; customerId: number | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* almacenamiento no disponible o corrupto: empezamos vacío */
  }
  return { lines: [], customerId: null };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(readStorage);
  const [lines, setLines] = useState<CartLine[]>(initial.lines);
  const [customerId, setCustomerId] = useState<number | null>(initial.customerId);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lines, customerId }));
  }, [lines, customerId]);

  const add = useCallback((product: Product, quantity = 1) => {
    setLines((current) => {
      const existing = current.find((line) => line.productId === product.id);
      if (existing) {
        return current.map((line) =>
          line.productId === product.id ? { ...line, quantity: line.quantity + quantity, stock: product.stock } : line,
        );
      }
      return [
        ...current,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          unit: product.unit,
          unitPrice: product.unitPrice,
          stock: product.stock,
          quantity,
        },
      ];
    });
  }, []);

  const setQuantity = useCallback((productId: number, quantity: number) => {
    setLines((current) =>
      current.map((line) => (line.productId === productId ? { ...line, quantity: Math.max(1, Math.floor(quantity) || 1) } : line)),
    );
  }, []);

  const remove = useCallback((productId: number) => {
    setLines((current) => current.filter((line) => line.productId !== productId));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  /** "Cargar al carrito" desde una cotización de la IA o del dashboard. */
  const loadQuote = useCallback((order: OrderDetail) => {
    setLines(
      order.items.map((item) => ({
        productId: item.productId,
        sku: item.sku,
        name: item.name,
        unit: item.unit,
        unitPrice: item.unitPrice,
        stock: null,
        quantity: item.quantity,
      })),
    );
    setCustomerId(order.customerId);
    setIsOpen(true);
  }, []);

  const value = useMemo<CartState>(
    () => ({
      lines,
      customerId,
      isOpen,
      count: lines.reduce((sum, line) => sum + line.quantity, 0),
      add,
      setQuantity,
      remove,
      clear,
      setCustomerId,
      loadQuote,
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
    }),
    [lines, customerId, isOpen, add, setQuantity, remove, clear, loadQuote],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart debe usarse dentro de CartProvider');
  return context;
}
