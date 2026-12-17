import { supabase } from './supabase';

export interface Review {
  id: string;
  created_at: string;
  name: string;
  city: string;
  rating: number;
  comment: string;
  product_id: string | null;
  product_name: string;
  approved: boolean;
  reply: string;
}

export interface NewReview {
  name: string;
  city: string;
  rating: number;
  comment: string;
  product_id: string | null;
  product_name: string;
}

const COLS = 'id, created_at, name, city, rating, comment, product_id, product_name, approved, reply';

const client = () => supabase;

/** Reseñas visibles para todos (solo las aprobadas). */
export async function fetchPublicReviews(): Promise<Review[]> {
  const { data, error } = await client()
    .from('reviews')
    .select(COLS)
    .eq('approved', true)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Review[];
}

/** El cliente envía su reseña; queda pendiente hasta que el admin la apruebe. */
export async function submitReview(r: NewReview): Promise<void> {
  const { error } = await client()
    .from('reviews')
    .insert({ ...r, approved: false, reply: '' });
  if (error) throw error;
}

/** Admin: todas las reseñas (pendientes y publicadas). */
export async function fetchAllReviews(): Promise<Review[]> {
  const { data, error } = await client()
    .from('reviews')
    .select(COLS)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as Review[];
}

export async function updateReview(id: string, patch: Partial<Pick<Review, 'approved' | 'reply'>>): Promise<void> {
  const { error } = await client().from('reviews').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteReview(id: string): Promise<void> {
  const { error } = await client().from('reviews').delete().eq('id', id);
  if (error) throw error;
}

/** Promedio y cantidad de reseñas publicadas por producto. */
export function ratingsByProduct(reviews: Review[]): Record<string, { avg: number; count: number }> {
  const acc: Record<string, { sum: number; count: number }> = {};
  for (const r of reviews) {
    if (!r.product_id) continue;
    const a = (acc[r.product_id] ??= { sum: 0, count: 0 });
    a.sum += r.rating;
    a.count += 1;
  }
  return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, { avg: v.sum / v.count, count: v.count }]));
}
