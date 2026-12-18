import { useState } from 'react';
import { Ruler, Minus, Plus, ShoppingBag, MessageCircle, FileImage, Check } from 'lucide-react';
import type { CartItem, Currency } from '../data';
import { formatPrice, whatsappLink } from '../data';
import { useSettings } from '../settings';

interface DtfMetersProps {
  currency: Currency;
  onAdd: (item: Omit<CartItem, 'key'> & { key: string }) => void;
}

const fmtM = (m: number) => `${m.toLocaleString('es-CO', { maximumFractionDigits: 1 })} m`;

/** Venta de DTF por metro lineal: el cliente elige los metros y manda su archivo por WhatsApp. */
export default function DtfMeters({ currency, onAdd }: DtfMetersProps) {
  const settings = useSettings();
  const min = settings.dtfMinMeters;
  const price = settings.dtfMeterPrice;
  const width = settings.dtfWidthCm;
  const [meters, setMeters] = useState(Math.max(min, 1));
  const [added, setAdded] = useState(false);

  const m = Math.max(min, meters);
  const total = Math.round(m * price);
  const step = (d: number) => setMeters(v => Math.min(100, Math.max(min, Math.round((Math.max(min, v) + d) * 2) / 2)));

  const detail = `${fmtM(m)} · ancho ${width} cm`;

  const add = () => {
    onAdd({
      key: `dtf-metro-${m}-${Date.now()}`,
      name: 'DTF por metro',
      detail,
      price: total,
      qty: 1,
      dtfMeters: m,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  const quote = whatsappLink(
    `Hola Romstil, quiero cotizar DTF por metro:\n• ${detail}${price ? `\n• Total: ${formatPrice(total, 'COP')} COP` : ''}\n\nTe envío por este chat el archivo de mi diseño (PNG con fondo transparente).`,
  );

  const req = [
    'PNG con fondo transparente',
    'Resolución de 300 ppp',
    'Diseños a tamaño real de impresión',
    `Ancho máximo de ${width} cm`,
  ];

  return (
    <section id="dtf-metro" className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-14 scroll-mt-28">
      <div className="rounded-3xl border border-border bg-white shadow-card p-5 sm:p-8 grid lg:grid-cols-2 gap-8 items-start">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand mb-1 flex items-center gap-2">
            <Ruler className="w-4 h-4" /> DTF por metro
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold mb-2">¿Tienes tus diseños? Te los imprimimos</h2>
          <p className="text-sm text-mocha leading-relaxed mb-5">
            Imprimimos tus diseños en película DTF lista para planchar en camisetas, gorras, bolsos y más. Elige los metros,
            haz tu pedido y envíanos el archivo por WhatsApp.
          </p>
          <p className="text-xs font-semibold uppercase tracking-wider text-mocha mb-2 flex items-center gap-1.5">
            <FileImage className="w-3.5 h-3.5" /> Cómo enviar tu archivo
          </p>
          <ul className="space-y-1.5">
            {req.map(r => (
              <li key={r} className="flex items-start gap-2 text-sm text-espresso">
                <Check className="w-4 h-4 mt-0.5 text-brand shrink-0" /> {r}
              </li>
            ))}
          </ul>
          <p className="text-xs text-mocha mt-3">
            Puedes acomodar varios diseños en el mismo metro. Si tienes dudas con tu archivo, escríbenos y te ayudamos.
          </p>
        </div>

        <div className="rounded-2xl bg-bone border border-border p-5 space-y-4">
          <div>
            <p className="text-sm font-semibold text-espresso mb-2">¿Cuántos metros necesitas?</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => step(-0.5)}
                disabled={m <= min}
                aria-label="Medio metro menos"
                className="w-12 h-12 rounded-xl border border-border bg-white grid place-items-center hover:border-brand disabled:opacity-40"
              >
                <Minus className="w-5 h-5" />
              </button>
              <p className="flex-1 text-center font-display text-3xl font-bold text-espresso" aria-live="polite">
                {fmtM(m)}
              </p>
              <button
                type="button"
                onClick={() => step(0.5)}
                disabled={m >= 100}
                aria-label="Medio metro más"
                className="w-12 h-12 rounded-xl border border-border bg-white grid place-items-center hover:border-brand disabled:opacity-40"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-mocha text-center mt-2">
              Ancho del rollo: {width} cm · se vende por medio metro · mínimo {fmtM(min)}
            </p>
          </div>

          <div className="flex items-end justify-between border-t border-border pt-4">
            <div>
              <p className="text-xs text-mocha">{price ? `${formatPrice(price, currency)} por metro` : 'Precio'}</p>
              <p className="font-display text-2xl font-bold text-espresso">{price ? formatPrice(total, currency) : 'Por confirmar'}</p>
            </div>
            {price > 0 && <p className="text-xs text-mocha text-right">{fmtM(m)} × {formatPrice(price, currency)}</p>}
          </div>

          {price > 0 && (
            <button
              onClick={add}
              className="w-full min-h-[50px] rounded-full bg-brand text-white font-bold flex items-center justify-center gap-2 hover:bg-espresso transition-colors"
            >
              {added ? <Check className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />} {added ? 'Agregado al carrito' : 'Agregar al carrito'}
            </button>
          )}
          <a
            href={quote}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full min-h-[50px] rounded-full font-bold flex items-center justify-center gap-2 transition-colors ${
              price > 0 ? 'border border-espresso text-espresso hover:bg-espresso hover:text-bone' : 'bg-brand text-white hover:bg-espresso'
            }`}
          >
            <MessageCircle className="w-5 h-5" /> {price > 0 ? 'Pedir directo por WhatsApp' : 'Cotizar y enviar mi archivo por WhatsApp'}
          </a>
          <p className="text-[11px] text-mocha text-center">
            {price > 0
              ? 'Al enviar tu pedido por WhatsApp, adjunta el archivo en ese mismo chat.'
              : 'Te respondemos con el precio y el tiempo de entrega.'}
          </p>
        </div>
      </div>
    </section>
  );
}
