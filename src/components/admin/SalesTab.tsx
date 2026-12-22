import { useEffect, useState } from 'react';
import { ShoppingCart, Store, Download, Check, AlertTriangle, Loader2, Undo2 } from 'lucide-react';
import type { Fabric, Product } from '../../data';
import { ALL_SIZES, SHIRT_COLORS, fabricPrice } from '../../data';
import { useSettings } from '../../settings';
import FabricPicker from '../FabricPicker';
import { fetchAllSales, fetchRecentSales, fetchStock, registerSale, voidSale, ensureCatalogSynced, friendlyError } from '../../lib/adminApi';
import type { SaleRow, StockRow } from '../../lib/adminApi';
import { formatCop, downloadCsv, todayIso } from '../../lib/format';
import DtfSalesPanel from './DtfSalesPanel';
import QuickSale from './QuickSale';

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
  const [mode, setMode] = useState<'camisetas' | 'dtf'>('camisetas');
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

  // Solo se ofrece lo que hay en inventario (unidades > 0)
  const inStock = (stock ?? []).filter(r => r.qty > 0).map(r => ({ ...r, fabric: (r.fabric || 'Polialgodón') as Fabric }));
  const stockProducts = products.filter(p => inStock.some(r => r.product_id === p.id));
  const product = isCustom ? undefined : stockProducts.find(p => p.id === productId);
  const rowsP = product ? inStock.filter(r => r.product_id === product.id) : [];
  const fabricsAvail = [...new Set(rowsP.map(r => r.fabric))] as Fabric[];
  const rowsF = rowsP.filter(r => r.fabric === fabric);
  const colorsAvail = COLOR_NAMES.filter(c => rowsF.some(r => r.color === c));
  const sizesAvail = ALL_SIZES.filter(sz => rowsF.some(r => r.color === color && r.size === sz));
  const qtyOf = (sz: string) => rowsF.find(r => r.color === color && r.size === sz)?.qty ?? 0;

  // Mantener la selección siempre dentro de lo que hay en inventario
  useEffect(() => {
    if (stock === null || isCustom) return;
    if (!product) {
      if (stockProducts[0]) setProductId(stockProducts[0].id);
      return;
    }
    if (!fabricsAvail.includes(fabric)) return setFabric(fabricsAvail[0]);
    if (!colorsAvail.includes(color as never)) return setColor(colorsAvail[0]);
    if (!sizesAvail.includes(size)) return setSize(sizesAvail[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stock, isCustom, product?.id, fabric, color, size, fabricsAvail.join(), colorsAvail.join(), sizesAvail.join(), stockProducts[0]?.id]);

  // Prefill unit price with the product's effective price (custom: base DTF price)
  useEffect(() => {
    if (product) setUnitPrice(String(fabricPrice(effectivePrice(product), fabric, heavyExtra)));
    else if (isCustom) setUnitPrice(String(fabricPrice(75000, fabric, heavyExtra)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, product?.id, fabric]);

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

  const modeToggle = (
    <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-sand/70 p-1" role="tablist" aria-label="Tipo de venta">
      {([
        ['camisetas', 'Camisetas'],
        ['dtf', 'DTF por metro'],
      ] as const).map(([m, label]) => (
        <button
          key={m}
          role="tab"
          aria-selected={mode === m}
          onClick={() => setMode(m)}
          className={`min-h-[44px] rounded-xl text-sm font-bold transition-colors ${mode === m ? 'bg-espresso text-bone shadow-card' : 'text-espresso hover:text-brand'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (mode === 'dtf') {
    return (
      <div className="p-5 space-y-5">
        {modeToggle}
        <DtfSalesPanel />
      </div>
    );
  }

  return (
    <div className="p-5 space-y-5">
      {modeToggle}
      <QuickSale products={products} stock={stock} onSaved={loadSales} />

      {/* Venta detallada: personalizada, otra fecha, precio especial */}
      <details className="rounded-2xl border border-border bg-bone p-4 space-y-3 [&[open]>summary]:mb-3">
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          <ShoppingCart className="w-3.5 h-3.5" /> Otra venta: personalizada, otra fecha o precio especial
        </summary>
        <div className="space-y-3">

        {stock !== null && stockProducts.length === 0 && !isCustom && (
          <p className="text-sm rounded-xl px-3 py-2 bg-linen border border-peach text-espresso">
            No hay camisetas con unidades en inventario. Cárgalas en la pestaña <strong>Inventario</strong> para venderlas aquí.
          </p>
        )}

        <label className="block text-xs font-semibold text-mocha" htmlFor="sale-product">Camiseta</label>
        <select
          id="sale-product"
          value={isCustom ? CUSTOM_ID : product?.id ?? ''}
          onChange={e => setProductId(e.target.value)}
          className="w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
        >
          {stock === null && <option value="">Cargando inventario…</option>}
          {stockProducts.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
          <option value={CUSTOM_ID}>✦ Otra: diseño personalizado (DTF)</option>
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

        {(isCustom || fabricsAvail.length > 1) && (
          <>
            <label className="block text-xs font-semibold text-mocha">Tela</label>
            {isCustom ? (
              <FabricPicker value={fabric} onChange={setFabric} />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {fabricsAvail.map(f => (
                  <button
                    key={f}
                    onClick={() => setFabric(f)}
                    aria-pressed={fabric === f}
                    className={`min-h-[44px] rounded-xl text-sm font-bold border-2 ${fabric === f ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        <label className="block text-xs font-semibold text-mocha">Color{!isCustom && color ? `: ${color}` : ''}</label>
        <div className="flex flex-wrap gap-2">
          {(isCustom ? COLOR_NAMES : colorsAvail).map(c => (
            <button
              key={c}
              onClick={() => setColor(c)}
              aria-pressed={color === c}
              aria-label={c}
              title={c}
              className={`w-9 h-9 min-w-[44px] min-h-[44px] rounded-full border-2 transition-all ${
                color === c ? 'border-brand ring-2 ring-brand/40 scale-110' : 'border-border'
              }`}
              style={{ backgroundColor: SHIRT_COLORS[c].hex }}
            />
          ))}
        </div>

        <label className="block text-xs font-semibold text-mocha">Talla</label>
        <div className="flex flex-wrap gap-2">
          {(isCustom ? ALL_SIZES : sizesAvail).map(sz => (
            <button
              key={sz}
              onClick={() => setSize(sz)}
              aria-pressed={size === sz}
              className={`min-w-[52px] min-h-[44px] px-2 rounded-xl text-sm font-bold border transition-colors ${
                size === sz ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'
              }`}
            >
              {sz}
              {!isCustom && <span className="block text-[10px] font-medium opacity-70 -mt-0.5">{qtyOf(sz)} und</span>}
            </button>
          ))}
        </div>

        <label className="block text-xs font-semibold text-mocha" htmlFor="sale-payment">Medio de pago</label>
        <div id="sale-payment" role="group" aria-label="Medio de pago" className="grid grid-cols-3 gap-2">
          {PAYMENTS.map(pm => (
            <button
              key={pm}
              onClick={() => setPayment(pm)}
              aria-pressed={payment === pm}
              className={`min-h-[44px] rounded-xl text-xs font-bold border-2 px-1 ${payment === pm ? 'bg-brand text-white border-brand' : 'bg-white text-espresso border-border'}`}
            >
              {pm}
            </button>
          ))}
        </div>

        <details className="rounded-xl border border-border bg-white px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-mocha py-1">
            Más opciones: cantidad {qty}, precio {formatCop(Number(unitPrice || 0))}, {channel === 'tienda' ? 'tienda física' : 'web'}, fecha
          </summary>
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-mocha" htmlFor="sale-qty">Cantidad</label>
                <input
                  id="sale-qty"
                  type="number"
                  min={1}
                  value={qty}
                  onChange={e => setQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-w-0 min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-mocha" htmlFor="sale-price">Precio por unidad</label>
                <input
                  id="sale-price"
                  value={unitPrice}
                  onChange={e => setUnitPrice(e.target.value.replace(/\D/g, ''))}
                  inputMode="numeric"
                  className="w-full min-w-0 min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['tienda', 'web'] as const).map(ch => (
                <button
                  key={ch}
                  onClick={() => setChannel(ch)}
                  aria-pressed={channel === ch}
                  className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl text-sm font-bold border-2 ${channel === ch ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'}`}
                >
                  {ch === 'tienda' ? <Store className="w-4 h-4" /> : <ShoppingCart className="w-4 h-4" />}
                  {ch === 'tienda' ? 'Tienda física' : 'Web / WhatsApp'}
                </button>
              ))}
            </div>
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
                placeholder="Ej: pedido de WhatsApp de Carlos"
                className="w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40"
              />
            </div>
          </div>
        </details>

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
      </details>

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
