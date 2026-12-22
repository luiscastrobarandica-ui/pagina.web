import { useEffect, useState } from 'react';
import { Ruler, Check, AlertTriangle, Loader2, Undo2, Download, Minus, Plus } from 'lucide-react';
import { useSettings } from '../../settings';
import { fetchDtfSales, fetchDtfSalesSince, registerDtfSale, setDtfSaleVoided } from '../../lib/dtfSalesApi';
import type { DtfSale } from '../../lib/dtfSalesApi';
import { friendlyError } from '../../lib/adminApi';
import { formatCop, downloadCsv, todayIso } from '../../lib/format';

const PAYMENTS = ['Efectivo', 'Nequi', 'Llave Bre-B', 'Transferencia', 'Tarjeta', 'Otro'];
const inputCls =
  'w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40';

const fmtM = (m: number) => `${m.toLocaleString('es-CO', { maximumFractionDigits: 2 })} m`;
function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bogota' });
}

/** Registro de ventas de DTF por metro: cliente, metros, montaje y precio. */
export default function DtfSalesPanel() {
  const { dtfMeterPrice } = useSettings();
  const [customer, setCustomer] = useState('');
  const [metersText, setMetersText] = useState('1');
  const [mounting, setMounting] = useState(false);
  const [price, setPrice] = useState('');
  const [priceTouched, setPriceTouched] = useState(false);
  const [payment, setPayment] = useState('Efectivo');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [list, setList] = useState<DtfSale[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [voidArm, setVoidArm] = useState<string | null>(null);

  const meters = Math.round(Number(metersText.replace(',', '.')) * 100) / 100;
  const validMeters = Number.isFinite(meters) && meters > 0 && meters <= 1000;

  // Suggested price = meters × price per meter (until the owner types their own)
  useEffect(() => {
    if (!priceTouched) setPrice(validMeters && dtfMeterPrice > 0 ? String(Math.round(meters * dtfMeterPrice)) : '');
  }, [meters, validMeters, dtfMeterPrice, priceTouched]);

  const load = () => {
    setLoadError(null);
    fetchDtfSales()
      .then(setList)
      .catch(e => {
        setList([]);
        setLoadError(friendlyError(e, 'No se pudieron cargar las ventas de DTF.'));
      });
  };
  useEffect(load, []);

  const step = (d: number) => {
    const next = Math.max(0.5, Math.round(((validMeters ? meters : 0) + d) * 2) / 2);
    setMetersText(String(next).replace('.', ','));
  };

  const submit = async () => {
    if (saving) return;
    if (!customer.trim()) return setError('Escribe el nombre del cliente.');
    if (!validMeters) return setError('Escribe los metros vendidos (por ejemplo 2,5).');
    if (price === '' || Number(price) < 0) return setError('Escribe el precio de la venta.');
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await registerDtfSale({
        customerName: customer,
        meters,
        mounting,
        priceCop: Number(price),
        payment,
        note,
        soldAt: date === todayIso() ? new Date().toISOString() : new Date(`${date}T12:00:00-05:00`).toISOString(),
      });
      setSuccess(`Venta registrada: ${fmtM(meters)} de DTF ${mounting ? 'con' : 'sin'} montaje para ${customer.trim()} (${formatCop(Number(price))} COP).`);
      setCustomer('');
      setMetersText('1');
      setMounting(false);
      setPriceTouched(false);
      setNote('');
      load();
    } catch (e) {
      setError(friendlyError(e, 'No se pudo registrar la venta de DTF.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleVoid = async (s: DtfSale) => {
    try {
      await setDtfSaleVoided(s.id, !s.voided);
      setSuccess(s.voided ? 'Venta de DTF restaurada.' : 'Venta de DTF anulada.');
      load();
    } catch (e) {
      setError(friendlyError(e, 'No se pudo cambiar la venta.'));
    } finally {
      setVoidArm(null);
    }
  };

  const exportCsv = async () => {
    let all = (list ?? []).filter(s => !s.voided);
    try {
      all = await fetchDtfSalesSince(null);
    } catch {
      /* keep visible list */
    }
    const rows: (string | number)[][] = [['Fecha', 'Hora', 'Cliente', 'Metros', 'Montaje', 'Precio', 'Medio de pago', 'Nota']];
    for (const s of all) {
      const d = new Date(s.sold_at);
      rows.push([
        d.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' }),
        d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' }),
        s.customer_name,
        String(s.meters).replace('.', ','),
        s.mounting ? 'Sí' : 'No',
        s.price_cop,
        s.payment,
        s.note ?? '',
      ]);
    }
    downloadCsv(`romstil-dtf-por-metro-${todayIso()}.csv`, rows);
  };

  const active = (list ?? []).filter(s => !s.voided);
  const totalM = active.reduce((n, s) => n + s.meters, 0);
  const totalCop = active.reduce((n, s) => n + s.price_cop, 0);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-bone p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          <Ruler className="w-3.5 h-3.5" /> Registrar venta de DTF por metro
        </p>

        <label className="block text-xs font-semibold text-mocha" htmlFor="dtf-sale-customer">Nombre del cliente</label>
        <input
          id="dtf-sale-customer"
          className={inputCls}
          value={customer}
          maxLength={80}
          placeholder="Ej: Juan Pérez o Estampados El Muelle"
          onChange={e => setCustomer(e.target.value)}
        />

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-mocha" htmlFor="dtf-sale-meters">Metros vendidos</label>
            <div className="flex items-center rounded-xl border border-border bg-white">
              <button onClick={() => step(-0.5)} className="p-3 text-mocha hover:text-brand" aria-label="Restar medio metro">
                <Minus className="w-4 h-4" />
              </button>
              <input
                id="dtf-sale-meters"
                className="w-full min-w-0 min-h-[44px] bg-transparent text-center text-base font-bold focus:outline-none"
                inputMode="decimal"
                value={metersText}
                onChange={e => setMetersText(e.target.value.replace(/[^\d.,]/g, ''))}
              />
              <button onClick={() => step(0.5)} className="p-3 text-mocha hover:text-brand" aria-label="Sumar medio metro">
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-mocha">¿Con montaje?</span>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="¿Con montaje?">
              {[false, true].map(v => (
                <button
                  key={String(v)}
                  onClick={() => setMounting(v)}
                  aria-pressed={mounting === v}
                  className={`min-h-[46px] rounded-xl text-sm font-bold border-2 transition-colors ${
                    mounting === v ? 'bg-brand text-white border-brand' : 'bg-white text-espresso border-border hover:border-brand'
                  }`}
                >
                  {v ? 'Sí' : 'No'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-mocha -mt-1">Montaje = nosotros planchamos el DTF en la prenda.</p>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-mocha" htmlFor="dtf-sale-price">Precio total (COP)</label>
            <input
              id="dtf-sale-price"
              className={`${inputCls} mt-auto`}
              inputMode="numeric"
              value={price}
              placeholder="0"
              onChange={e => {
                setPriceTouched(true);
                setPrice(e.target.value.replace(/\D/g, ''));
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-mocha" htmlFor="dtf-sale-date">Fecha</label>
            <input id="dtf-sale-date" type="date" className={`${inputCls} mt-auto`} value={date} max={todayIso()} onChange={e => setDate(e.target.value)} />
          </div>
        </div>
        <p className="text-[11px] text-mocha -mt-1">
          {dtfMeterPrice > 0 ? (
            <>
              Sugerido: {validMeters ? fmtM(meters) : '—'} × {formatCop(dtfMeterPrice)}
              {mounting && ' (suma el valor del montaje si lo cobras aparte)'}.{' '}
              {priceTouched && (
                <button className="font-semibold text-brand underline" onClick={() => setPriceTouched(false)}>
                  Usar precio sugerido
                </button>
              )}
            </>
          ) : (
            'Escribe el precio cobrado. Si pones el precio por metro en Ajustes, se calcula solo.'
          )}
        </p>

        <label className="block text-xs font-semibold text-mocha" htmlFor="dtf-sale-pay">Medio de pago</label>
        <select id="dtf-sale-pay" className={inputCls} value={payment} onChange={e => setPayment(e.target.value)}>
          {PAYMENTS.map(p => (
            <option key={p}>{p}</option>
          ))}
        </select>

        <label className="block text-xs font-semibold text-mocha" htmlFor="dtf-sale-note">Nota (opcional)</label>
        <input id="dtf-sale-note" className={inputCls} value={note} maxLength={300} placeholder="Ej: logos para 20 camisetas" onChange={e => setNote(e.target.value)} />

        {error && (
          <p className="flex items-start gap-1.5 text-sm text-red-600">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
          </p>
        )}
        {success && (
          <p className="flex items-start gap-1.5 text-sm text-olive">
            <Check className="w-4 h-4 mt-0.5 shrink-0" /> {success}
          </p>
        )}
        <button
          onClick={submit}
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-espresso text-bone py-3.5 font-bold hover:bg-brand transition-colors disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          Registrar venta de DTF{price ? ` · ${formatCop(Number(price))}` : ''}
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Últimas ventas de DTF</p>
          <button
            onClick={exportCsv}
            disabled={!list || list.length === 0}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-espresso hover:text-brand disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" /> Descargar Excel
          </button>
        </div>
        {active.length > 0 && (
          <p className="text-xs text-mocha">
            En esta lista: <strong className="text-espresso">{fmtM(totalM)}</strong> · <strong className="text-espresso">{formatCop(totalCop)} COP</strong>
          </p>
        )}
        {loadError && <p className="text-sm text-red-600">{loadError}</p>}
        {list === null ? (
          <p className="text-sm text-mocha flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
          </p>
        ) : list.length === 0 && !loadError ? (
          <p className="text-sm text-mocha">Aún no hay ventas de DTF registradas.</p>
        ) : (
          <ul className="space-y-2">
            {list.map(s => (
              <li key={s.id} className={`rounded-xl border border-border bg-white p-3 text-sm ${s.voided ? 'opacity-50' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-espresso truncate">{s.customer_name}</p>
                    <p className="text-mocha">
                      {fmtM(s.meters)} · {s.mounting ? 'con montaje' : 'sin montaje'} · {s.payment}
                    </p>
                    <p className="text-[11px] text-mocha">
                      {fmtDateTime(s.sold_at)}
                      {s.note ? ` · ${s.note}` : ''}
                      {s.voided ? ' · ANULADA' : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`font-bold ${s.voided ? 'line-through' : 'text-espresso'}`}>{formatCop(s.price_cop)}</p>
                    {voidArm === s.id ? (
                      <button onClick={() => toggleVoid(s)} className="mt-1 text-xs font-bold text-red-600">
                        ¿{s.voided ? 'Restaurar' : 'Anular'}? Sí
                      </button>
                    ) : (
                      <button
                        onClick={() => setVoidArm(s.id)}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-mocha hover:text-red-600"
                      >
                        <Undo2 className="w-3 h-3" /> {s.voided ? 'Restaurar' : 'Anular'}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
