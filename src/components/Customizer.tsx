import { useRef, useState } from 'react';
import {
  ImagePlus, Type, Upload, Trash2, Check, RotateCcw, FlipHorizontal2, Move, Crosshair, Minus, Plus,
  AlertTriangle, CheckCircle2, Ruler, Shirt,
} from 'lucide-react';
import type { CartItem, Fabric, PlacementId, ShirtColorName, SideMockup, Size } from '../data';
import { ALL_SIZES, DTF_FONTS, INK_COLORS, PLACEMENT_ORDER, PRINT_ZONES, SHIRT_COLORS, fabricPrice, formatPrice } from '../data';
import { useSettings } from '../settings';
import FabricPicker from './FabricPicker';
import ShirtMockup from './ShirtMockup';
import { readImageFile } from '../lib/image';

type Side = 'Frente' | 'Espalda';

interface CustomizerProps {
  currency: 'COP' | 'USD';
  onAdd: (item: {
    name: string;
    detail: string;
    price: number;
    qty: number;
    color: string;
    size: Size;
    fabric: Fabric;
    mockup: NonNullable<CartItem['mockup']>;
  }) => void;
}

interface SideDesign {
  image: string | null;
  imgPx: { w: number; h: number } | null; // ORIGINAL file size, used for the print-quality check
  text: string;
  font: string;
  ink: string;
  placement: PlacementId;
  scale: number;
  dx: number;
  dy: number;
}

const BASE_PRICE = 69900;
const COLOR_OPTIONS: ShirtColorName[] = ['Blanco', 'Blanco Hueso', 'Beige Arena', 'Naranja', 'Negro', 'Café Tostado', 'Verde Oliva'];
const QUICK_PHRASES = ['ROMSTIL', 'Hecho en Colombia', 'Team 2026', 'Mi Parche', 'Costeño de Corazón'];

const blankSide = (side: Side): SideDesign => ({
  image: null,
  imgPx: null,
  text: '',
  font: DTF_FONTS[0].css,
  ink: INK_COLORS[0],
  placement: side === 'Frente' ? 'pecho-central' : 'espalda-completa',
  scale: side === 'Frente' ? 45 : 60,
  dx: 0,
  dy: 0,
});

const initialDesigns = (): Record<Side, SideDesign> => ({
  Frente: { ...blankSide('Frente'), text: 'ROMSTIL' },
  Espalda: blankSide('Espalda'),
});

const isEmpty = (d: SideDesign) => !d.image && !d.text.trim();

/** Print price of one side: grows with size and placement. */
function sidePrice(d: SideDesign): number {
  if (isEmpty(d)) return 0;
  return Math.round((3500 * (d.scale / 25) * PRINT_ZONES[d.placement].factor) / 100) * 100;
}

/** Approximate printed size (cm) and image resolution (dpi) for one side. */
function printInfo(d: SideDesign) {
  const z = PRINT_ZONES[d.placement];
  const s = d.scale / 100;
  const boxW = z.cmW * s;
  const boxH = z.cmH * s;
  const hasText = d.text.trim().length > 0;
  if (!d.image || !d.imgPx) return { w: boxW, h: hasText ? boxH * 0.4 : boxH, dpi: null as number | null };
  const imgBoxH = hasText ? boxH * 0.7 : boxH;
  const a = d.imgPx.w / d.imgPx.h;
  const w = Math.min(boxW, imgBoxH * a);
  const h = w / a;
  return { w, h: hasText ? h / 0.7 : h, dpi: Math.round(d.imgPx.w / (w / 2.54)) };
}

function sideSummary(side: Side, d: SideDesign): string {
  const parts = [PRINT_ZONES[d.placement].label];
  if (d.image) parts.push('imagen');
  if (d.text.trim()) parts.push(`"${d.text.trim()}"`);
  return `${side}: ${parts.join(' + ')}`;
}

function toMockup(d: SideDesign): SideMockup {
  return {
    image: d.image ?? undefined,
    text: d.text,
    font: d.font,
    ink: d.ink,
    placement: d.placement,
    scale: d.scale,
    dx: d.dx,
    dy: d.dy,
  };
}

function readImageSize(file: File): Promise<{ w: number; h: number } | null> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ w: img.naturalWidth, h: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}

function Step({ n, title, children, aside }: { n: number; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-border p-5">
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-2">
          <span className="w-5 h-5 rounded-full bg-espresso text-bone grid place-items-center text-[10px]">{n}</span>
          {title}
        </p>
        {aside}
      </div>
      {children}
    </div>
  );
}

export default function Customizer({ currency, onAdd }: CustomizerProps) {
  const [base, setBase] = useState<ShirtColorName>('Beige Arena');
  const [fabric, setFabric] = useState<Fabric>('Polialgodón');
  const { heavyExtra } = useSettings();
  const shirtPrice = fabricPrice(BASE_PRICE, fabric, heavyExtra);
  const [view, setView] = useState<Side>('Frente');
  const [designs, setDesigns] = useState<Record<Side, SideDesign>>(initialDesigns);
  const [size, setSize] = useState<Size>('M');
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [loadingImg, setLoadingImg] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const d = designs[view];
  const other: Side = view === 'Frente' ? 'Espalda' : 'Frente';
  const color = SHIRT_COLORS[base];

  const patch = (p: Partial<SideDesign>, side: Side = view) =>
    setDesigns(prev => ({ ...prev, [side]: { ...prev[side], ...p } }));

  // Ink that is invisible on the chosen shirt colour gets flagged
  const inkClash = d.text.trim() && d.ink.toLowerCase() === (color.dark ? '#2c241e' : '#f5f2ea');

  const frontPrice = sidePrice(designs.Frente);
  const backPrice = sidePrice(designs.Espalda);
  const unit = shirtPrice + frontPrice + backPrice;
  const anyDesign = !isEmpty(designs.Frente) || !isEmpty(designs.Espalda);
  const info = printInfo(d);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setLoadingImg(true);
    const side = view;
    const [px, image] = await Promise.all([readImageSize(file), readImageFile(file, 1000, true)]);
    patch({ image, imgPx: px }, side);
    setLoadingImg(false);
  };

  const removeImage = () => {
    patch({ image: null, imgPx: null });
    if (fileRef.current) fileRef.current.value = '';
  };

  // White shirts are shown on a dark background so they stand out
  const lightShirt = base === 'Blanco' || base === 'Blanco Hueso';

  const choosePlacement = (id: PlacementId) => {
    const target = PRINT_ZONES[id].view;
    // Small zones (pocket logo, upper back) start full size; big zones at a medium size
    const startScale: Record<PlacementId, number> = { bolsillo: 100, 'espalda-alta': 100, 'pecho-central': 60, 'espalda-completa': 60 };
    patch({ placement: id, dx: 0, dy: 0, ...(designs[target].placement !== id ? { scale: startScale[id] } : {}) }, target);
    setView(target);
  };

  /** Classic uniform combo: small pocket logo on the front + the same art big on the back. */
  const pocketCombo = () => {
    const src = !isEmpty(designs.Frente) ? designs.Frente : designs.Espalda;
    setDesigns(() => ({
      Frente: { ...src, placement: 'bolsillo', scale: 100, dx: 0, dy: 0 },
      Espalda: { ...src, placement: 'espalda-completa', scale: 85, dx: 0, dy: 0 },
    }));
    setView('Frente');
  };

  const handleAdd = () => {
    const sides = (['Frente', 'Espalda'] as const).filter(s => !isEmpty(designs[s]));
    const main: Side = sides[0] ?? 'Frente';
    const second = sides[1];
    onAdd({
      name: sides.length === 2 ? 'Diseño DTF personalizado · frente y espalda' : 'Diseño DTF personalizado',
      detail: [fabric, base, ...sides.map(s => sideSummary(s, designs[s])), `Talla ${size}`].join(' · '),
      price: unit,
      qty,
      color: base,
      size,
      fabric,
      mockup: {
        base,
        view: main,
        ...toMockup(designs[main]),
        back: second ? toMockup(designs[second]) : undefined,
      },
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
  };

  const reset = () => {
    setDesigns(initialDesigns());
    setView('Frente');
    setQty(1);
    if (fileRef.current) fileRef.current.value = '';
  };

  const quality =
    info.dpi == null
      ? null
      : info.dpi >= 200
        ? { ok: true, text: `Buena calidad para imprimir (${info.dpi} ppp).` }
        : info.dpi >= 120
          ? { ok: false, text: `Calidad aceptable (${info.dpi} ppp). Para un acabado perfecto envía una imagen más grande o reduce el tamaño.` }
          : { ok: false, text: `Imagen de baja resolución (${info.dpi} ppp): se puede ver pixelada. Envía el archivo original o reduce el tamaño.` };

  return (
    <section id="personalizador" className="bg-sand/60 border-y border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
        <div className="text-center mb-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand mb-1">Estudio DTF en vivo</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold">Crea tu camiseta, pieza por pieza</h2>
          <p className="text-mocha mt-2 max-w-xl mx-auto">
            Diseña el frente y la espalda, arrastra tu arte a donde lo quieras y mira el precio al instante.
          </p>
        </div>

        <div className="grid lg:grid-cols-[1.1fr_1fr] gap-8 items-start">
          {/* Preview */}
          <div className="bg-white rounded-3xl border border-border shadow-card p-5 sm:p-8 lg:sticky lg:top-24">
            <div className="flex items-center justify-between mb-5">
              <div className="flex rounded-full border border-border bg-bone p-0.5" role="group" aria-label="Lado de la camiseta">
                {(['Frente', 'Espalda'] as const).map(v => (
                  <button
                    key={v}
                    onClick={() => setView(v)}
                    aria-pressed={view === v}
                    className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-semibold transition-colors ${
                      view === v ? 'bg-espresso text-bone' : 'text-mocha hover:text-espresso'
                    }`}
                  >
                    {v === 'Espalda' && <FlipHorizontal2 className="w-3.5 h-3.5" />}
                    {v}
                    {!isEmpty(designs[v]) && <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-label="con diseño" />}
                  </button>
                ))}
              </div>
              <button
                onClick={reset}
                className="flex items-center gap-1.5 text-xs font-semibold text-mocha hover:text-brand transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reiniciar
              </button>
            </div>

            <div className={`relative rounded-3xl transition-colors duration-300 ${lightShirt ? 'bg-espresso' : ''}`}>
              <ShirtMockup
                color={color}
                view={view}
                placement={d.placement}
                scale={d.scale}
                text={d.text}
                font={d.font}
                ink={d.ink}
                image={d.image}
                dx={d.dx}
                dy={d.dy}
                onMove={(dx, dy) => patch({ dx, dy })}
                showGuides
              />
              {/* Other side thumbnail */}
              <button
                onClick={() => setView(other)}
                className={`absolute bottom-0 right-0 w-20 sm:w-24 rounded-2xl border p-1.5 shadow-card hover:border-brand transition-colors ${
                  lightShirt ? 'border-white/20 bg-[#3a312a]' : 'border-border bg-bone/90'
                }`}
                aria-label={`Ver ${other.toLowerCase()}`}
              >
                <ShirtMockup
                  compact
                  color={color}
                  view={other}
                  placement={designs[other].placement}
                  scale={designs[other].scale}
                  text={designs[other].text}
                  font={designs[other].font}
                  ink={designs[other].ink}
                  image={designs[other].image}
                  dx={designs[other].dx}
                  dy={designs[other].dy}
                  showGuides={false}
                />
                <span className={`block text-[10px] font-bold mt-0.5 ${lightShirt ? 'text-bone' : 'text-mocha'}`}>{other}</span>
              </button>
            </div>

            <p className="text-center text-xs text-mocha/80 mt-2 flex items-center justify-center gap-1.5">
              <Move className="w-3.5 h-3.5 shrink-0" />
              {isEmpty(d) ? 'Agrega imagen o texto para este lado.' : 'Arrastra el diseño para moverlo. La línea punteada no aparece en la prenda.'}
            </p>

            <div className="mt-5 rounded-2xl bg-bone border border-border p-4 text-sm space-y-1.5">
              <div className="flex justify-between gap-2 text-mocha"><span>Camiseta {fabric.toLowerCase()}</span><span>{formatPrice(shirtPrice, currency)}</span></div>
              <div className="flex justify-between gap-2 text-mocha">
                <span>Frente {isEmpty(designs.Frente) ? '(sin diseño)' : `· ${PRINT_ZONES[designs.Frente.placement].label}`}</span>
                <span className="shrink-0">{frontPrice ? `+${formatPrice(frontPrice, currency)}` : '—'}</span>
              </div>
              <div className="flex justify-between gap-2 text-mocha">
                <span>Espalda {isEmpty(designs.Espalda) ? '(sin diseño)' : `· ${PRINT_ZONES[designs.Espalda.placement].label}`}</span>
                <span className="shrink-0">{backPrice ? `+${formatPrice(backPrice, currency)}` : '—'}</span>
              </div>
              <div className="flex justify-between items-baseline border-t border-border pt-2 mt-1">
                <span className="font-semibold">Precio por camiseta</span>
                <span className="font-display text-xl font-bold text-brand">{formatPrice(unit, currency)}</span>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-4">
            <Step n={1} title="Tela y color de la camiseta" aside={<span className="text-sm text-mocha">{base}</span>}>
              <div className="mb-3">
                <FabricPicker value={fabric} onChange={setFabric} showInfo />
              </div>
              <div className="flex flex-wrap gap-2">
                {COLOR_OPTIONS.map(c => (
                  <button
                    key={c}
                    onClick={() => setBase(c)}
                    title={c}
                    aria-label={c}
                    aria-pressed={base === c}
                    className={`w-10 h-10 rounded-full border-2 transition-all ${
                      base === c ? 'border-brand scale-110 shadow-card' : 'border-border hover:scale-105'
                    }`}
                    style={{ backgroundColor: SHIRT_COLORS[c].hex }}
                  />
                ))}
              </div>
            </Step>

            <div className="rounded-2xl bg-espresso text-bone px-4 py-3 text-sm flex items-center gap-2">
              <Shirt className="w-4 h-4 text-peach shrink-0" />
              <span>
                Estás diseñando: <strong className="text-peach">{view.toLowerCase()}</strong>
              </span>
              <button onClick={() => setView(other)} className="ml-auto text-xs font-bold underline underline-offset-2 hover:text-peach">
                Ir a {other.toLowerCase()}
              </button>
            </div>

            <Step n={2} title="Ubicación y tamaño">
              <div className="grid grid-cols-2 gap-1.5 mb-4">
                {PLACEMENT_ORDER.filter(id => PRINT_ZONES[id].view === view).map(id => (
                  <button
                    key={id}
                    onClick={() => choosePlacement(id)}
                    aria-pressed={d.placement === id}
                    className={`px-2 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      d.placement === id ? 'bg-espresso text-bone border-espresso' : 'bg-bone text-espresso border-border hover:border-brand'
                    }`}
                  >
                    {PRINT_ZONES[id].label}
                    <span className="block text-[10px] font-normal opacity-70">hasta {PRINT_ZONES[id].cmW}×{PRINT_ZONES[id].cmH} cm</span>
                  </button>
                ))}
              </div>
              <button
                onClick={pocketCombo}
                disabled={isEmpty(designs.Frente) && isEmpty(designs.Espalda)}
                className="w-full mb-4 rounded-xl border-2 border-dashed border-brand/50 bg-linen px-3 py-2.5 text-left text-xs text-espresso hover:border-brand disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <strong className="text-brand">Combo uniforme:</strong> logo bolsillero al frente + el mismo diseño grande en la espalda
                <span className="block text-[10px] text-mocha mt-0.5">
                  {isEmpty(designs.Frente) && isEmpty(designs.Espalda) ? 'Primero sube tu logo o escribe un texto.' : 'Un toque y queda listo en ambos lados.'}
                </span>
              </button>
              <label className="text-xs font-semibold text-mocha flex items-center justify-between mb-1" htmlFor="dtf-scale">
                Tamaño del diseño <span className="text-espresso">{Math.round(d.scale)}%</span>
              </label>
              <input
                id="dtf-scale"
                type="range"
                min={15}
                max={100}
                value={d.scale}
                onChange={e => patch({ scale: Number(e.target.value) })}
                className="w-full accent-[#E85D04]"
              />
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                {!isEmpty(d) && (
                  <span className="flex items-center gap-1.5 text-mocha">
                    <Ruler className="w-3.5 h-3.5" /> Impresión aprox. {info.w.toFixed(0)} × {info.h.toFixed(0)} cm
                  </span>
                )}
                {(d.dx !== 0 || d.dy !== 0) && (
                  <button onClick={() => patch({ dx: 0, dy: 0 })} className="ml-auto flex items-center gap-1 font-bold text-brand">
                    <Crosshair className="w-3.5 h-3.5" /> Centrar
                  </button>
                )}
              </div>
            </Step>

            <Step n={3} title="Tu imagen">
              <input ref={fileRef} type="file" accept="image/*" onChange={onFile} className="hidden" id="dtf-upload" />
              <div className="flex gap-2">
                <label
                  htmlFor="dtf-upload"
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-3 text-sm font-semibold text-mocha hover:border-brand hover:text-brand cursor-pointer transition-colors"
                >
                  {loadingImg ? <span className="w-4 h-4 rounded-full border-2 border-peach border-t-brand animate-spin" /> : <Upload className="w-4 h-4" />}
                  {d.image ? 'Cambiar imagen' : `Subir imagen (${view.toLowerCase()})`}
                </label>
                {d.image && (
                  <button
                    onClick={removeImage}
                    className="px-3 rounded-xl border border-border text-mocha hover:text-brand transition-colors"
                    aria-label="Quitar imagen"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              {quality ? (
                <p className={`text-xs mt-2 flex items-start gap-1.5 ${quality.ok ? 'text-olive' : 'text-brand'}`}>
                  {quality.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                  {quality.text}
                </p>
              ) : (
                <p className="text-xs text-mocha mt-2 flex items-center gap-1">
                  <ImagePlus className="w-3.5 h-3.5 shrink-0" /> PNG con fondo transparente queda mejor. Te avisamos si la calidad alcanza.
                </p>
              )}
            </Step>

            <Step n={4} title="Texto y tipografía">
              <input
                type="text"
                value={d.text}
                onChange={e => patch({ text: e.target.value })}
                placeholder={view === 'Frente' ? 'Frase para el frente' : 'Frase para la espalda'}
                maxLength={28}
                aria-label="Texto del diseño"
                className="w-full rounded-xl border border-border bg-bone px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
              />
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-2 -mx-1 px-1">
                {QUICK_PHRASES.map(q => (
                  <button
                    key={q}
                    onClick={() => patch({ text: q })}
                    className="shrink-0 rounded-full border border-border bg-bone px-2.5 py-1 text-[11px] font-semibold text-mocha hover:border-brand hover:text-brand"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-1.5">
                {DTF_FONTS.map(f => (
                  <button
                    key={f.id}
                    onClick={() => patch({ font: f.css })}
                    aria-pressed={d.font === f.css}
                    className={`rounded-xl border px-2 py-2 text-sm truncate transition-colors ${
                      d.font === f.css ? 'bg-espresso text-bone border-espresso' : 'bg-bone border-border hover:border-brand'
                    }`}
                    style={{ fontFamily: f.css }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] font-semibold text-mocha mt-3 mb-1.5">Color de tinta</p>
              <div className="flex items-center gap-2 flex-wrap">
                {INK_COLORS.map(c => (
                  <button
                    key={c}
                    onClick={() => patch({ ink: c })}
                    aria-label={`Tinta ${c}`}
                    aria-pressed={d.ink === c}
                    className={`w-8 h-8 rounded-full border-2 transition-all ${d.ink === c ? 'border-brand scale-110' : 'border-border'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              {inkClash && (
                <p className="text-xs text-brand mt-2 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Esa tinta casi no se ve sobre una camiseta {base.toLowerCase()}.
                </p>
              )}
            </Step>

            <Step n={5} title="Talla y cantidad">
              <div className="flex gap-2">
                {ALL_SIZES.map(s => (
                  <button
                    key={s}
                    onClick={() => setSize(s)}
                    aria-pressed={size === s}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-colors ${
                      size === s ? 'bg-espresso text-bone border-espresso' : 'bg-bone text-espresso border-border hover:border-brand'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm text-mocha">Cantidad</span>
                <div className="flex items-center gap-1 border border-border rounded-full bg-bone">
                  <button onClick={() => setQty(q => Math.max(1, q - 1))} className="p-2.5 text-mocha hover:text-brand" aria-label="Restar">
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center font-bold">{qty}</span>
                  <button onClick={() => setQty(q => Math.min(99, q + 1))} className="p-2.5 text-mocha hover:text-brand" aria-label="Sumar">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {qty >= 10 && (
                <p className="text-xs text-brand mt-2">
                  ¿Son {qty} o más? <a href="#mayorista" className="font-bold underline">Mira los precios mayoristas</a>.
                </p>
              )}
            </Step>

            <button
              onClick={handleAdd}
              disabled={!anyDesign}
              className={`w-full flex items-center justify-center gap-2 rounded-2xl py-4 font-bold shadow-soft transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                added ? 'bg-olive text-white' : 'bg-brand text-white hover:bg-brand-light'
              }`}
            >
              {added ? (
                <>
                  <Check className="w-5 h-5" /> ¡Diseño agregado al carrito!
                </>
              ) : (
                <>
                  <Type className="w-5 h-5" /> Agregar {qty > 1 ? `${qty} camisetas` : 'al carrito'} · {formatPrice(unit * qty, currency)}
                </>
              )}
            </button>
            {!anyDesign && <p className="text-xs text-center text-mocha">Agrega una imagen o un texto en el frente o la espalda.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
