import { useEffect, useMemo, useState } from 'react';
import { BarChart3, AlertTriangle, Coins, Shirt, Receipt, Store, ShoppingCart } from 'lucide-react';
import type { Product } from '../../data';
import { fetchAllSales, friendlyError } from '../../lib/adminApi';
import type { SaleRow } from '../../lib/adminApi';
import { formatCop } from '../../lib/format';

type Period = 'hoy' | 'semana' | 'mes' | 'todo';

const PERIODS: { id: Period; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Esta semana' },
  { id: 'mes', label: 'Este mes' },
  { id: 'todo', label: 'Todo' },
];

/** Start of the current period in Bogotá time, as a UTC instant (ISO string). */
function periodStart(period: Period): string | null {
  const nowParts = new Date().toLocaleString('en-CA', { timeZone: 'America/Bogota', hour12: false }).split(', ');
  const [y, m, d] = nowParts[0].split('-').map(Number);
  if (period === 'hoy') return new Date(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T00:00:00-05:00`).toISOString();
  if (period === 'mes') return new Date(`${y}-${String(m).padStart(2, '0')}-01T00:00:00-05:00`).toISOString();
  if (period === 'semana') {
    const now = new Date(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T12:00:00-05:00`);
    const day = now.getUTCDay(); // 0 sun .. 6 sat; Monday-start
    const diff = day === 0 ? 6 : day - 1;
    now.setUTCDate(now.getUTCDate() - diff);
    // Monday at 00:00 Bogotá time (not noon)
    const monday = now.toISOString().slice(0, 10);
    return new Date(`${monday}T00:00:00-05:00`).toISOString();
  }
  return null;
}

interface SummaryTabProps {
  products: Product[];
  configured: boolean;
}

function BarRow({ label, value, max, suffix }: { label: string; value: number; max: number; suffix?: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-xs">
        <span className="truncate text-espresso font-medium">{label}</span>
        <span className="text-mocha shrink-0 ml-2">{suffix ?? value}</span>
      </div>
      <div className="h-2 rounded-full bg-sand overflow-hidden">
        <div className="h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function SummaryTab({ configured }: SummaryTabProps) {
  const [period, setPeriod] = useState<Period>('mes');
  const [sales, setSales] = useState<SaleRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return;
    fetchAllSales()
      .then(setSales)
      .catch(e => setError(friendlyError(e)));
  }, [configured]);

  const filtered = useMemo(() => {
    if (!sales) return [];
    const start = periodStart(period);
    const startMs = start ? Date.parse(start) : null;
    return sales.filter(s => !s.voided && (startMs == null || Date.parse(s.sold_at) >= startMs));
  }, [sales, period]);

  const totals = useMemo(() => {
    const cop = filtered.reduce((a, s) => a + s.qty * s.unit_price_cop, 0);
    const units = filtered.reduce((a, s) => a + s.qty, 0);
    return { cop, units, count: filtered.length };
  }, [filtered]);

  const byChannel = useMemo(() => {
    const map = { tienda: { cop: 0, units: 0 }, web: { cop: 0, units: 0 } };
    for (const s of filtered) {
      map[s.channel].cop += s.qty * s.unit_price_cop;
      map[s.channel].units += s.qty;
    }
    return map;
  }, [filtered]);

  const topProducts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of filtered) map.set(s.product_name, (map.get(s.product_name) ?? 0) + s.qty);
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [filtered]);

  const byPayment = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of filtered) map.set(s.payment, (map.get(s.payment) ?? 0) + s.qty * s.unit_price_cop);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const byColor = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of filtered) map.set(s.color, (map.get(s.color) ?? 0) + s.qty);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const bySize = useMemo(() => {
    const order = ['S', 'M', 'L', 'XL'];
    const map = new Map<string, number>();
    for (const s of filtered) map.set(s.size, (map.get(s.size) ?? 0) + s.qty);
    return order.filter(o => map.has(o)).map(o => [o, map.get(o)!] as [string, number]);
  }, [filtered]);

  if (!configured) {
    return (
      <div className="p-6 text-center text-sm text-mocha">
        <AlertTriangle className="w-8 h-8 text-brand mx-auto mb-2" />
        Este módulo necesita la base de datos conectada. Cuando Supabase esté vinculado al proyecto, el resumen aparecerá aquí.
      </div>
    );
  }

  if (error) {
    return <p className="p-5 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl mx-5 my-5">{error}</p>;
  }

  if (!sales) {
    return (
      <p className="p-5 text-sm text-mocha flex items-center gap-2">
        Calculando resumen… (cargando ventas)
      </p>
    );
  }

  return (
    <div className="p-5 space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha mb-2">Periodo</p>
        <div className="grid grid-cols-4 gap-1.5">
          {PERIODS.map(p => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              aria-pressed={period === p.id}
              className={`min-h-[44px] rounded-xl text-xs font-bold border transition-colors ${
                period === p.id ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-espresso text-bone p-5 text-center">
        <p className="text-xs uppercase tracking-widest text-peach font-semibold">Total vendido</p>
        <p className="font-display text-4xl font-bold mt-1">{formatCop(totals.cop)}</p>
        <div className="flex justify-center gap-6 mt-3 text-sm text-bone/70">
          <span className="flex items-center gap-1.5"><Shirt className="w-4 h-4" /> {totals.units} camisetas</span>
          <span className="flex items-center gap-1.5"><Receipt className="w-4 h-4" /> {totals.count} ventas</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border bg-white p-4">
          <p className="text-xs font-semibold text-mocha flex items-center gap-1.5"><Store className="w-3.5 h-3.5" /> Tienda física</p>
          <p className="font-display text-xl font-bold mt-1">{formatCop(byChannel.tienda.cop)}</p>
          <p className="text-xs text-mocha">
            {byChannel.tienda.units} und · {totals.cop > 0 ? Math.round((byChannel.tienda.cop / totals.cop) * 100) : 0}%
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-white p-4">
          <p className="text-xs font-semibold text-mocha flex items-center gap-1.5"><ShoppingCart className="w-3.5 h-3.5" /> Web / WhatsApp</p>
          <p className="font-display text-xl font-bold mt-1">{formatCop(byChannel.web.cop)}</p>
          <p className="text-xs text-mocha">
            {byChannel.web.units} und · {totals.cop > 0 ? Math.round((byChannel.web.cop / totals.cop) * 100) : 0}%
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-white p-4 space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5" /> Lo más vendido
        </p>
        {topProducts.length === 0 && <p className="text-sm text-mocha">Sin ventas en este periodo.</p>}
        {topProducts.map(([name, units], i) => (
          <BarRow key={name} label={`${i + 1}. ${name}`} value={units} max={topProducts[0][1]} suffix={`${units} und`} />
        ))}

        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5 pt-2">
          <Coins className="w-3.5 h-3.5" /> Por medio de pago
        </p>
        {byPayment.map(([payment, cop]) => (
          <BarRow key={payment} label={payment} value={cop} max={byPayment[0][1]} suffix={formatCop(cop)} />
        ))}

        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5 pt-2">Por color</p>
        {byColor.map(([color, units]) => (
          <BarRow key={color} label={color} value={units} max={byColor[0][1]} suffix={`${units} und`} />
        ))}

        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5 pt-2">Por talla</p>
        {bySize.map(([size, units]) => (
          <BarRow key={size} label={`Talla ${size}`} value={units} max={bySize[0][1]} suffix={`${units} und`} />
        ))}
      </div>
    </div>
  );
}
