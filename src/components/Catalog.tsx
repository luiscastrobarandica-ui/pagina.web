import { useMemo, useState } from 'react';
import { Star, ShoppingBag, Check } from 'lucide-react';
import type { Currency, Product, ShirtColorName, Size } from '../data';
import { CATEGORIES, SHIRT_COLORS, formatPrice } from '../data';

interface CatalogProps {
  products: Product[];
  currency: Currency;
  onAdd: (product: Product, color: ShirtColorName, size: Size) => void;
}

function discountPct(p: Product): number | null {
  if (p.available && p.promoPrice != null && p.promoPrice < p.price) {
    return Math.round((1 - p.promoPrice / p.price) * 100);
  }
  return null;
}

function ProductCard({ product, currency, onAdd }: { product: Product; currency: Currency; onAdd: CatalogProps['onAdd'] }) {
  const [color, setColor] = useState<ShirtColorName>(product.colors[0]);
  const [size, setSize] = useState<Size>(product.sizes[0]);
  const [added, setAdded] = useState(false);
  const pct = discountPct(product);
  const finalPrice = pct != null ? product.promoPrice! : product.price;

  const handleAdd = () => {
    onAdd(product, color, size);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <article
      id={`producto-${product.id}`}
      className={`group relative scroll-mt-32 bg-white rounded-2xl border border-border overflow-hidden shadow-card transition-all duration-300 hover:shadow-soft hover:-translate-y-1 ${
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
          <span className="absolute top-3 left-3 bg-brand text-white text-xs font-bold rounded-full px-2.5 py-1 shadow-soft">
            -{pct}%
          </span>
        )}
        {product.tag && pct == null && (
          <span className="absolute top-3 left-3 bg-espresso/85 text-bone text-xs font-semibold rounded-full px-2.5 py-1">
            {product.tag}
          </span>
        )}
        {!product.available && (
          <div className="absolute inset-0 bg-espresso/50 backdrop-blur-[2px] grid place-items-center">
            <span className="bg-white text-espresso text-sm font-bold rounded-full px-4 py-2 shadow-soft">
              No disponible / Agotada
            </span>
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold leading-tight">{product.name}</h3>
            <p className="text-xs uppercase tracking-wider text-mocha mt-0.5">{product.category}</p>
          </div>
          <div className="flex items-center gap-1 text-xs text-mocha shrink-0">
            <Star className="w-3.5 h-3.5 fill-brand text-brand" />
            {product.rating}
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-xl font-bold">{formatPrice(finalPrice, currency)}</span>
          {pct != null && (
            <span className="text-sm text-mocha line-through">{formatPrice(product.price, currency)}</span>
          )}
        </div>

        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-mocha mb-1.5">Color</p>
          <div className="flex flex-wrap gap-1.5">
            {product.colors.map(c => (
              <button
                key={c}
                onClick={() => setColor(c)}
                title={c}
                aria-label={c}
                className={`w-7 h-7 rounded-full border-2 transition-all ${
                  color === c ? 'border-brand scale-110 shadow-card' : 'border-border hover:scale-105'
                }`}
                style={{ backgroundColor: SHIRT_COLORS[c].hex }}
              />
            ))}
          </div>
        </div>

        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-mocha mb-1.5">Talla</p>
          <div className="flex gap-1.5">
            {product.sizes.map(s => (
              <button
                key={s}
                onClick={() => setSize(s)}
                className={`min-w-9 px-2 py-1 rounded-lg text-xs font-semibold border transition-colors ${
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
          className={`mt-4 w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all ${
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
              <ShoppingBag className="w-4 h-4" /> Agregar al carrito
            </>
          )}
        </button>
      </div>
    </article>
  );
}

export default function Catalog({ products, currency, onAdd }: CatalogProps) {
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
          <h2 className="font-display text-3xl sm:text-4xl font-bold">Diseñas que hablan por ti</h2>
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
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map(p => (
            <ProductCard key={p.id} product={p} currency={currency} onAdd={onAdd} />
          ))}
        </div>
      )}
    </section>
  );
}
