import { useMemo, useState } from 'react';
import { ShoppingBag, Check, Star } from 'lucide-react';
import type { Currency, Fabric, Product, ShirtColorName, Size } from '../data';
import { CATEGORIES, SHIRT_COLORS, fabricPrice, formatPrice } from '../data';
import { useSettings } from '../settings';
import FabricPicker from './FabricPicker';

interface CatalogProps {
  products: Product[];
  currency: Currency;
  onAdd: (product: Product, color: ShirtColorName, size: Size, fabric: Fabric) => void;
  /** Promedio real de reseñas aprobadas por producto. */
  ratings?: Record<string, { avg: number; count: number }>;
}

function discountPct(p: Product): number | null {
  if (p.available && p.promoPrice != null && p.promoPrice < p.price) {
    return Math.round((1 - p.promoPrice / p.price) * 100);
  }
  return null;
}

function ProductCard({ product, currency, onAdd, rating }: { product: Product; currency: Currency; onAdd: CatalogProps['onAdd']; rating?: { avg: number; count: number } }) {
  const [color, setColor] = useState<ShirtColorName>(product.colors[0]);
  const [size, setSize] = useState<Size>(product.sizes[0]);
  const [fabric, setFabric] = useState<Fabric>('Polialgodón');
  const [added, setAdded] = useState(false);
  const { heavyExtra } = useSettings();
  const pct = discountPct(product);
  const finalPrice = fabricPrice(pct != null ? product.promoPrice! : product.price, fabric, heavyExtra);
  const listPrice = fabricPrice(product.price, fabric, heavyExtra);

  const handleAdd = () => {
    onAdd(product, color, size, fabric);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <article
      id={`producto-${product.id}`}
      className={`group relative flex flex-col scroll-mt-32 bg-white rounded-2xl border border-border overflow-hidden shadow-card transition-all duration-300 hover:shadow-soft hover:-translate-y-1 ${
        !product.available ? 'opacity-80' : ''
      }`}
    >
      <div className="relative bg-sand">
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className={`w-full aspect-[4/5] object-cover transition-transform duration-500 group-hover:scale-105 ${
            !product.available ? 'grayscale' : ''
          }`}
        />
        {pct != null && (
          <span className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-brand text-white text-[11px] sm:text-xs font-bold rounded-full px-2 sm:px-2.5 py-0.5 sm:py-1 shadow-soft">
            -{pct}%
          </span>
        )}
        {product.tag && pct == null && (
          <span className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-espresso/85 text-bone text-[11px] sm:text-xs font-semibold rounded-full px-2 sm:px-2.5 py-0.5 sm:py-1">
            {product.tag}
          </span>
        )}
        {!product.available && (
          <div className="absolute inset-0 bg-espresso/50 backdrop-blur-[2px] grid place-items-center">
            <span className="bg-white text-espresso text-xs sm:text-sm font-bold rounded-full px-3 sm:px-4 py-1.5 sm:py-2 shadow-soft text-center">
              Agotada
            </span>
          </div>
        )}
      </div>

      <div className="p-3 sm:p-5 flex-1 flex flex-col">
        <div className="min-w-0">
          <h3 className="font-semibold leading-tight text-sm sm:text-base">{product.name}</h3>
          <p className="text-[10px] sm:text-xs uppercase tracking-wider text-mocha mt-0.5 truncate">{product.category}</p>
          {rating && rating.count > 0 && (
            <a href="#resenas" className="mt-1 inline-flex items-center gap-1 text-[11px] sm:text-xs text-mocha hover:text-brand">
              <Star className="w-3.5 h-3.5 text-brand fill-brand" aria-hidden />
              <span className="font-semibold text-espresso">{rating.avg.toFixed(1)}</span>
              <span>({rating.count} {rating.count === 1 ? 'reseña' : 'reseñas'})</span>
            </a>
          )}
        </div>

        <div className="mt-2 sm:mt-3 flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-lg sm:text-xl font-bold">{formatPrice(finalPrice, currency)}</span>
          {pct != null && (
            <span className="text-xs sm:text-sm text-mocha line-through">{formatPrice(listPrice, currency)}</span>
          )}
        </div>

        <div className="mt-3">
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-mocha mb-1 sm:mb-1.5">Tela</p>
          <FabricPicker value={fabric} onChange={setFabric} size="sm" />
        </div>

        <div className="mt-3">
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-mocha mb-1 sm:mb-1.5">Color</p>
          <div className="flex flex-wrap gap-1.5">
            {product.colors.map(c => (
              <button
                key={c}
                onClick={() => setColor(c)}
                title={c}
                aria-label={c}
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 transition-all ${
                  color === c ? 'border-brand scale-110 shadow-card' : 'border-border hover:scale-105'
                }`}
                style={{ backgroundColor: SHIRT_COLORS[c].hex }}
              />
            ))}
          </div>
        </div>

        <div className="mt-3 mb-3 sm:mb-4">
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-mocha mb-1 sm:mb-1.5">Talla</p>
          <div className="flex flex-wrap gap-1">
            {product.sizes.map(s => (
              <button
                key={s}
                onClick={() => setSize(s)}
                className={`min-w-8 sm:min-w-9 px-1.5 sm:px-2 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  size === s
                    ? 'bg-espresso text-bone border-espresso'
                    : 'bg-white text-espresso border-border hover:border-espresso'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handleAdd}
          disabled={!product.available}
          className={`mt-auto w-full flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl py-2.5 text-xs sm:text-sm font-semibold transition-all ${
            !product.available
              ? 'bg-sand text-mocha/60 cursor-not-allowed'
              : added
                ? 'bg-olive text-white'
                : 'bg-brand text-white hover:bg-brand-light shadow-card'
          }`}
        >
          {added ? (
            <>
              <Check className="w-4 h-4" /> Agregada
            </>
          ) : (
            <>
              <ShoppingBag className="w-4 h-4" /> Agregar<span className="hidden sm:inline"> al carrito</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
}

export default function Catalog({ products, currency, onAdd, ratings }: CatalogProps) {
  const [active, setActive] = useState<string>('Todos');
  const filtered = useMemo(
    () => (active === 'Todos' ? products : products.filter(p => p.category === active)),
    [products, active]
  );

  return (
    <section id="catalogo" className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand mb-1">Catálogo</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold">Diseños que hablan por ti</h2>
        </div>
        <p className="text-sm text-mocha">{filtered.length} modelo{filtered.length !== 1 ? 's' : ''}</p>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            onClick={() => setActive(cat)}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold border transition-all ${
              active === cat
                ? 'bg-espresso text-bone border-espresso shadow-card'
                : 'bg-white text-espresso border-border hover:border-brand hover:text-brand'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="text-center text-mocha py-16">No hay camisetas en esta categoría todavía.</p>
      ) : (
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
          {filtered.map(p => (
            <ProductCard key={p.id} product={p} currency={currency} onAdd={onAdd} rating={ratings?.[p.id]} />
          ))}
        </div>
      )}
    </section>
  );
}
