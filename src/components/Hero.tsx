import { useEffect, useState } from 'react';
import { ArrowRight, Sparkles, Layers, Ruler, Infinity as InfinityIcon, Star, Tag, ShoppingBag, Check } from 'lucide-react';
import type { Currency, Fabric, Product, ShirtColorName, Size } from '../data';
import { SHIRT_COLORS, fabricPrice, formatPrice } from '../data';
import FabricPicker from './FabricPicker';
import { promoEndsAt, promoLive, useSettings } from '../settings';
import { countdown, promoHref, useNow } from './PromoBar';

interface HeroProps {
  featured: Product;
  currency: Currency;
  onAdd: (product: Product, color: ShirtColorName, size: Size, fabric: Fabric) => void;
}

export default function Hero({ featured, currency, onAdd }: HeroProps) {
  const settings = useSettings();
  const now = useNow();
  const live = promoLive(settings, now);
  const end = promoEndsAt(settings);
  const left = live && end ? countdown(end, now) : null;

  const [color, setColor] = useState<ShirtColorName>(featured.colors[0]);
  const [size, setSize] = useState<Size>(featured.sizes.includes('M') ? 'M' : featured.sizes[0]);
  const [fabric, setFabric] = useState<Fabric>('Algodón pesado');
  const [added, setAdded] = useState(false);

  // When the owner changes the featured shirt, reset the quick picks
  useEffect(() => {
    setColor(featured.colors[0]);
    setSize(featured.sizes.includes('M') ? 'M' : featured.sizes[0]);
  }, [featured.id, featured.colors, featured.sizes]);

  const hasPromo = featured.promoPrice != null && featured.promoPrice < featured.price;
  const finalPrice = fabricPrice(hasPromo ? featured.promoPrice! : featured.price, fabric, settings.polyDiscount);
  const listPrice = fabricPrice(featured.price, fabric, settings.polyDiscount);
  const pct = hasPromo ? Math.round((1 - featured.promoPrice! / featured.price) * 100) : 0;

  const features = [
    { icon: Sparkles, label: 'Impresión DTF de alta durabilidad' },
    { icon: Layers, label: 'Algodón pesado o polialgodón' },
    { icon: Ruler, label: 'Tallas S, M, L y XL' },
    { icon: InfinityIcon, label: 'Sin mínimos: desde 1 unidad' },
  ];

  const add = () => {
    onAdd(featured, color, size, fabric);
    setAdded(true);
    setTimeout(() => setAdded(false), 1300);
  };

  return (
    <section id="top" className="relative overflow-hidden">
      <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-linen blur-3xl pointer-events-none" />
      <div className="absolute top-40 -left-32 w-80 h-80 rounded-full bg-peach/50 blur-3xl pointer-events-none" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-20 grid lg:grid-cols-2 gap-8 lg:gap-12 items-center">
        <div className="animate-fade-up order-last lg:order-none">
          {live ? (
            <a
              href={promoHref(settings)}
              className="inline-flex flex-wrap items-center gap-2 text-xs font-bold text-white bg-brand rounded-full pl-3 pr-2 py-1.5 mb-5 shadow-soft hover:bg-brand-light transition-colors"
            >
              <Tag className="w-3.5 h-3.5" />
              {settings.promoTitle}
              {left && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px]">{left}</span>}
            </a>
          ) : (
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-brand bg-linen border border-peach rounded-full px-3 py-1 mb-5">
              <Sparkles className="w-3.5 h-3.5" />
              Estudio DTF · Estilo urbano
            </span>
          )}
          <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold leading-[1.1] tracking-tight">
            Camisetas que <span className="text-brand">cuentan tu historia</span>, estampadas para durar.
          </h1>
          <p className="mt-4 sm:mt-5 text-base sm:text-lg text-mocha leading-relaxed max-w-lg">
            {live && settings.promoText
              ? settings.promoText
              : 'Impresión DTF (Direct to Film) con colores vivos que resisten lavada tras lavada. Diseña la tuya desde una unidad, sin mínimos y con entrega rápida en toda Colombia.'}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={live ? promoHref(settings) : '#catalogo'}
              className="inline-flex items-center gap-2 bg-brand text-white rounded-full px-6 py-3 font-semibold hover:bg-brand-light transition-colors shadow-soft"
            >
              {live ? 'Ver la promoción' : 'Ver catálogo'}
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#personalizador"
              className="inline-flex items-center gap-2 bg-white border border-border text-espresso rounded-full px-6 py-3 font-semibold hover:border-brand hover:text-brand transition-colors"
            >
              Personalizar la mía
            </a>
          </div>
          <ul className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-mocha">
            {features.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-white border border-border grid place-items-center text-brand shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative animate-fade-up" style={{ animationDelay: '0.15s' }}>
          <div className="relative rounded-3xl overflow-hidden border border-border shadow-soft bg-sand">
            <a href={`#producto-${featured.id}`} aria-label={`Ver ${featured.name} en el catálogo`}>
              <img src={featured.image} alt={featured.name} className="w-full aspect-[4/5] object-cover" loading="eager" />
            </a>
            <div className="absolute top-4 left-4 flex gap-2">
              <span className="bg-espresso/85 text-bone text-xs font-bold uppercase tracking-wider rounded-full px-3 py-1.5">
                Destacada
              </span>
              {hasPromo && (
                <span className="bg-brand text-white text-xs font-bold rounded-full px-3 py-1.5 shadow-soft">-{pct}%</span>
              )}
            </div>
            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-espresso/95 via-espresso/70 to-transparent p-5 pt-16 space-y-3">
              <div className="flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-bone font-display text-2xl font-bold truncate">{featured.name}</p>
                  <div className="flex items-center gap-1.5 text-peach text-sm mt-1">
                    <Star className="w-4 h-4 fill-peach" />
                    {featured.rating} · {featured.reviews} reseñas
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-bone font-display text-2xl font-bold">{formatPrice(finalPrice, currency)}</p>
                  {hasPromo && <p className="text-bone/60 text-sm line-through">{formatPrice(listPrice, currency)}</p>}
                </div>
              </div>
              <FabricPicker value={fabric} onChange={setFabric} tone="dark" size="sm" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex gap-1.5">
                  {featured.colors.map(c => (
                    <button
                      key={c}
                      onClick={() => setColor(c)}
                      aria-label={c}
                      title={c}
                      aria-pressed={color === c}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${color === c ? 'border-peach scale-110' : 'border-bone/60'}`}
                      style={{ backgroundColor: SHIRT_COLORS[c].hex }}
                    />
                  ))}
                </div>
                <div className="flex gap-1">
                  {featured.sizes.map(s => (
                    <button
                      key={s}
                      onClick={() => setSize(s)}
                      aria-pressed={size === s}
                      className={`min-w-8 px-1.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                        size === s ? 'bg-bone text-espresso border-bone' : 'text-bone border-bone/40 hover:border-bone'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={add}
                disabled={!featured.available}
                className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition-colors disabled:opacity-50 ${
                  added ? 'bg-olive text-white' : 'bg-brand text-white hover:bg-brand-light'
                }`}
              >
                {added ? <><Check className="w-4 h-4" /> Agregada al carrito</> : <><ShoppingBag className="w-4 h-4" /> Agregar al carrito</>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
