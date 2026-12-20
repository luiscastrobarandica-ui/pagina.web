import { useEffect, useMemo, useState } from 'react';
import { MapPin, Clock, Instagram, Facebook } from 'lucide-react';
import Header from './components/Header';
import PromoBar from './components/PromoBar';
import Hero from './components/Hero';
import Catalog from './components/Catalog';
import Customizer from './components/Customizer';
import Wholesale from './components/Wholesale';
import DtfMeters from './components/DtfMeters';
import OrderLookup from './components/OrderLookup';
import Reviews from './components/Reviews';
import { fetchPublicReviews, ratingsByProduct, type Review } from './lib/reviewsApi';
import { logVisit } from './lib/visits';
import Cart from './components/Cart';
import Admin from './components/Admin';
import { useProducts } from './store';
import { loadSettings, useSettings, socialUrl } from './settings';
import { useCart } from './useCart';
import type { Currency, Fabric, ShirtColorName, Size } from './data';
import { fabricPrice, formatPrice } from './data';
import logo from './assets/logo.webp?inline';

function TikTokIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.77.12V9.77a5.7 5.7 0 0 0-.77-.05 5.68 5.68 0 1 0 5.68 5.68V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3a4.29 4.29 0 0 1-3.24-1.48Z" />
    </svg>
  );
}

export default function App() {
  const catalog = useProducts();
  const settings = useSettings(); // re-render prices/links when the owner changes the settings
  const socials = [
    { label: 'Instagram', url: socialUrl('instagram', settings.instagram), icon: <Instagram className="w-4 h-4" />, style: 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]' },
    { label: 'Facebook', url: socialUrl('facebook', settings.facebook), icon: <Facebook className="w-4 h-4" />, style: 'bg-[#1877F2]' },
    { label: 'TikTok', url: socialUrl('tiktok', settings.tiktok), icon: <TikTokIcon />, style: 'bg-black ring-1 ring-white/20' },
  ].filter(s => s.url);

  useEffect(() => {
    logVisit();
  }, []);

  useEffect(() => {
    loadSettings();
  }, []);

  // Reseñas aprobadas (se recargan al cerrar el panel, por si el admin aprobó alguna)
  const [reviews, setReviews] = useState<Review[]>([]);
  const ratings = useMemo(() => ratingsByProduct(reviews), [reviews]);

  const waPretty = settings.whatsapp.replace(/^57(\d{3})(\d{3})(\d{4})$/, '+57 $1 $2 $3');
  const { products } = catalog;
  const { items, add, setQty, remove, clear, subtotal } = useCart();
  const [currency, setCurrency] = useState<Currency>('COP');
  const [cartOpen, setCartOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  // Esc closes the cart / admin panel; lock page scroll while one is open
  useEffect(() => {
    const anyOpen = cartOpen || adminOpen;
    document.body.style.overflow = anyOpen ? 'hidden' : '';
    if (!anyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCartOpen(false);
        setAdminOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [cartOpen, adminOpen]);

  useEffect(() => {
    if (adminOpen) return;
    fetchPublicReviews().then(setReviews).catch(() => {});
  }, [adminOpen]);

  // The owner picks the hero product in Admin → Catálogo (★ Destacar); fallback: first available
  const featured = useMemo(
    () => products.find(p => p.id === settings.featuredId && p.available) ?? products.find(p => p.available) ?? products[0],
    [products, settings.featuredId]
  );

  const addProduct = (product: (typeof products)[number], color: ShirtColorName, size: Size, fabric: Fabric) => {
    const base = product.promoPrice != null && product.promoPrice < product.price ? product.promoPrice : product.price;
    const finalPrice = fabricPrice(base, fabric, settings.heavyExtra);
    add({
      key: `${product.id}-${color}-${size}-${fabric}`,
      name: product.name,
      detail: `${fabric} · ${color} · Talla ${size}`,
      productId: product.id,
      color,
      size,
      fabric,
      price: finalPrice,
      qty: 1,
      image: product.image,
    });
  };

  const cartCount = items.reduce((n, i) => n + i.qty, 0);

  if (catalog.initialLoading) {
    return (
      <div className="min-h-screen grid place-items-center text-mocha">
        <div className="flex flex-col items-center gap-3">
          <span className="w-10 h-10 rounded-full border-4 border-peach border-t-brand animate-spin" />
          <p className="text-sm">Cargando catálogo…</p>
        </div>
      </div>
    );
  }

  if (!featured) {
    return (
      <div className="min-h-screen grid place-items-center text-mocha p-6 text-center">
        <div className="space-y-4">
          <p>No hay productos en el catálogo. Usa el panel Admin para restaurarlo.</p>
          <button
            onClick={() => setAdminOpen(true)}
            className="bg-espresso text-bone rounded-full px-5 py-2.5 text-sm font-bold hover:bg-brand transition-colors"
          >
            Abrir panel Admin
          </button>
        </div>
        <Admin open={adminOpen} onClose={() => setAdminOpen(false)} catalog={catalog} />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <PromoBar />
      <Header
        currency={currency}
        onCurrencyChange={setCurrency}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
      />
      <main>
        <Hero featured={featured} currency={currency} onAdd={addProduct} />
        <Catalog products={products} currency={currency} onAdd={addProduct} ratings={ratings} />
        <Customizer
          currency={currency}
          onAdd={item => add({ ...item, key: `dtf-${Date.now()}` })}
        />
        <DtfMeters currency={currency} onAdd={item => add(item)} />
        <Wholesale currency={currency} />
        <Reviews reviews={reviews} products={products} />
        <OrderLookup />
      </main>

      {socials.length > 0 && (
        <section aria-labelledby="redes-title" className="bg-espresso text-bone">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12 flex flex-col sm:flex-row items-center justify-between gap-6 text-center sm:text-left">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">Redes sociales</p>
              <h2 id="redes-title" className="font-display text-2xl sm:text-3xl font-bold mt-1">Síguenos y entérate primero</h2>
              <p className="text-sm text-bone/70 mt-1">Nuevos diseños, promociones y clientes luciendo su RomStil.</p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              {socials.map(s => (
                <a
                  key={s.label}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${s.label} de RomStil`}
                  className={`inline-flex items-center gap-2.5 min-h-[52px] rounded-full px-6 text-base font-bold text-white shadow-lg transition-transform hover:scale-105 ${s.style}`}
                >
                  <span className="[&>svg]:w-6 [&>svg]:h-6">{s.icon}</span> {s.label}
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="border-t border-border bg-sand/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid sm:grid-cols-3 gap-8 text-sm">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <img src={logo} alt="RomStil · Moda con identidad" width={56} height={56} className="w-14 h-14 rounded-full" />
              <div>
                <p className="font-display font-bold text-lg leading-tight">RomStil</p>
                <p className="text-xs font-semibold text-brand">Moda con identidad</p>
              </div>
            </div>
            <p className="text-mocha">Estudio de estampado DTF. Camisetas en algodón pesado y polialgodón, hechas para durar.</p>
          </div>
          <div>
            <p className="font-semibold mb-2">Contacto</p>
            <a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noopener noreferrer" className="block text-mocha hover:text-brand">
              WhatsApp: {waPretty}
            </a>
            {settings.email && <p className="text-mocha">{settings.email}</p>}
            {socials.length > 0 && (
              <>
                <p className="font-semibold mt-4 mb-2">Síguenos</p>
                <div className="flex flex-wrap gap-2">
                  {socials.map(s => (
                    <a
                      key={s.label}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${s.label} de RomStil (pie de página)`}
                      className={`inline-flex items-center gap-1.5 min-h-[40px] rounded-full px-3.5 text-xs font-bold text-white ${s.style}`}
                    >
                      {s.icon} {s.label}
                    </a>
                  ))}
                </div>
              </>
            )}
          </div>
          <div>
            <p className="font-semibold mb-2">Horario de atención</p>
            <p className="text-espresso font-medium flex items-start gap-1.5">
              <Clock className="w-4 h-4 mt-0.5 shrink-0 text-brand" /> {settings.hours}
            </p>
            <p className="text-mocha">{settings.shipping}</p>
            {settings.address && <p className="text-mocha mt-2">{settings.address}</p>}
            {settings.mapsUrl && (
              <a
                href={settings.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-2 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-bold text-espresso hover:border-brand hover:text-brand"
              >
                <MapPin className="w-3.5 h-3.5" /> Cómo llegar
              </a>
            )}
            <a href="#pedido" className="block mt-2 text-mocha hover:text-brand">Consultar mi pedido</a>
            <a href="#resenas" className="block mt-2 text-mocha hover:text-brand">Reseñas de clientes</a>
          </div>
        </div>
        <div className="border-t border-border py-4 text-center text-xs text-mocha">
          © {new Date().getFullYear()} Romstil · Estampado DTF de alta durabilidad
        </div>
      </footer>

      <Cart
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={items}
        currency={currency}
        subtotal={subtotal}
        setQty={setQty}
        remove={remove}
        clear={clear}
      />
      <Admin open={adminOpen} onClose={() => setAdminOpen(false)} catalog={catalog} />

      {cartCount > 0 && !cartOpen && (
        <button
          onClick={() => setCartOpen(true)}
          className="fixed bottom-5 right-5 z-40 bg-brand text-white rounded-full shadow-soft px-5 py-3 text-sm font-bold flex items-center gap-2 hover:bg-brand-light transition-colors animate-pop-in"
        >
          {formatPrice(subtotal, currency)} · Ver carrito ({cartCount})
        </button>
      )}
    </div>
  );
}
