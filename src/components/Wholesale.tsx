import { useState } from 'react';
import { Calculator, MessageCircle, TrendingDown, FileDown } from 'lucide-react';
import { useSettings, certDownloadUrl } from '../settings';
import { fabricPrice, formatPrice, whatsappLink, type Fabric } from '../data';
import FabricPicker from './FabricPicker';

interface WholesaleProps {
  currency: 'COP' | 'USD';
}

const TIERS = [
  { min: 1, max: 9, discount: 0 },
  { min: 10, max: 29, discount: 8 },
  { min: 30, max: 59, discount: 15 },
  { min: 60, max: 119, discount: 22 },
  { min: 120, max: 249, discount: 28 },
  { min: 250, max: 500, discount: 35 },
];

const BASE_UNIT = 69900;

const PRINT_TYPES = [
  'Logo bolsillero',
  'Logo bolsillero + espalda',
  'Frente completo',
  'Frente + espalda',
] as const;

export function tierFor(qty: number) {
  return TIERS.find(t => qty >= t.min && qty <= t.max) ?? TIERS[TIERS.length - 1];
}

export default function Wholesale({ currency }: WholesaleProps) {
  const [qty, setQty] = useState(10);
  const [printType, setPrintType] = useState<(typeof PRINT_TYPES)[number]>('Logo bolsillero');
  const [fabric, setFabric] = useState<Fabric>('Algodón pesado');
  const settings = useSettings();
  const certUrl = certDownloadUrl(settings);
  const tier = tierFor(qty);
  const baseUnit = fabricPrice(BASE_UNIT, fabric, settings.polyDiscount);
  const unit = Math.round((baseUnit * (100 - tier.discount)) / 100 / 100) * 100;
  const total = unit * qty;
  const saved = (baseUnit - unit) * qty;

  const message = `Hola Romstil, quiero una cotización mayorista:\n- Cantidad: ${qty} camisetas\n- Tela: ${fabric}\n- Estampado: ${printType}\n- Precio unitario: ${formatPrice(unit, 'COP')} COP\n- Total estimado: ${formatPrice(total, 'COP')} COP\n- Descuento aplicado: ${tier.discount}%${certUrl ? `\n\nSi es para empresa, el certificado bancario de Romstil está aquí: ${certUrl}` : ''}`;

  return (
    <section id="mayorista" className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
      <div className="bg-espresso text-bone rounded-3xl p-6 sm:p-10 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-brand/20 blur-3xl pointer-events-none" />
        <div className="grid lg:grid-cols-2 gap-10 items-center relative">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-peach mb-1 flex items-center gap-2">
              <Calculator className="w-4 h-4" /> Cotizador mayorista
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold mb-3">
              Entre más camisetas, mejor precio
            </h2>
            <p className="text-bone/70 leading-relaxed mb-8">
              Descuentos automáticos de 1 a 500 unidades. Ajusta la cantidad y mira tu escala al instante.
              Envíanos la cotización por WhatsApp y la confirmamos en minutos.
            </p>

            <label className="block text-sm font-semibold text-bone/80 mb-2">
              Cantidad de unidades: <span className="text-peach font-bold text-lg">{qty}</span>
            </label>
            <input
              type="range"
              min={1}
              max={500}
              value={qty}
              onChange={e => setQty(Number(e.target.value))}
              className="w-full accent-[#F48C06]"
            />
            <div className="flex justify-between text-xs text-bone/50 mt-1">
              <span>1</span>
              <span>250</span>
              <span>500</span>
            </div>

            <p className="mt-6 text-sm font-semibold text-bone/80 mb-2">Tipo de tela</p>
            <FabricPicker value={fabric} onChange={setFabric} tone="dark" showInfo />

            <p className="mt-6 text-sm font-semibold text-bone/80 mb-2">Tipo de estampado</p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de estampado">
              {PRINT_TYPES.map(t => (
                <button
                  key={t}
                  onClick={() => setPrintType(t)}
                  aria-pressed={printType === t}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors text-left ${
                    printType === t ? 'bg-brand border-brand text-white' : 'border-white/25 text-bone/80 hover:border-peach hover:text-peach'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-bone/50 mt-1.5">Ideal para uniformes y empresas. El valor final del estampado lo confirmamos por WhatsApp.</p>

            <div className="mt-6 flex flex-wrap gap-2">
              {TIERS.map(t => (
                <button
                  key={t.min}
                  onClick={() => setQty(t.min)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    qty >= t.min && qty <= t.max
                      ? 'bg-brand border-brand text-white'
                      : 'border-white/25 text-bone/70 hover:border-peach hover:text-peach'
                  }`}
                >
                  {t.min}–{t.max} · -{t.discount}%
                </button>
              ))}
            </div>
          </div>

          <div className="bg-bone text-espresso rounded-2xl p-6 sm:p-8 shadow-soft">
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Precio unitario</p>
                <p className="font-display text-2xl sm:text-3xl font-bold">{formatPrice(unit, currency)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Total {qty} und.</p>
                <p className="font-display text-2xl sm:text-3xl font-bold text-brand">{formatPrice(total, currency)}</p>
              </div>
            </div>
            <div className="rounded-xl bg-linen border border-peach p-4 flex items-center gap-3 mb-6">
              <TrendingDown className="w-5 h-5 text-brand shrink-0" />
              <p className="text-sm">
                Descuento por volumen: <strong>{tier.discount}%</strong>
                {saved > 0 && <> · ahorras <strong>{formatPrice(saved, currency)}</strong></>}
              </p>
            </div>
            <a
              href={whatsappLink(message)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 font-bold bg-[#25D366] text-white hover:brightness-95 transition-all"
            >
              <MessageCircle className="w-5 h-5" />
              Cotizar por WhatsApp
            </a>
            {certUrl && (
              <a
                href={certUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="mt-3 w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold border border-border bg-white text-espresso hover:border-brand hover:text-brand transition-colors"
              >
                <FileDown className="w-4 h-4" /> ¿Eres empresa? Descarga nuestro certificado bancario
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
