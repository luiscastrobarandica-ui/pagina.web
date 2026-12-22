import { supabase } from './supabase';
import { toRow } from './catalogApi';
import type { Fabric, Product } from '../data';

export interface StockRow {
  product_id: string;
  color: string;
  size: 'S' | 'M' | 'L' | 'XL';
  fabric: Fabric;
  qty: number;
}

export interface SaleRow {
  id: string;
  sold_at: string;
  channel: 'tienda' | 'web';
  product_id: string | null;
  product_name: string;
  color: string;
  size: 'S' | 'M' | 'L' | 'XL';
  qty: number;
  unit_price_cop: number;
  payment: string;
  note: string | null;
  from_stock: number;
  voided: boolean;
  fabric?: string;
}

export interface ProductRow {
  id: string;
  name: string;
  category: string;
  price_cop: number;
  promo_price_cop: number | null;
}

export class NotConfiguredError extends Error {
  constructor() {
    super('Supabase no está conectado a este proyecto todavía.');
  }
}

function client() {
  if (!supabase) throw new NotConfiguredError();
  return supabase;
}

export async function fetchProducts(): Promise<ProductRow[]> {
  const { data, error } = await client()
    .from('products')
    .select('id, name, category, price_cop, promo_price_cop')
    .order('name');
  if (error) throw error;
  return (data ?? []) as ProductRow[];
}

export type CatalogItem = Product;

/**
 * Makes sure every design of the catalog exists in `products` (same id as the web),
 * so stock and sales rows always point at the right design.
 */
export async function syncCatalog(catalog: Product[]): Promise<ProductRow[]> {
  const sb = client();
  if (catalog.length > 0) {
    const rows = catalog.map((p, i) => ({ ...toRow(p, i), updated_at: new Date().toISOString() }));
    const { error } = await sb.from('products').upsert(rows, { onConflict: 'id' });
    if (error) throw error;
  }
  return fetchProducts();
}

let lastSyncKey = '';
let lastSync: Promise<unknown> | null = null;

/** Syncs the catalog once per distinct catalog content (shared by every admin tab). */
export function ensureCatalogSynced(catalog: CatalogItem[]): Promise<unknown> {
  const k = JSON.stringify(catalog.map(toRow));
  if (k !== lastSyncKey || !lastSync) {
    lastSyncKey = k;
    lastSync = syncCatalog(catalog).catch(e => {
      lastSync = null; // allow retry next time
      throw e;
    });
  }
  return lastSync;
}

/** Turns Supabase/Postgres errors into friendly Spanish messages. */
export function friendlyError(e: unknown, fallback = 'Error de conexión'): string {
  const err = e as { message?: string; code?: string } | null;
  const msg = err?.message ?? '';
  const code = err?.code ?? '';
  if (/column .*fabric|fabric.* does not exist|p_fabric|stage/i.test(msg) || (code === 'PGRST202' && /register_sale/i.test(msg))) {
    return 'Falta actualizar la base de datos: ejecuta de nuevo el archivo supabase/schema.sql en el SQL Editor de Supabase.';
  }
  if (code === '42P01' || code === 'PGRST205' || /does not exist|could not find the table/i.test(msg)) {
    return 'Las tablas no existen en Supabase todavía. Ejecuta el archivo supabase/schema.sql en el SQL Editor de Supabase.';
  }
  if (code === 'PGRST202' || /could not find the function/i.test(msg)) {
    return 'Faltan las funciones register_sale / void_sale. Ejecuta supabase/schema.sql en el SQL Editor de Supabase.';
  }
  if (code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return 'Permiso denegado. Vuelve a iniciar sesión con tu cuenta de administrador.';
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Sin conexión con la base de datos. Revisa tu internet e intenta de nuevo.';
  }
  return msg || fallback;
}

export async function fetchStock(): Promise<StockRow[]> {
  const { data, error } = await client()
    .from('stock')
    .select('product_id, color, size, fabric, qty');
  if (error) throw error;
  return (data ?? []) as StockRow[];
}

export async function upsertStock(productId: string, color: string, size: StockRow['size'], fabric: Fabric, qty: number): Promise<void> {
  const { error } = await client()
    .from('stock')
    .upsert(
      { product_id: productId, color, size, fabric, qty: Math.max(0, qty), updated_at: new Date().toISOString() },
      { onConflict: 'product_id,color,size,fabric' }
    );
  if (error) throw error;
}

export async function fetchRecentSales(limit = 40): Promise<SaleRow[]> {
  const { data, error } = await client()
    .from('sales')
    .select('*')
    .order('sold_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as SaleRow[];
}

/** All sales, paging through Supabase's 1000-row limit. */
export async function fetchAllSales(): Promise<SaleRow[]> {
  const PAGE = 1000;
  const out: SaleRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client()
      .from('sales')
      .select('*')
      .order('sold_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as SaleRow[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export interface RegisterSaleInput {
  productId: string | null; // null = custom DTF design (no stock is touched)
  productName?: string; // required when productId is null
  color: string;
  size: StockRow['size'];
  fabric: Fabric;
  qty: number;
  unitPriceCop: number;
  channel: 'tienda' | 'web';
  payment: string;
  note?: string;
  soldAt: string; // ISO
}

export async function registerSale(input: RegisterSaleInput): Promise<SaleRow> {
  const { data, error } = await client().rpc('register_sale', {
    p_product_id: input.productId,
    p_color: input.color,
    p_size: input.size,
    p_qty: input.qty,
    p_unit_price: input.unitPriceCop,
    p_channel: input.channel,
    p_payment: input.payment,
    p_note: input.note?.trim() ? input.note.trim() : null,
    p_sold_at: input.soldAt,
    p_product_name: input.productId ? null : (input.productName?.trim() || 'Diseño personalizado (DTF)'),
    p_fabric: input.fabric,
  });
  if (error) throw error;
  return data as SaleRow;
}

export async function voidSale(saleId: string): Promise<void> {
  const { error } = await client().rpc('void_sale', { p_sale_id: saleId });
  if (error) throw error;
}

/** Visitas por día (contador anónimo). */
export async function fetchVisits(days = 90): Promise<{ day: string; views: number }[]> {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const { data, error } = await client().from('visits').select('day, views').gte('day', since).order('day');
  if (error) throw error;
  return (data ?? []) as { day: string; views: number }[];
}

/** Copia completa de los datos de la tienda (para guardar en el computador). */
export async function fetchBackup(): Promise<Record<string, unknown>> {
  const c = client();
  const all = async (table: string) => {
    const out: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await c.from(table).select('*').range(from, from + 999);
      if (error) throw error;
      out.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return out;
  };
  const [products, stock, sales, orders, settings] = await Promise.all(
    ['products', 'stock', 'sales', 'orders', 'settings'].map(all)
  );
  const dtf_sales = await all('dtf_sales').catch(() => []); // tabla nueva: puede no existir aún
  return { app: 'romstil', version: 1, created_at: new Date().toISOString(), products, stock, sales, orders, settings, dtf_sales };
}
