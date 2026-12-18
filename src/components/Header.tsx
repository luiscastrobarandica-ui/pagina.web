import logo from '../assets/logo.webp?inline';
import { ShoppingBag, ShieldCheck, Coins } from 'lucide-react';
import type { Currency } from '../data';

interface HeaderProps {
  currency: Currency;
  onCurrencyChange: (c: Currency) => void;
  cartCount: number;
  onOpenCart: () => void;
  onOpenAdmin: () => void;
}

export default function Header({ currency, onCurrencyChange, cartCount, onOpenCart, onOpenAdmin }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-bone/90 backdrop-blur border-b border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <a href="#top" className="flex items-center gap-2 shrink-0">
          <img src={logo} alt="" width={44} height={44} className="w-11 h-11 rounded-full shadow-sm ring-1 ring-espresso/10" />
          <span className="font-display font-bold text-xl tracking-tight">RomStil</span>
          <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-widest text-brand bg-linen border border-peach rounded-full px-2 py-0.5">
            DTF
          </span>
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-mocha">
          <a href="#catalogo" className="hover:text-brand transition-colors">Catálogo</a>
          <a href="#personalizador" className="hover:text-brand transition-colors">Personalizador</a>
          <a href="#dtf-metro" className="hover:text-brand transition-colors">DTF por metro</a>
          <a href="#mayorista" className="hover:text-brand transition-colors">Mayorista</a>
          <a href="#resenas" className="hover:text-brand transition-colors">Reseñas</a>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center rounded-full border border-border bg-white p-0.5" role="group" aria-label="Moneda">
            <Coins className="w-3.5 h-3.5 text-mocha ml-1.5 hidden sm:block" />
            {(['COP', 'USD'] as Currency[]).map(c => (
              <button
                key={c}
                onClick={() => onCurrencyChange(c)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                  currency === c ? 'bg-espresso text-bone' : 'text-mocha hover:text-espresso'
                }`}
              >
                {c === 'COP' ? 'COP $' : 'USD $'}
              </button>
            ))}
          </div>

          <button
            onClick={onOpenAdmin}
            className="p-2 rounded-full border border-border bg-white text-mocha hover:text-brand hover:border-brand transition-colors"
            title="Admin"
            aria-label="Panel de administración"
          >
            <ShieldCheck className="w-[18px] h-[18px]" />
          </button>

          <button
            onClick={onOpenCart}
            className="relative flex items-center gap-2 bg-espresso text-bone rounded-full pl-4 pr-5 py-2 text-sm font-semibold hover:bg-brand transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">Carrito</span>
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-brand-light text-white text-[11px] font-bold grid place-items-center animate-pop-in">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>
      {/* Section links on phones (the desktop nav is hidden there) */}
      <nav className="md:hidden flex gap-2 overflow-x-auto no-scrollbar px-4 pb-2.5 -mt-1 text-xs font-semibold" aria-label="Secciones">
        {[
          ['#catalogo', 'Catálogo'],
          ['#personalizador', 'Personaliza la tuya'],
          ['#dtf-metro', 'DTF por metro'],
          ['#mayorista', 'Precios mayoristas'],
          ['#resenas', 'Reseñas'],
        ].map(([href, label]) => (
          <a key={href} href={href} className="shrink-0 rounded-full border border-border bg-white px-3 py-1.5 text-mocha hover:text-brand hover:border-brand">
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}
