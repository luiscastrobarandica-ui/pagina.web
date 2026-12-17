import { supabase } from './supabase';
import { FABRICS, type CartItem, type Fabric, type Size } from '../data';

export type OrderStatus = 'pendiente' | 'confirmado' | 'cancelado';

/** Etapa de producción/entrega que el cliente puede consultar con su código. */
export type OrderStage = 'recibido' | 'produccion' | 'listo' | 'enviado' | 'entregado';
export const STAGES: { id: OrderStage; label: string; hint: string }[] = [
  { id: 'recibido', label: 'Recibido', hint: 'Recibimos tu pedido y estamos confirmando el pago.' },
  { id: 'produccion', label: 'En producción', hint: 'Estamos estampando tus camisetas.' },
  { id: 'listo', label: 'Listo', hint: 'Tu pedido está listo para entregar o recoger.' },
  { id: 'enviado', label: 'Enviado', hint: 'Tu pedido va en camino.' },
  { id: 'entregado', label: 'Entregado', hint: '¡Tu pedido fue entregado! Gracias por comprar en RomStil.' },
];

export interface OrderCustomer {
  name: string;
  phone: string;
  city: string;
  address: string;
  pickup: boolean;
  isCompany: boolean;
  company: string;
  nit: string;
  billingEmail: string;
}

export interface OrderItem {
  name: string;
  detail: string;
  qty: number;
  price: number; // COP per unit
  productId: string | null; // null = custom DTF design
  color: string;
  size: Size | '';
  fabric?: Fabric;
  saleId?: string; // set once the admin registers it as a sale
}

export interface OrderRow {
  id: string;
  code: string;
  created_at: string;
  status: OrderStatus;
  stage?: OrderStage;
  customer: OrderCustomer;
  items: OrderItem[];
  subtotal: number;
  payment: string;
}

export const PAYMENT_LABEL: Record<string, string> = {
  nequi: 'Nequi',
  breb: 'Llave Bre-B',
  efectivo: 'Efectivo',
};

/** Short, readable, deterministic code: the same order sent twice keeps its code (no duplicates). */
export function orderCode(content: string): string {
  let h = 2166136261;
  for (let i = 0; i < content.length; i++) {
    h ^= content.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no 0/O/1/I
  let n = h >>> 0;
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[n % alphabet.length];
    n = Math.floor(n / alphabet.length) ^ (i * 7919);
    n >>>= 0;
  }
  return `RS-${out}`;
}

export function toOrderItems(items: CartItem[]): OrderItem[] {
  return items.map(i => ({
    name: i.name,
    detail: i.detail,
    qty: i.qty,
    price: i.price,
    productId: i.productId ?? null,
    color: i.color ?? i.mockup?.base ?? '',
    size: i.size ?? '',
    fabric: i.fabric,
  }));
}

/** Tela de un producto del pedido (los pedidos viejos solo la tienen en el detalle). */
export function itemFabric(it: OrderItem): Fabric {
  return it.fabric ?? FABRICS.find(f => it.detail.startsWith(f)) ?? 'Polialgodón';
}

/**
 * Saves the order as "pendiente" (anonymous insert; visitors can never read orders back).
 * Re-sending the same order is ignored thanks to the unique code.
 */
export async function submitOrder(order: Omit<OrderRow, 'id' | 'created_at' | 'status'>): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .upsert({ ...order, status: 'pendiente' }, { onConflict: 'code', ignoreDuplicates: true });
  if (error) throw error;
}

export async function fetchOrders(): Promise<OrderRow[]> {
  const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []) as OrderRow[];
}

export async function updateOrder(id: string, patch: Partial<Pick<OrderRow, 'status' | 'items' | 'stage'>>): Promise<void> {
  const { error } = await supabase.from('orders').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}

export interface OrderStatusResult {
  code: string;
  status: OrderStatus;
  stage: OrderStage;
  created_at: string;
  updated_at: string;
}

/** Consulta pública: solo devuelve el estado, nunca los datos del cliente. */
export async function lookupOrder(code: string): Promise<OrderStatusResult | null> {
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc('order_status', { p_code: code.trim() });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as OrderStatusResult | undefined;
  return row ?? null;
}
