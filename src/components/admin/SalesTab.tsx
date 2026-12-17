import { useEffect, useState } from 'react';
import { ShoppingCart, Store, Download, Check, AlertTriangle, Loader2, Undo2 } from 'lucide-react';
import type { Fabric, Product } from '../../data';
import { ALL_SIZES, SHIRT_COLORS, fabricPrice } from '../../data';
import { useSettings } from '../../settings';
import FabricPicker from '../FabricPicker';
import { fetchAllSales, fetchRecentSales, fetchStock, registerSale, voidSale, ensureCatalogSynced, friendlyError } from '../../lib/adminApi';
import type { SaleRow, StockRow } from '../../lib/adminApi';
import { formatCop, downloadCsv, todayIso } from '../../lib/format';

const COLOR_NAMES = Object.keys(SHIRT_COLORS) as (keyof typeof SHIRT_COLORS)[];
const PAYMENTS = ['Efectivo', 'Nequi', 'Llave Bre-B', 'Transferencia', 'Tarjeta', 'Otro'];

interface SalesTabProps {
  products: Product[];
  configured: boolean;
}

function effectivePrice(p: Product): number {
  return p.promoPrice != null && p.promoPrice < p.price ? p.promoPrice : p.price;
}

const CUSTOM_ID = '__custom__';

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bogota' });
}

export default function SalesTab({ products, configured }: SalesTabProps) {
  const [channel, setChannel] = useState<'tienda' | 'web'>('tienda');
  const [productId, setProductId] = useState(products[0]?.id ?? '');
  const [customName, setCustomName] = useState('Diseño personalizado (DTF)');
  const [color, setColor] = useState<string>(COLOR_NAMES[0]);
  const [size, setSize] = useState<'S' | 'M' | 'L' | 'XL'>('M');
  const [qty, setQty] = useState(1);
  const [unitPrice, setUnitPrice] = useState('');
  const [payment, setPayment] = useState('Efectivo');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [fabric, setFabric] = useState<Fabric>('Polialgodón');
  const { heavyExtra } = useSettings();
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sales, setSales] = useState<SaleRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [voidArm, setVoidArm] = useState<string | null>(null);
  const [stock, setStock] = useState<StockRow[] | null>(null);

  const isCustom = productId === CUSTOM_ID;
  const product = isCustom ? undefined : products.find(p => p.id === productId) ?? products[0];

  // Keep the selected design valid if the catalog changes
  useEffect(() => {
    if (!isCustom && !products.some(p => p.id === productId) && products[0]) setProductId(products[0].id);
  }, [products, productId, isCustom]);

  // Default the colour to one the design actually comes in
  useEffect(() => {
    if (product && !product.colors.includes(color as never)) setColor(product.colors[0] ?? COLOR_NAMES[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  // Prefill unit price with the product's effective price (custom: base DTF price)
  useEffect(() => {
    if (product) setUnitPrice(String(fabricPrice(effectivePrice(product), fabric, heavyExtra)));
    else if (isCustom) setUnitPrice(String(fabricPrice(75000, fabric, heavyExtra)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, fabric]);

  const loadSales = () => {
    if (!configured) return;
    setLoadError(null);
    ensureCatalogSynced(products)
      .then(() => Promise.all([fetchRecentSales(40), fetchStock()]))
      .then(([s, st]) => {
        setSales(s);
        setStock(st);
      })
      .catch(e => setLoadError(friendlyError(e)));
  };

  useEffect(() => {
    if (configured) loadSales();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured]);

  const stockNow = product
    ? stock?.find(r => r.product_id === product.id && r.color === color && r.size === size && (r.fabric || 'Polialgodón') === fabric)?.qty ?? 0
    : 0;
  const total = qty * Number(unitPrice || 0);

  const submit = async () => {
    if ((!product && !isCustom) || saving) return;
    if (isCustom && !customName.trim()) {
      setError('Escribe una descripción del diseño personalizado.');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await ensureCatalogSynced(products);
      await registerSale({
        productId: product ? product.id : null,
        productName: customName,
        color,
        size,
        qty,
        unitPriceCop: Number(unitPrice || 0),
        channel,
        payment,
        fabric,
        note,
        // Today → exact current time; a past date → noon Colombia time of that day
        soldAt: date === todayIso() ? new Date().toISOString() : new Date(`${date}T12:00:00-05:00`).toISOString(),
      });
      setSuccess(`Venta registrada: ${qty} × ${product ? product.name : customName.trim()} (${formatCop(total)} COP).`);
      setQty(1);
      setNote('');
      loadSales();
    } catch (e) {
      setError(friendlyError(e, 'No se pudo registrar la venta.'));
    } finally {
      setSaving(false);
    }
  };

  const doVoid = async (id: string) => {
    try {
      await voidSale(id);
      setSuccess('Venta anulada; las unidades volvieron al inventario.');
      loadSales();
    } catch (e) {
      setError(friendlyError(e, 'No se pudo anular la venta.'));
    } finally {
      setVoidArm(null);
    }
  };

  // Exports ALL sales (not only the 40 shown), falling back to the visible list if offline
  const downloadCsvFile = async () => {
    if (!sales) return;
    let all = sales;
    try {
      all = await fetchAllSales();
    } catch {
      /* keep visible list */
    }
    const active = all.filter(s => !s.voided);
    const rows: (string | number)[][] = [['Fecha', 'Hora', 'Canal', 'Diseño', 'Tela', 'Color', 'Talla', 'Cantidad', 'Precio unidad', 'Total', 'Medio de pago', 'Nota']];
    for (const s of active) {
      const d = new Date(s.sold_at);
      rows.push([
        d.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' }),
        d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' }),
        s.channel === 'tienda' ? 'Tienda física' : 'Web / WhatsApp',
        s.product_name,
        s.fabric ?? '',
        s.color,
        s.size,
        s.qty,
        s.unit_price_cop,
        s.qty * s.unit_price_cop,
        s.payment,
        s.note ?? '',
      ]);
    }
    downloadCsv(`romstil-ventas-${todayIso()}.csv`, rows);
  };

  if (!configured) {
    return (
      <div className="p-6 text-center text-sm text-mocha">
        <AlertTriangle className="w-8 h-8 text-brand mx-auto mb-2" />
        Este módulo necesita la base de datos conectada. Cuando Supabase esté vinculado al proyecto, las ventas y el inventario aparecerán aquí.
      </div>
    );
  }

  return (
    <div className="p-5 space-y-5">
      {/* Register sale form */}
      <div className="rounded-2xl border border-border bg-bone p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          <ShoppingCart className="w-3.5 h-3.5" /> Registrar venta
        </p>

        <label className="block text-xs font-semibold text-mocha">¿Dónde se vendió?</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setChannel('tienda')}
            aria-pressed={channel === 'tienda'}
            className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold border-2 transition-colors ${
              channel === 'tienda' ? 'bg-brand text-white border-brand' : 'bg-white text-espresso border-border hover:border-brand'
            }`}
          >
            <Store className="w-4 h-4" /> Tienda física
          </button>
          <button
            onClick={() => setChannel('web')}
            aria-pressed={channel === 'web'}
            className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold border-2 transition-colors ${
              channel === 'web' ? 'bg-brand text-white border-brand' : 'bg-white text-espresso border-border hover:border-brand'
            }`}
          >
            <ShoppingCart className="w-4 h-4" /> Web / WhatsApp
          </button>
        </div>

        <label className="block text-xs font-semibold text-mocha" htmlFor="sale-product">Diseño</label>
        <select
          id="sale-product"
          value={productId}
          onChange={e => setProductId(e.target.value)}
          className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
        >
          {products.map(p => (
            <option key={p.id} value={p.id}>{p.name}{p.available ? '' : ' (no disponible en web)'}</option>
          ))}
          <option value={CUSTOM_ID}>✦ Diseño personalizado (DTF)</option>
        </select>
        {isCustom && (
          <input
            value={customName}
            onChange={e => setCustomName(e.target.value)}
            maxLength={120}
            aria-label="Descripción del diseño personalizado"
            placeholder="Ej: Logo empresa frente + espalda"
            className="w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
        )}

        <label className="block text-xs font-semibold text-mocha">Color</label>
        <div className="flex flex-wrap gap-2">
          {COLOR_NAMES.map(c => (
            <button
              key={c}
              onClick={() => setColor(c)}
              aria-pressed={color === c}
              title={c}
              className={`w-9 h-9 min-w-[44px] min-h-[44px] rounded-full border-2 transition-all ${
                color === c ? 'border-brand scale-110' : 'border-border'
              }`}
              style={{ backgroundColor: SHIRT_COLORS[c].hex }}
            />
          ))}
        </div>

        <label className="block text-xs font-semibold text-mocha">Tela</label>
        <FabricPicker value={fabric} onChange={setFabric} />

        <label className="block text-xs font-semibold text-mocha">Talla y cantidad</label>
        <div className="flex gap-2">
          <div className="flex gap-1">
            {ALL_SIZES.map(s => (
              <button
                key={s}
                onClick={() => setSize(s)}
                aria-pressed={size === s}
                className={`min-w-[44px] min-h-[44px] px-2 rounded-xl text-sm font-bold border transition-colors ${
                  size === s ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <input
            type="number"
            min={1}
            value={qty}
            onChange={e => setQty(Math.max(1, Number(e.target.value) || 1))}
            className="flex-1 min-w-0 w-16 min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
            aria-label="Cantidad"
          />
        </div>

        <label className="block text-xs font-semibold text-mocha" htmlFor="sale-price">Precio por unidad (COP)</label>
        <input
          id="sale-price"
          value={unitPrice}
          onChange={e => setUnitPrice(e.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          className="w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
        />

        <label className="block text-xs font-semibold text-mocha" htmlFor="sale-payment">Medio de pago</label>
        <select
          id="sale-payment"
          value={payment}
          onChange={e => setPayment(e.target.value)}
          className="w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
        >
          {PAYMENTS.map(p => <option key={p} value={p}>{p}</option>)}
        </select>

        <div className="grid grid-cols-1 gap-2">
          <div>
            <label className="block text-xs font-semibold text-mocha" htmlFor="sale-date">Fecha</label>
            <input
              id="sale-date"
              type="date"
              max={todayIso()}
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-mocha" htmlFor="sale-note">Nota (opcional)</label>
            <input
              id="sale-note"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder='Ej: pedido de WhatsApp de Carlos'
              className="w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
          </div>
        </div>

        {isCustom ? (
          <p className="text-xs text-mocha">Diseño personalizado: se estampa por pedido, no descuenta inventario.</p>
        ) : stock === null ? (
          <p className="text-xs text-mocha">Consultando inventario…</p>
        ) : qty > stockNow ? (
          <p className="text-xs rounded-xl px-3 py-2 bg-linen border border-peach text-espresso flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
            {stockNow === 0
              ? `No hay ${color} talla ${size} (${fabric.toLowerCase()}) en inventario. La venta se registra igual (pedido por estampar) y no se descuenta stock.`
              : `Solo hay ${stockNow} en inventario: se descontarán ${stockNow} y ${qty - stockNow} quedan por estampar.`}
          </p>
        ) : (
          <p className="text-xs text-mocha">
            En stock: <strong>{stockNow}</strong> · quedarán {stockNow - qty}
          </p>
        )}

        <button
          onClick={submit}
          disabled={saving || (!product && !isCustom)}
          className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-brand text-white rounded-xl font-bold hover:bg-brand-light transition-colors disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          Registrar venta · {formatCop(total)}
        </button>

        {success && (
          <p className="text-sm text-olive bg-olive/10 border border-olive/30 rounded-xl px-3 py-2">{success}</p>
        )}
        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            {error} — lo que escribiste sigue intacto, intenta de nuevo.
          </p>
        )}
      </div>

      {/* Recent sales */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Últimas ventas</p>
          <button
            onClick={downloadCsvFile}
            disabled={!sales || sales.length === 0}
            className="flex items-center gap-1.5 text-xs font-bold text-brand hover:text-brand-light disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" /> Descargar ventas (Excel)
          </button>
        </div>
        {loadError && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{loadError}</p>
        )}
        {!sales && !loadError && (
          <p className="text-sm text-mocha flex items-center gap-2 py-4">
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando ventas…
          </p>
        )}
        {sales && sales.filter(s => !s.voided).length === 0 && (
          <p className="text-sm text-mocha py-4">Todavía no hay ventas registradas.</p>
        )}
        {sales && sales.filter(s => !s.voided).map(s => (
          <div key={s.id} className="rounded-xl border border-border bg-white p-3 flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate">
                {s.qty} × {s.product_name}{s.fabric ? ` · ${s.fabric}` : ''} · {s.color} · talla {s.size}
              </p>
              <p className="text-xs text-mocha mt-0.5">
                {s.channel === 'tienda' ? 'Tienda física' : 'Web / WhatsApp'} · {s.payment} · {fmtDateTime(s.sold_at)}
              </p>
              {s.note && <p className="text-xs italic text-mocha mt-0.5">“{s.note}”</p>}
            </div>
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <span className="text-sm font-bold">{formatCop(s.qty * s.unit_price_cop)}</span>
              {voidArm === s.id ? (
                <div className="flex gap-1">
                  <button
                    onClick={() => doVoid(s.id)}
                    className="text-[11px] font-bold rounded-full px-2.5 py-1 bg-red-600 text-white"
                  >
                    Confirmar
                  </button>
                  <button
                    onClick={() => setVoidArm(null)}
                    className="text-[11px] font-bold rounded-full px-2.5 py-1 bg-sand text-mocha"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setVoidArm(s.id)}
                  className="flex items-center gap-1 text-[11px] font-bold rounded-full px-2.5 py-1 bg-linen text-brand border border-peach hover:bg-peach/50"
                >
                  <Undo2 className="w-3 h-3" /> Anular
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
