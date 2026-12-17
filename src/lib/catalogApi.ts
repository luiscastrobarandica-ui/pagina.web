import { supabase, isDemoMode } from './supabase';
import type { Product } from '../data';

/** Row shape of public.products (see supabase/schema.sql). */
export interface CatalogRow {
  id: string;
  name: string;
  category: string;
  price_cop: number;
  promo_price_cop: number | null;
  tag: string | null;
  image: string;
  colors: string[];
  sizes: string[];
  rating: number;
  reviews: number;
  available: boolean;
  sort_order: number;
}

export function toRow(p: Product, index: number): CatalogRow {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    price_cop: Math.round(p.price),
    promo_price_cop: p.promoPrice != null && p.promoPrice > 0 ? Math.round(p.promoPrice) : null,
    tag: p.tag?.trim() ? p.tag.trim() : null,
    image: p.image,
    colors: p.colors,
    sizes: p.sizes,
    rating: p.rating,
    reviews: p.reviews,
    available: p.available,
    sort_order: index,
  };
}

export function fromRow(r: CatalogRow): Product {
  return {
    id: r.id,
    name: r.name,
    category: r.category as Product['category'],
    price: Number(r.price_cop),
    promoPrice: r.promo_price_cop != null ? Number(r.promo_price_cop) : null,
    tag: r.tag ?? undefined,
    image: r.image,
    colors: (r.colors ?? []) as Product['colors'],
    size: r.category,
    sizes: (r.sizes ?? []) as Product['sizes'],
    rating: Number(r.rating),
    reviews: Number(r.reviews),
    available: r.available,
  };
}

const COLUMNS = 'id, name, category, price_cop, promo_price_cop, tag, image, colors, sizes, rating, reviews, available, sort_order';

/** Public read of the catalog (works for anonymous visitors). */
export async function fetchCatalog(): Promise<CatalogRow[]> {
  const { data, error } = await supabase.from('products').select(COLUMNS).order('sort_order').order('name');
  if (error) throw error;
  return (data ?? []) as CatalogRow[];
}

/** Writes only what changed between two catalog snapshots (admin only). */
export async function saveCatalogDiff(prev: Product[], next: Product[]): Promise<void> {
  const prevRows = new Map(prev.map((p, i) => [p.id, JSON.stringify(toRow(p, i))]));
  const changed = next.map(toRow).filter(r => prevRows.get(r.id) !== JSON.stringify(r));
  const nextIds = new Set(next.map(p => p.id));
  const removed = prev.filter(p => !nextIds.has(p.id)).map(p => p.id);

  if (changed.length > 0) {
    const rows = changed.map(r => ({ ...r, updated_at: new Date().toISOString() }));
    const { error } = await supabase.from('products').upsert(rows, { onConflict: 'id' });
    if (error) throw error;
  }
  if (removed.length > 0) {
    const { error } = await supabase.from('products').delete().in('id', removed);
    if (error) throw error;
  }
}

/** Uploads a document (PDF or image) as-is to the public bucket and returns its public URL. */
export async function uploadDocument(file: File, folder = 'documentos'): Promise<string> {
  if (isDemoMode) {
    // Test mode: keep the file inside the browser
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });
  }
  const ext = (file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? '').toLowerCase() || (file.type === 'application/pdf' ? '.pdf' : '');
  const path = `${folder}/certificado-${Date.now()}${ext}`;
  const { error } = await supabase.storage.from('product-images').upload(path, file, {
    contentType: file.type || 'application/octet-stream',
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw error;
  return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
}

/** Uploads a product photo to the public `product-images` bucket and returns its public URL. */
export async function uploadProductImage(dataUrl: string, folder = 'catalogo'): Promise<string> {
  if (isDemoMode) return dataUrl; // test mode: the image stays in this browser
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('product-images').upload(path, blob, {
    contentType: blob.type || 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw error;
  return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
}
