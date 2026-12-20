import { useSyncExternalStore } from 'react';
import { supabase } from './lib/supabase';

export type ShirtView = 'Frente' | 'Espalda';

/** A real photo of a blank shirt, placed so its chest lines up with the print zones. */
export interface ShirtPhoto {
  url: string;
  s: number;   // zoom (1 = photo fitted to the mockup frame)
  x: number;   // horizontal shift, fraction of the frame width
  y: number;   // vertical shift, fraction of the frame height
  lum: number; // average brightness of the shirt (0..1), used to shade the print with the photo's folds
}

/** Store details the owner edits from Admin → Ajustes (saved in Supabase, read by every visitor). */
export interface StoreSettings {
  whatsapp: string;     // international format, digits only: 573001234567
  nequiPhone: string;   // shown and copied: 300 123 4567
  brebKey: string;      // @ROMSTIL
  nequiQr: string;      // image URL of the real Nequi QR ('' = decorative QR)
  brebQr: string;       // image URL of the real Bre-B QR
  usdRate: number;      // COP per 1 USD
  email: string;
  hours: string;
  shipping: string;
  bankCert: string;      // public URL of the bank account certificate for companies ('' = none)
  bankCertName: string;  // original file name shown to customers
  bankCertDate: string;  // ISO date it was uploaded
  featuredId: string;    // product shown in the hero ('' = first available)
  promoActive: boolean;  // announcement bar + hero promo
  promoTitle: string;    // "Black Friday: 30% en toda la tienda"
  promoText: string;     // short detail
  promoEnds: string;     // YYYY-MM-DD (inclusive, Colombia time); '' = no end date
  promoLink: string;     // product id, or '' → catalog, or '#personalizador' / '#mayorista'
  shirtPhotos: Record<string, Partial<Record<ShirtView, ShirtPhoto>>>; // by colour name
  address: string;      // dirección escrita del taller ('' = no se muestra)
  mapsUrl: string;      // enlace de Google Maps del taller
  instagram: string;    // usuario (@romstil) o enlace
  facebook: string;
  tiktok: string;
  heavyExtra: number;
  dtfMeterPrice: number; // COP por metro lineal de DTF (0 = precio por confirmar)
  dtfWidthCm: number;    // ancho útil del rollo DTF
  dtfMinMeters: number;  // pedido mínimo en metros   // COP que cuesta de más el Algodón pesado frente al Polialgodón (0 = mismo precio)
}

export const DEFAULT_SETTINGS: StoreSettings = {
  whatsapp: '573001234567',
  nequiPhone: '300 123 4567',
  brebKey: '@ROMSTIL',
  nequiQr: 'pagos/qr-nequi.jpg',
  brebQr: '',
  usdRate: 4000,
  email: 'hola@romstil.co',
  hours: 'Lunes a sábado · 8:00 a. m. – 6:00 p. m.',
  shipping: 'Entregas en toda Colombia',
  bankCert: '',
  bankCertName: '',
  bankCertDate: '',
  featuredId: '',
  promoActive: false,
  promoTitle: '',
  promoText: '',
  promoEnds: '',
  promoLink: '',
  shirtPhotos: {},
  heavyExtra: 0,
  dtfMeterPrice: 40000,
  dtfWidthCm: 58,
  dtfMinMeters: 1,
  address: '',
  mapsUrl: 'https://maps.app.goo.gl/8R7EELHZPvDmY5MX9',
  instagram: 'https://www.instagram.com/rom_still_/',
  facebook: 'https://www.facebook.com/share/1YdVydkfRV/',
  tiktok: '',
};

const clamp = (n: unknown, lo: number, hi: number, dflt: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt;
};

function sanitizePhotos(raw: unknown): StoreSettings['shirtPhotos'] {
  const out: StoreSettings['shirtPhotos'] = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [color, views] of Object.entries(raw as Record<string, unknown>)) {
    if (!views || typeof views !== 'object') continue;
    for (const view of ['Frente', 'Espalda'] as const) {
      const p = (views as Record<string, unknown>)[view] as Record<string, unknown> | undefined;
      if (!p || typeof p.url !== 'string' || !/^(https?:|data:image\/)/.test(p.url)) continue;
      (out[color] ??= {})[view] = {
        url: p.url,
        s: clamp(p.s, 0.4, 2.5, 1),
        x: clamp(p.x, -0.5, 0.5, 0),
        y: clamp(p.y, -0.5, 0.5, 0),
        lum: clamp(p.lum, 0.03, 1, 0.8),
      };
    }
  }
  return out;
}

const CACHE_KEY = 'romstil_settings_v1';

function sanitize(raw: unknown): StoreSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const str = (k: keyof StoreSettings) => (typeof o[k] === 'string' ? (o[k] as string) : (DEFAULT_SETTINGS[k] as string));
  const rate = Number(o.usdRate);
  return {
    whatsapp: str('whatsapp').replace(/\D/g, '') || DEFAULT_SETTINGS.whatsapp,
    nequiPhone: str('nequiPhone'),
    brebKey: str('brebKey'),
    nequiQr: str('nequiQr') || DEFAULT_SETTINGS.nequiQr,
    brebQr: str('brebQr'),
    usdRate: Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_SETTINGS.usdRate,
    email: str('email'),
    hours: str('hours'),
    shipping: str('shipping'),
    bankCert: str('bankCert'),
    bankCertName: str('bankCertName'),
    bankCertDate: str('bankCertDate'),
    featuredId: str('featuredId'),
    promoActive: o.promoActive === true,
    promoTitle: str('promoTitle'),
    promoText: str('promoText'),
    promoEnds: /^\d{4}-\d{2}-\d{2}$/.test(str('promoEnds')) ? str('promoEnds') : '',
    promoLink: str('promoLink'),
    shirtPhotos: sanitizePhotos(o.shirtPhotos),
    address: str('address').slice(0, 200),
    mapsUrl: /^https:\/\/[^\s]+$/.test(str('mapsUrl')) ? str('mapsUrl') : DEFAULT_SETTINGS.mapsUrl,
    instagram: str('instagram').trim().slice(0, 200),
    facebook: str('facebook').trim().slice(0, 200),
    tiktok: str('tiktok').trim().slice(0, 200),
    heavyExtra: Math.round(clamp(o.heavyExtra, 0, 1_000_000, 0)),
    dtfMeterPrice: Math.round(clamp(o.dtfMeterPrice, 0, 2_000_000, DEFAULT_SETTINGS.dtfMeterPrice)),
    dtfWidthCm: Math.round(clamp(o.dtfWidthCm, 20, 200, 58)),
    dtfMinMeters: Math.round(clamp(o.dtfMinMeters, 0.5, 50, 1) * 2) / 2,
  };
}

function readCache(): StoreSettings {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

let current: StoreSettings = readCache();
const listeners = new Set<() => void>();

function set(next: StoreSettings) {
  current = next;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  listeners.forEach(l => l());
}

/** Link that forces a download with a friendly file name (Supabase Storage `download` param). */
export function certDownloadUrl(s: StoreSettings): string {
  if (!s.bankCert) return '';
  const ext = (s.bankCertName.match(/\.[a-z0-9]+$/i)?.[0] ?? '.pdf').toLowerCase();
  const sep = s.bankCert.includes('?') ? '&' : '?';
  return `${s.bankCert}${sep}download=${encodeURIComponent(`Certificado-bancario-Romstil${ext}`)}`;
}

/** End of the promo as an instant: the end date at 23:59:59 Colombia time. */
export function promoEndsAt(s: StoreSettings): number | null {
  return s.promoEnds ? Date.parse(`${s.promoEnds}T23:59:59-05:00`) : null;
}

/** The promo is shown when it is active, has a title and has not expired. */
export function promoLive(s: StoreSettings, now = Date.now()): boolean {
  const end = promoEndsAt(s);
  return s.promoActive && s.promoTitle.trim().length > 0 && (end == null || now <= end);
}

export function getSettings(): StoreSettings {
  return current;
}

export function useSettings(): StoreSettings {
  return useSyncExternalStore(
    cb => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current
  );
}

/** Loads the published settings (anonymous read). Keeps the cached copy if offline. */
export async function loadSettings(): Promise<void> {
  try {
    const { data, error } = await supabase.from('settings').select('data').eq('id', 1).maybeSingle();
    if (error) throw error;
    if (data?.data) set(sanitize(data.data));
  } catch {
    /* offline or table missing: keep cache/defaults */
  }
}

/** Admin only: saves and publishes the settings. */
export async function saveSettings(next: StoreSettings): Promise<void> {
  const clean = sanitize(next);
  const { error } = await supabase
    .from('settings')
    .upsert({ id: 1, data: clean, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) throw error;
  set(clean);
}

export type SocialNetwork = 'instagram' | 'facebook' | 'tiktok';

const SOCIAL_BASE: Record<SocialNetwork, string> = {
  instagram: 'https://www.instagram.com/',
  facebook: 'https://www.facebook.com/',
  tiktok: 'https://www.tiktok.com/@',
};

/** Turns "@romstil", "romstil" or a full link into a safe https link ('' when empty or invalid). */
export function socialUrl(network: SocialNetwork, value: string): string {
  const v = value.trim();
  if (!v) return '';
  if (/^https:\/\/[^\s"'<>]+$/i.test(v)) return v;
  if (/^(www\.)?(instagram|facebook|fb|tiktok)\.com\//i.test(v)) return `https://${v}`;
  const user = v.replace(/^@/, '');
  return /^[A-Za-z0-9._-]{1,60}$/.test(user) ? SOCIAL_BASE[network] + user : '';
}
