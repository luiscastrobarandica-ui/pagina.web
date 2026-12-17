import { supabase, isDemoMode } from './supabase';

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
  photos: string[];
}

export interface NewReview {
  name: string;
  city: string;
  rating: number;
  comment: string;
  product_id: string | null;
  product_name: string;
  photos: string[];
}

const COLS = 'id, created_at, name, city, rating, comment, product_id, product_name, approved, reply, photos';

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
  return ((data ?? []) as Review[]).map(norm);
}

const norm = (r: Review): Review => ({ ...r, photos: Array.isArray(r.photos) ? r.photos : [] });

const BUCKET = 'review-photos';
export const MAX_REVIEW_PHOTOS = 3;

/** Reduce la foto (máx. 1200 px, JPEG) para que suba rápido desde el celular. */
function shrinkPhoto(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('formato'));
    };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = Math.min(1, 1200 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * ratio));
      c.height = Math.max(1, Math.round(img.height * ratio));
      const ctx = c.getContext('2d');
      if (!ctx) return reject(new Error('canvas'));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => (b ? resolve(b) : reject(new Error('canvas'))), 'image/jpeg', 0.82);
    };
    img.src = url;
  });
}

/** Sube una foto de reseña y devuelve su dirección pública. */
export async function uploadReviewPhoto(file: File): Promise<string> {
  const blob = await shrinkPhoto(file);
  if (isDemoMode) {
    // Modo de prueba: la foto se queda en este navegador
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }
  const path = `resenas/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Borra del almacenamiento las fotos indicadas (errores ignorados: lo importante es quitarlas de la reseña). */
async function removePhotoFiles(urls: string[]): Promise<void> {
  const paths = urls.map(u => u.split(`/${BUCKET}/`)[1]).filter((p): p is string => !!p);
  if (!paths.length || isDemoMode) return;
  await supabase.storage.from(BUCKET).remove(paths).catch(() => {});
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
  return ((data ?? []) as Review[]).map(norm);
}

export async function updateReview(id: string, patch: Partial<Pick<Review, 'approved' | 'reply'>>): Promise<void> {
  const { error } = await client().from('reviews').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteReview(review: Review): Promise<void> {
  const { error } = await client().from('reviews').delete().eq('id', review.id);
  if (error) throw error;
  await removePhotoFiles(review.photos);
}

/** Admin: quita una foto de la reseña y la borra del almacenamiento. */
export async function deleteReviewPhoto(review: Review, url: string): Promise<void> {
  const { error } = await client()
    .from('reviews')
    .update({ photos: review.photos.filter(p => p !== url) })
    .eq('id', review.id);
  if (error) throw error;
  await removePhotoFiles([url]);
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
