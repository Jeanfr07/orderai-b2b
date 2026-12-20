import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AgentResponse,
  Category,
  Customer,
  DashboardSummary,
  Health,
  Movement,
  OrderDetail,
  OrderSource,
  OrderStatus,
  OrderSummary,
  Product,
  WhatsAppSimResponse,
} from '../types';
import { api, API_URL, patch, post, toQuery } from './client';

export const keys = {
  health: ['health'] as const,
  products: (filters: object) => ['products', filters] as const,
  categories: ['categories'] as const,
  customers: ['customers'] as const,
  orders: (status?: string) => ['orders', status ?? 'all'] as const,
  order: (id: number) => ['order', id] as const,
  dashboard: ['dashboard'] as const,
  movements: (productId?: number) => ['movements', productId ?? 'all'] as const,
};

/** /api/health responde sin envoltorio { data } (formato estándar para monitores). */
export const useHealth = () =>
  useQuery({
    queryKey: keys.health,
    queryFn: async () => {
      const response = await fetch(`${API_URL}/api/health`);
      if (!response.ok && response.status !== 503) throw new Error(`Health ${response.status}`);
      return (await response.json()) as Health;
    },
    retry: 6,
    retryDelay: 5000,
    staleTime: 60_000,
  });

export interface ProductFilters {
  search?: string;
  category?: number;
  lowStock?: boolean;
}

export const useProducts = (filters: ProductFilters) =>
  useQuery({
    queryKey: keys.products(filters),
    queryFn: () => api<Product[]>(`/api/products${toQuery({ ...filters })}`),
    placeholderData: keepPreviousData,
  });

export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: () => api<Category[]>('/api/categories'), staleTime: 5 * 60_000 });

export const useCustomers = () =>
  useQuery({ queryKey: keys.customers, queryFn: () => api<Customer[]>('/api/customers'), staleTime: 5 * 60_000 });

export const useOrders = (status?: OrderStatus) =>
  useQuery({
    queryKey: keys.orders(status),
    queryFn: () => api<OrderSummary[]>(`/api/orders${toQuery({ status, limit: 100 })}`),
    placeholderData: keepPreviousData,
  });

export const useOrder = (id: number) =>
  useQuery({ queryKey: keys.order(id), queryFn: () => api<OrderDetail>(`/api/orders/${id}`), enabled: id > 0 });

export const useDashboard = () =>
  useQuery({ queryKey: keys.dashboard, queryFn: () => api<DashboardSummary>('/api/dashboard/summary') });

export const useMovements = (productId?: number) =>
  useQuery({
    queryKey: keys.movements(productId),
    queryFn: () => api<Movement[]>(`/api/inventory/movements${toQuery({ productId, limit: 200 })}`),
    placeholderData: keepPreviousData,
  });

/** Tras cualquier escritura refrescamos stock, pedidos, KPIs y Kardex. */
function useInvalidateAll() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['products', 'orders', 'order', 'dashboard', 'movements'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );
}

export interface CreateOrderInput {
  customerId: number;
  status: 'quote' | 'confirmed';
  source?: OrderSource;
  items: Array<{ productId: number; quantity: number }>;
  notes?: string;
}

export function useCreateOrder() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: CreateOrderInput) => post<OrderDetail>('/api/orders', input),
    onSuccess: invalidate,
  });
}

export function useConvertQuote() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: (id: number) => post<OrderDetail>(`/api/orders/${id}/convert`), onSuccess: invalidate });
}

export function useUpdateStatus() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, status, reason }: { id: number; status: OrderStatus; reason?: string }) =>
      patch<OrderDetail>(`/api/orders/${id}/status`, { status, reason }),
    onSuccess: invalidate,
  });
}

export function useAdjustStock() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: number; type: 'IN' | 'ADJUSTMENT'; quantity: number; reason: string }) =>
      patch<Product>(`/api/products/${id}/stock`, body),
    onSuccess: invalidate,
  });
}

export function useAiChat() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: { message: string; interactionId?: string | null }) =>
      post<AgentResponse>('/api/ai/chat', { message: input.message, interactionId: input.interactionId ?? undefined }),
    onSuccess: (data) => (data.quote ? invalidate() : undefined),
  });
}

export function useWhatsAppSim() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: { from: string; text: string; interactionId?: string | null }) =>
      post<WhatsAppSimResponse>('/api/webhooks/whatsapp', { ...input, interactionId: input.interactionId ?? undefined }),
    onSuccess: (data) => (data.quote ? invalidate() : undefined),
  });
}

export function useResetDemo() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (key?: string) => post<{ ok: true }>('/api/admin/reset-demo', undefined, key ? { 'x-demo-key': key } : undefined),
    onSuccess: invalidate,
  });
}
