/** Tipos compartidos con la API (espejo de los DTO del backend). */

export type OrderStatus = 'quote' | 'pending' | 'confirmed' | 'shipped' | 'cancelled';
export type OrderSource = 'web' | 'ai_assistant' | 'whatsapp_sim';
export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

export interface Category {
  id: number;
  name: string;
  productCount: number;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  categoryId: number;
  categoryName: string;
  unit: string;
  unitPrice: number;
  stock: number;
  minStock: number;
  imageUrl: string | null;
  active: boolean;
  lowStock: boolean;
}

export interface Customer {
  id: number;
  companyName: string;
  ruc: string;
  contactName: string;
  phone: string | null;
  email: string | null;
  city: string;
}

export interface OrderSummary {
  id: number;
  code: string;
  quoteCode: string | null;
  status: OrderStatus;
  source: OrderSource;
  customerId: number;
  companyName: string;
  subtotal: number;
  igv: number;
  total: number;
  itemCount: number;
  expiresAt: string | null;
  isExpired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  productId: number;
  sku: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderDetail extends OrderSummary {
  notes: string | null;
  customer: Customer;
  items: OrderItem[];
  links: { print: string; whatsapp: string; whatsappText: string };
}

export interface Movement {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  orderId: number | null;
  orderCode: string | null;
  movementType: MovementType;
  quantity: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export interface DashboardSummary {
  periodDays: number;
  salesMonth: { total: number; orders: number; previousMonthTotal: number };
  salesPeriod: { total: number; orders: number; averageTicket: number };
  openQuotes: { count: number; total: number; expiringSoon: number };
  pendingOrders: number;
  criticalSkus: Array<{ id: number; sku: string; name: string; stock: number; minStock: number }>;
  salesByChannel: Array<{ source: OrderSource; orders: number; total: number }>;
  topProducts: Array<{ sku: string; name: string; quantity: number; revenue: number }>;
}

export interface ToolTrace {
  tool: string;
  args: unknown;
  ok: boolean;
  ms: number;
}

export interface AgentResponse {
  reply: string;
  quote: OrderDetail | null;
  toolCalls: ToolTrace[];
  interactionId: string | null;
  model: string;
}

export interface WhatsAppSimResponse {
  to: string;
  customer: { id: number; companyName: string } | null;
  reply: string;
  quote: OrderDetail | null;
  quoteMessage: string | null;
  whatsappUrl: string;
  toolCalls: ToolTrace[];
  interactionId: string | null;
}

export interface Health {
  status: 'ok' | 'degraded';
  db: 'up' | 'down';
  dbLatencyMs?: number;
  model?: string;
}
