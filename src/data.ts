import { getSettings } from './settings';

export type ShirtColorName = 'Blanco' | 'Blanco Hueso' | 'Beige Arena' | 'Naranja' | 'Negro' | 'Café Tostado' | 'Verde Oliva';
export type Size = 'S' | 'M' | 'L' | 'XL';
export type CategoryName = 'Plato 400 Años' | 'Urbano' | 'Minimalista' | 'Anime / Geek' | 'Retro' | 'Personalizables';
export type Currency = 'COP' | 'USD';

export interface ShirtColor {
  name: ShirtColorName;
  hex: string;
  dark?: boolean;
}

export interface Product {
  id: string;
  name: string;
  category: CategoryName;
  price: number; // COP
  tag?: string;
  image: string;
  colors: ShirtColorName[];
  size: string; // small size hint for tag
  sizes: Size[];
  rating: number;
  reviews: number;
  available: boolean;
  promoPrice?: number | null;
}

/** Tipos de tela. Los precios del catálogo son los de Polialgodón; el Algodón pesado cuesta más. */
export const FABRICS = ['Polialgodón', 'Algodón pesado'] as const;
export type Fabric = (typeof FABRICS)[number];
export const FABRIC_INFO: Record<Fabric, string> = {
  'Algodón pesado': '100% algodón grueso: premium, firme y duradero.',
  'Polialgodón': 'Mezcla de algodón y poliéster: liviana, fresca y más económica.',
};
/** Precio de una camiseta según la tela (el valor extra del algodón pesado se fija en Admin → Ajustes). */
export function fabricPrice(price: number, fabric: Fabric, heavyExtra: number): number {
  return fabric === 'Algodón pesado' ? price + heavyExtra : price;
}

export interface CartItem {
  key: string;
  name: string;
  detail: string;
  price: number; // COP
  qty: number;
  image?: string;
  productId?: string; // catalog shirt (absent for custom DTF designs)
  color?: string;
  size?: Size;
  fabric?: Fabric;
  /** Metros de DTF (pedido de DTF por metro; el cliente manda el archivo por WhatsApp). */
  dtfMeters?: number;
  mockup?: SideMockup & {
    base: ShirtColorName;
    view?: 'Frente' | 'Espalda';
    /** Second side of the same shirt (custom designs on front AND back). */
    back?: SideMockup;
  };
}

/** One printed side of a custom shirt. */
export interface SideMockup {
  image?: string;
  text: string;
  font: string;
  ink: string;
  placement?: PlacementId;
  scale?: number;
  dx?: number; // horizontal offset inside the zone (fraction of zone width)
  dy?: number; // vertical offset inside the zone (fraction of zone height)
}

export const SHIRT_COLORS: Record<ShirtColorName, ShirtColor> = {
  'Blanco': { name: 'Blanco', hex: '#F8F8F5', dark: false },
  'Blanco Hueso': { name: 'Blanco Hueso', hex: '#EDE4D3', dark: false },
  'Beige Arena': { name: 'Beige Arena', hex: '#E8DCC6', dark: false },
  'Naranja': { name: 'Naranja', hex: '#E85D04', dark: true },
  'Negro': { name: 'Negro', hex: '#231F1A', dark: true },
  'Café Tostado': { name: 'Café Tostado', hex: '#7A5637', dark: true },
  'Verde Oliva': { name: 'Verde Oliva', hex: '#6B705C', dark: true },
};

export const ALL_SIZES: Size[] = ['S', 'M', 'L', 'XL'];

export const CATEGORIES = ['Todos', 'Plato 400 Años', 'Urbano', 'Minimalista', 'Anime / Geek', 'Retro', 'Personalizables'] as const;

// Print zones as fractions of the shirt SVG viewBox (400 x 440).
// The design is rendered inside the SVG itself, centered on each zone.
export type PlacementId = 'pecho-central' | 'bolsillo' | 'espalda-alta' | 'espalda-completa';

export interface PrintZone {
  id: PlacementId;
  label: string;
  view: 'Frente' | 'Espalda';
  factor: number;
  x: number; // fraction of viewBox width
  y: number; // fraction of viewBox height
  w: number; // fraction of viewBox width
  h: number; // fraction of viewBox height
  cmW: number; // printable width at 100% scale (approx., talla M)
  cmH: number; // printable height at 100% scale
}

export const PRINT_ZONES: Record<PlacementId, PrintZone> = {
  'pecho-central': { id: 'pecho-central', label: 'Pecho Central', view: 'Frente', factor: 1, x: 0.32, y: 0.26, w: 0.36, h: 0.40, cmW: 28, cmH: 31 },
  'bolsillo': { id: 'bolsillo', label: 'Logo Bolsillero', view: 'Frente', factor: 0.6, x: 0.56, y: 0.27, w: 0.14, h: 0.14, cmW: 10, cmH: 10 },
  'espalda-alta': { id: 'espalda-alta', label: 'Espalda Alta', view: 'Espalda', factor: 0.7, x: 0.34, y: 0.165, w: 0.32, h: 0.11, cmW: 26, cmH: 9 },
  'espalda-completa': { id: 'espalda-completa', label: 'Espalda Completa', view: 'Espalda', factor: 1.35, x: 0.29, y: 0.22, w: 0.42, h: 0.52, cmW: 32, cmH: 40 },
};

export const PLACEMENT_ORDER: PlacementId[] = ['pecho-central', 'bolsillo', 'espalda-alta', 'espalda-completa'];

export const DTF_FONTS = [
  { id: 'display', label: 'Fraunces', css: '"Fraunces", serif' },
  { id: 'body', label: 'Outfit', css: '"Outfit", sans-serif' },
  { id: 'bebas', label: 'Bebas (urbana)', css: '"Bebas Neue", "Outfit", sans-serif' },
  { id: 'marker', label: 'Marker (grafiti)', css: '"Permanent Marker", "Outfit", cursive' },
  { id: 'mono', label: 'Mono', css: '"Courier New", monospace' },
];

export const INK_COLORS = ['#2C241E', '#E85D04', '#F48C06', '#F5F2EA', '#6B705C', '#7A5637'];

// Store contact/payment details now live in Admin → Ajustes (see src/settings.ts).

export function formatPrice(cop: number, currency: Currency): string {
  if (currency === 'USD') {
    const usd = cop / getSettings().usdRate;
    return `US$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${Math.round(cop).toLocaleString('es-CO')}`;
}

export function whatsappLink(message: string): string {
  return `https://wa.me/${getSettings().whatsapp}?text=${encodeURIComponent(message)}`;
}
