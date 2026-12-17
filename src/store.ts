import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchCatalog, fromRow, saveCatalogDiff } from './lib/catalogApi';
import type { CatalogRow } from './lib/catalogApi';
import { friendlyError } from './lib/adminApi';
import type { Product } from './data';
import { ALL_SIZES, CATEGORIES, SHIRT_COLORS } from './data';

const STORAGE_KEY = 'romstil_catalog_v1';

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'rs-retrato-floral',
    name: 'Retrato en Flores',
    category: 'Personalizables',
    price: 59900,
    tag: 'Personalizado',
    image: 'catalogo/retrato-floral.jpg',
    colors: ['Negro'],
    size: 'Personalizables',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-yo-amo-cerro-grande',
    name: 'Yo Amo Cerro Grande',
    category: 'Plato 400 Años',
    price: 59900,
    image: 'catalogo/yo-amo-cerro-grande.jpg',
    colors: ['Blanco'],
    size: 'Plato 400 Años',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-cerro-grande-muelle',
    name: 'Cerro Grande Muelle',
    category: 'Plato 400 Años',
    price: 59900,
    image: 'catalogo/cerro-grande-muelle.jpg',
    colors: ['Blanco'],
    size: 'Plato 400 Años',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-plato-magdalena-sunset',
    name: 'Plato Magdalena Sunset',
    category: 'Plato 400 Años',
    price: 59900,
    image: 'catalogo/plato-magdalena-sunset.jpg',
    colors: ['Negro'],
    size: 'Plato 400 Años',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-plato-iglesia-azul',
    name: 'Plato Grabado Azul',
    category: 'Retro',
    price: 59900,
    image: 'catalogo/plato-iglesia-azul.jpg',
    colors: ['Blanco'],
    size: 'Retro',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-plato-400-verde',
    name: 'Plato 400 Verde',
    category: 'Plato 400 Años',
    price: 59900,
    image: 'catalogo/plato-400-verde.jpg',
    colors: ['Blanco'],
    size: 'Plato 400 Años',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-plato-iglesia-nocturna',
    name: 'Plato Iglesia Nocturna',
    category: 'Plato 400 Años',
    price: 59900,
    image: 'catalogo/plato-iglesia-nocturna.jpg',
    colors: ['Negro'],
    size: 'Plato 400 Años',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-plato-1626-tierra-de-leyenda',
    name: 'Plato 1626 Tierra de Leyenda',
    category: 'Urbano',
    price: 59900,
    image: 'catalogo/plato-1626-tierra-de-leyenda.jpg',
    colors: ['Beige Arena'],
    size: 'Urbano',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-festival-wilson-choperena',
    name: 'Festival Wilson Choperena',
    category: 'Plato 400 Años',
    price: 59900,
    image: 'catalogo/festival-wilson-choperena.jpg',
    colors: ['Negro'],
    size: 'Plato 400 Años',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-tierra-de-mujeres-bellas',
    name: 'Tierra de Mujeres Bellas',
    category: 'Plato 400 Años',
    price: 59900,
    image: 'catalogo/tierra-de-mujeres-bellas.jpg',
    colors: ['Blanco'],
    size: 'Plato 400 Años',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-plato-400-leyenda',
    name: 'Plato 400 Leyenda',
    category: 'Plato 400 Años',
    price: 59900,
    image: 'catalogo/plato-400-leyenda.jpg',
    colors: ['Blanco'],
    size: 'Plato 400 Años',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'rs-plato-paisaje-verde',
    name: 'Plato Paisaje Verde',
    category: 'Minimalista',
    price: 59900,
    image: 'catalogo/plato-paisaje-verde.jpg',
    colors: ['Blanco'],
    size: 'Minimalista',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
  {
    id: 'seed-pers-1',
    name: 'Tu Idea Aquí',
    category: 'Personalizables',
    price: 84900,
    tag: 'Hecha por ti',
    image: 'https://images.pexels.com/photos/32587147/pexels-photo-32587147.png?auto=compress&cs=tinysrgb&h=900&w=700',
    colors: ['Blanco', 'Beige Arena', 'Negro', 'Naranja', 'Café Tostado', 'Verde Oliva'],
    size: 'Personalizable',
    sizes: ['S', 'M', 'L', 'XL'],
    rating: 0,
    reviews: 0,
    available: true,
  },
];

function isValidProduct(p: unknown): p is Product {
  if (!p || typeof p !== 'object') return false;
  const obj = p as Record<string, unknown>;
  return typeof obj.id === 'string' && typeof obj.name === 'string' && typeof obj.price === 'number';
}

/** Fills missing/invalid fields of products saved by older versions so the UI never crashes. */
function normalize(p: Product): Product {
  const colors = (Array.isArray(p.colors) ? p.colors : []).filter(c => c in SHIRT_COLORS);
  const sizes = ALL_SIZES.filter(s => Array.isArray(p.sizes) && p.sizes.includes(s));
  return {
    ...p,
    category: (CATEGORIES as readonly string[]).includes(p.category) && (p.category as string) !== 'Todos' ? p.category : 'Urbano',
    image: typeof p.image === 'string' && p.image ? p.image : INITIAL_PRODUCTS[0].image,
    colors: colors.length ? colors : ['Blanco', 'Negro'],
    sizes: sizes.length ? sizes : [...ALL_SIZES],
    rating: typeof p.rating === 'number' ? p.rating : 0,
    reviews: typeof p.reviews === 'number' ? p.reviews : 0,
    available: p.available !== false,
    promoPrice: typeof p.promoPrice === 'number' && p.promoPrice > 0 ? p.promoPrice : null,
  };
}

export function loadProducts(): Product[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PRODUCTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return INITIAL_PRODUCTS;
    const valid = parsed.filter(isValidProduct).map(normalize);
    return valid.length > 0 ? valid : INITIAL_PRODUCTS;
  } catch {
    return INITIAL_PRODUCTS;
  }
}

export type CatalogSource = 'loading' | 'remote' | 'empty' | 'offline';
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

function hasCache(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) != null;
  } catch {
    return false;
  }
}

function writeCache(products: Product[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
  } catch {
    // Storage full: the catalog lives in Supabase anyway
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

/**
 * Catalog shared by every visitor, stored in Supabase (`products` table).
 * - Visitors read it (anonymous access); localStorage is only an offline cache.
 * - Admin edits are saved automatically (debounced) as a diff against the last saved state.
 */
export function useProducts() {
  const [products, setProductsState] = useState<Product[]>(() => loadProducts());
  const [source, setSource] = useState<CatalogSource>('loading');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [cached] = useState(hasCache);

  const synced = useRef<Product[] | null>(null); // last state known to be in the DB
  const latest = useRef(products);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(false);

  const applyRemote = useCallback((rows: CatalogRow[]) => {
    if (rows.length === 0) {
      synced.current = [];
      setSource('empty');
      return;
    }
    const list = rows.map(fromRow).map(normalize);
    synced.current = list;
    latest.current = list;
    setProductsState(list);
    writeCache(list);
    setSource('remote');
  }, []);

  const refresh = useCallback(async () => {
    if (timer.current || saving.current) return; // never overwrite unsaved admin edits
    try {
      applyRemote(await withTimeout(fetchCatalog(), 8000));
    } catch {
      setSource(prev => (prev === 'loading' ? 'offline' : prev));
    }
  }, [applyRemote]);

  // Initial load + refresh when the visitor comes back to the tab
  useEffect(() => {
    refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const flush = useCallback(async () => {
    timer.current = null;
    if (saving.current) {
      timer.current = setTimeout(flush, 400);
      return;
    }
    saving.current = true;
    setSaveState('saving');
    const target = latest.current;
    try {
      await saveCatalogDiff(synced.current ?? [], target);
      synced.current = target;
      setSource('remote');
      setSaveState('saved');
      setSaveError(null);
    } catch (e) {
      setSaveState('error');
      setSaveError(friendlyError(e, 'No se pudo guardar el catálogo.'));
    } finally {
      saving.current = false;
    }
  }, []);

  /** Admin-only: change the catalog and save it to Supabase shortly after. */
  const setProducts = useCallback(
    (next: Product[]) => {
      latest.current = next;
      setProductsState(next);
      writeCache(next);
      setSaveState('saving');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 700);
    },
    [flush]
  );

  /** Admin-only: first-time upload of the current catalog when the DB table is empty. */
  const publishAll = useCallback(() => {
    synced.current = [];
    setProducts(latest.current);
  }, [setProducts]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (timer.current || saving.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, []);

  return {
    products,
    setProducts,
    publishAll,
    retrySave: flush,
    source,
    saveState,
    saveError,
    /** True only on a first visit while the catalog is still arriving. */
    initialLoading: source === 'loading' && !cached,
  };
}
