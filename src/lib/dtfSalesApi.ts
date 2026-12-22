import { supabase } from './supabase';

export interface DtfSale {
  id: string;
  sold_at: string;
  customer_name: string;
  meters: number;
  mounting: boolean;
  price_cop: number;
  payment: string;
  note: string | null;
  voided: boolean;
}

const COLS = 'id, sold_at, customer_name, meters, mounting, price_cop, payment, note, voided';

function client() {
  if (!supabase) throw new Error('Supabase no está conectado a este proyecto todavía.');
  return supabase;
}

const norm = (r: DtfSale): DtfSale => ({ ...r, meters: Number(r.meters), price_cop: Number(r.price_cop) });

export async function fetchDtfSales(limit = 40): Promise<DtfSale[]> {
  const { data, error } = await client().from('dtf_sales').select(COLS).order('sold_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return ((data ?? []) as DtfSale[]).map(norm);
}

/** Sales in a date range (for the summary); `since` is an ISO timestamp. */
export async function fetchDtfSalesSince(since: string | null): Promise<DtfSale[]> {
  let q = client().from('dtf_sales').select(COLS).eq('voided', false).order('sold_at', { ascending: false }).limit(5000);
  if (since) q = q.gte('sold_at', since);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as DtfSale[]).map(norm);
}

export async function registerDtfSale(input: {
  customerName: string;
  meters: number;
  mounting: boolean;
  priceCop: number;
  payment: string;
  note: string;
  soldAt: string;
}): Promise<void> {
  const { error } = await client().from('dtf_sales').insert({
    customer_name: input.customerName.trim().slice(0, 80),
    meters: Math.round(input.meters * 100) / 100,
    mounting: input.mounting,
    price_cop: Math.max(0, Math.round(input.priceCop)),
    payment: input.payment,
    note: input.note.trim() ? input.note.trim().slice(0, 300) : null,
    sold_at: input.soldAt,
  });
  if (error) throw error;
}

export async function setDtfSaleVoided(id: string, voided: boolean): Promise<void> {
  const { error } = await client().from('dtf_sales').update({ voided }).eq('id', id);
  if (error) throw error;
}
