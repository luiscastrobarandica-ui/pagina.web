import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, AlertTriangle, Minus, Plus, X, ChevronDown, Store, ShoppingCart } from 'lucide-react';
import type { Fabric, Product } from '../../data';
import { ALL_SIZES, SHIRT_COLORS, fabricPrice } from '../../data';
import { useSettings } from '../../settings';
import { registerSale, ensureCatalogSynced, friendlyError } from '../../lib/adminApi';
import type { StockRow } from '../../lib/adminApi';
import { formatCop } from '../../lib/format';

const PAYMENTS = ['Efectivo', 'Nequi', 'Llave Bre-B', 'Transferencia', 'Tarjeta', 'Otro'];
const COLOR_NAMES = Object.keys(SHIRT_COLORS) as (keyof typeof SHIRT_COLORS)[];

interface Picked {
  key: string;
  product: Product;
  fabric: Fabric;
  color: string;
  size: StockRow['size'];
  qty: number;
  max: number;
  unit: number;
}

const effective = (p: Product) => (p.promoPrice != null && p.promoPrice < p.price ? p.promoPrice : p.price);

/** Venta rápida: tarjetas con las camisetas del inventario; se toca color y talla y listo. */
export default function QuickSale({ products, stock, onSaved }: { products: Product[]; stock: StockRow[] | null; onSaved: () => void }) {
  const { heavyExtra } = useSettings();
  const [open, setOpen] = useState<string | null>(null);
  const [fabricSel, setFabricSel] = useState<Record<string, Fabric>>({});
  const [colorSel, setColorSel] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<Picked[]>([]);
  const [payment, setPayment] = useState('Efectivo');
  const [channel, setChannel] = useState<'tienda' | 'web'>('tienda');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelVisible, setPanelVisible] = useState(false);
  const hasPicked = picked.length > 0;

  // La barra flotante solo se muestra mientras el resumen de la venta no está en pantalla
  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setPanelVisible(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [hasPicked]);

  const rows = (stock ?? []).filter(r => r.qty > 0).map(r => ({ ...r, fabric: (r.fabric || 'Polialgodón') as Fabric }));
  const inStock = products.filter(p => rows.some(r => r.product_id === p.id));

  if (stock === null) {
    return (
      <p className="text-sm text-mocha flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando inventario…
      </p>
    );
  }

  const pickedQty = (key: string) => picked.find(x => x.key === key)?.qty ?? 0;

  const add = (p: Product, fabric: Fabric, color: string, size: StockRow['size'], max: number) => {
    const key = `${p.id}|${fabric}|${color}|${size}`;
    setMsg(null);
    setPicked(prev => {
      const ex = prev.find(x => x.key === key);
      if (ex) return prev.map(x => (x.key === key ? { ...x, qty: Math.min(max, x.qty + 1) } : x));
      return [...prev, { key, product: p, fabric, color, size, qty: 1, max, unit: fabricPrice(effective(p), fabric, heavyExtra) }];
    });
  };
  const changeQty = (key: string, d: number) =>
    setPicked(prev => prev.flatMap(x => (x.key !== key ? [x] : x.qty + d <= 0 ? [] : [{ ...x, qty: Math.min(x.max, x.qty + d) }])));

  const total = picked.reduce((a, x) => a + x.qty * x.unit, 0);
  const units = picked.reduce((a, x) => a + x.qty, 0);

  const save = async () => {
    if (!picked.length || saving) return;
    setSaving(true);
    setMsg(null);
    let done = 0;
    try {
      await ensureCatalogSynced(products);
      for (const x of picked) {
        await registerSale({
          productId: x.product.id,
          productName: x.product.name,
          color: x.color,
          size: x.size,
          qty: x.qty,
          unitPriceCop: x.unit,
          channel,
          payment,
          fabric: x.fabric,
          note: '',
          soldAt: new Date().toISOString(),
        });
        done++;
      }
      setMsg({ ok: true, text: `Venta registrada: ${units} ${units === 1 ? 'camiseta' : 'camisetas'} por ${formatCop(total)} (${payment}). Ya se descontaron del inventario.` });
      setPicked([]);
      setOpen(null);
      onSaved();
    } catch (e) {
      setPicked(prev => prev.slice(done)); // las que sí se guardaron salen de la lista
      setMsg({ ok: false, text: `${friendlyError(e, 'No se pudo registrar la venta.')}${done ? ` (se guardaron ${done}; las que siguen en la lista no).` : ''}` });
      if (done) onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {inStock.length === 0 ? (
        <p className="text-sm rounded-xl px-3 py-2 bg-linen border border-peach text-espresso">
          No hay camisetas con unidades en inventario. Cárgalas en la pestaña <strong>Inventario</strong> para venderlas aquí.
        </p>
      ) : (
        <p className="text-xs text-mocha">Toca una camiseta, elige color y talla. Puedes agregar varias y registrarlas juntas.</p>
      )}

      {inStock.map(p => {
        const pr = rows.filter(r => r.product_id === p.id);
        const fabrics = [...new Set(pr.map(r => r.fabric))] as Fabric[];
        const fabric = fabrics.includes(fabricSel[p.id]) ? fabricSel[p.id] : fabrics[0];
        const pf = pr.filter(r => r.fabric === fabric);
        const colors = COLOR_NAMES.filter(c => pf.some(r => r.color === c));
        const color = colors.includes(colorSel[p.id] as never) ? colorSel[p.id] : colors[0];
        const units = pr.reduce((a, r) => a + r.qty, 0);
        const selCount = picked.filter(x => x.product.id === p.id).reduce((a, x) => a + x.qty, 0);
        const isOpen = open === p.id;
        return (
          <div key={p.id} className={`rounded-2xl border bg-white transition-colors ${isOpen || selCount ? 'border-brand' : 'border-border'}`}>
            <button
              onClick={() => setOpen(isOpen ? null : p.id)}
              aria-expanded={isOpen}
              className="w-full flex items-center gap-3 p-3 text-left"
            >
              <img src={p.image} alt="" className="w-16 h-16 rounded-xl object-cover bg-sand shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-display font-bold text-espresso truncate">{p.name}</p>
                <p className="text-xs text-mocha">{p.category}</p>
                <p className="text-sm font-semibold text-espresso mt-0.5">{formatCop(effective(p))}</p>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <span className="rounded-full bg-sand px-2.5 py-1 text-xs font-bold text-espresso">{units} und</span>
                {selCount > 0 ? (
                  <span className="rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-white">{selCount} vendida{selCount > 1 ? 's' : ''}</span>
                ) : (
                  <ChevronDown className={`w-5 h-5 text-mocha transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                )}
              </div>
            </button>

            {isOpen && (
              <div className="px-3 pb-3 space-y-2.5 border-t border-border pt-3">
                {fabrics.length > 1 && (
                  <div className="grid grid-cols-2 gap-2">
                    {fabrics.map(f => (
                      <button
                        key={f}
                        onClick={() => setFabricSel(s => ({ ...s, [p.id]: f }))}
                        aria-pressed={fabric === f}
                        className={`min-h-[40px] rounded-xl text-xs font-bold border-2 ${fabric === f ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'}`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2 flex-wrap">
                  {colors.map(c => (
                    <button
                      key={c}
                      onClick={() => setColorSel(s => ({ ...s, [p.id]: c }))}
                      aria-pressed={color === c}
                      aria-label={c}
                      title={c}
                      className={`w-10 h-10 rounded-full border-2 transition-all ${color === c ? 'border-brand ring-2 ring-brand/40 scale-110' : 'border-border'}`}
                      style={{ backgroundColor: SHIRT_COLORS[c].hex }}
                    />
                  ))}
                  <span className="text-xs font-semibold text-mocha">{color}</span>
                </div>
                <p className="text-xs font-semibold text-mocha">Toca la talla vendida:</p>
                <div className="grid grid-cols-4 gap-2">
                  {ALL_SIZES.filter(sz => pf.some(r => r.color === color && r.size === sz)).map(sz => {
                    const max = pf.find(r => r.color === color && r.size === sz)?.qty ?? 0;
                    const key = `${p.id}|${fabric}|${color}|${sz}`;
                    const taken = pickedQty(key);
                    const full = taken >= max;
                    return (
                      <button
                        key={sz}
                        onClick={() => add(p, fabric, color, sz, max)}
                        disabled={full}
                        aria-label={`Vender talla ${sz}`}
                        className={`relative min-h-[52px] rounded-xl border-2 font-bold transition-colors disabled:opacity-50 ${
                          taken ? 'bg-brand text-white border-brand' : 'bg-white text-espresso border-border hover:border-brand'
                        }`}
                      >
                        {sz}
                        <span className="block text-[10px] font-medium opacity-80 -mt-0.5">{max - taken} und</span>
                        {taken > 0 && (
                          <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-espresso text-bone text-[11px] leading-5">{taken}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {hasPicked && !panelVisible && (
        <button
          onClick={() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          className="sticky bottom-2 z-10 w-full min-h-[44px] rounded-full bg-espresso text-bone text-sm font-bold shadow-card px-4"
        >
          {units} vendida{units > 1 ? 's' : ''} · {formatCop(total)} · Ir a registrar ↓
        </button>
      )}

      {hasPicked && (
        <div ref={panelRef} className="rounded-2xl border-2 border-brand bg-bone p-3 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Vendidas ({units})</p>
          <ul className="space-y-1.5">
            {picked.map(x => (
              <li key={x.key} className="flex items-center gap-2 text-sm">
                <span className="w-4 h-4 rounded-full border border-border shrink-0" style={{ backgroundColor: SHIRT_COLORS[x.color as keyof typeof SHIRT_COLORS]?.hex }} />
                <span className="flex-1 min-w-0 truncate">
                  <strong>{x.product.name}</strong> · {x.size}
                  {x.fabric !== 'Polialgodón' ? ' · A. pesado' : ''}
                </span>
                <button onClick={() => changeQty(x.key, -1)} aria-label="Quitar una" className="p-1.5 rounded-lg border border-border">
                  {x.qty === 1 ? <X className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                </button>
                <span className="w-5 text-center font-bold">{x.qty}</span>
                <button onClick={() => changeQty(x.key, 1)} disabled={x.qty >= x.max} aria-label="Sumar una" className="p-1.5 rounded-lg border border-border disabled:opacity-40">
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>

          <div role="group" aria-label="Medio de pago" className="grid grid-cols-3 gap-1.5">
            {PAYMENTS.map(pm => (
              <button
                key={pm}
                onClick={() => setPayment(pm)}
                aria-pressed={payment === pm}
                className={`min-h-[40px] rounded-xl text-xs font-bold border-2 px-1 ${payment === pm ? 'bg-brand text-white border-brand' : 'bg-white text-espresso border-border'}`}
              >
                {pm}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['tienda', 'web'] as const).map(ch => (
              <button
                key={ch}
                onClick={() => setChannel(ch)}
                aria-pressed={channel === ch}
                className={`flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl text-xs font-bold border-2 ${channel === ch ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'}`}
              >
                {ch === 'tienda' ? <Store className="w-3.5 h-3.5" /> : <ShoppingCart className="w-3.5 h-3.5" />}
                {ch === 'tienda' ? 'Tienda física' : 'Web / WhatsApp'}
              </button>
            ))}
          </div>

          <button
            onClick={save}
            disabled={saving}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-brand text-white rounded-xl font-bold hover:bg-brand-light transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Registrar venta · {formatCop(total)}
          </button>
        </div>
      )}

      {msg && (
        <p
          className={`text-sm rounded-xl px-3 py-2 flex items-start gap-1.5 ${
            msg.ok ? 'text-olive bg-olive/10 border border-olive/30' : 'text-red-600 bg-red-50 border border-red-200'
          }`}
        >
          {msg.ok ? <Check className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
          {msg.text}
        </p>
      )}
    </div>
  );
}
