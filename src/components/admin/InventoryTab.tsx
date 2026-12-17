import { useCallback, useEffect, useMemo, useState } from 'react';
import { Boxes, Download, AlertTriangle, Loader2, Minus, Plus } from 'lucide-react';
import type { Fabric, Product } from '../../data';
import { ALL_SIZES, FABRICS, SHIRT_COLORS } from '../../data';
import FabricPicker from '../FabricPicker';
import { fetchStock, upsertStock, ensureCatalogSynced, friendlyError } from '../../lib/adminApi';
import type { StockRow } from '../../lib/adminApi';
import { downloadCsv, todayIso } from '../../lib/format';

const COLOR_NAMES = Object.keys(SHIRT_COLORS) as (keyof typeof SHIRT_COLORS)[];

interface InventoryTabProps {
  products: Product[];
  configured: boolean;
}

type Matrix = Record<string, Record<string, number>>; // productId -> `${color}|${size}|${fabric}` -> qty

const key = (color: string, size: string, fabric: string) => `${color}|${size}|${fabric}`;

export default function InventoryTab({ products, configured }: InventoryTabProps) {
  const [stockRows, setStockRows] = useState<StockRow[] | null>(null);
  const [matrix, setMatrix] = useState<Matrix>({});
  const [selected, setSelected] = useState<string>('');
  const [fabric, setFabric] = useState<Fabric>('Polialgodón');
  const [error, setError] = useState<string | null>(null);
  const [savingCell, setSavingCell] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!configured) return;
    try {
      setError(null);
      await ensureCatalogSynced(products);
      const rows = await fetchStock();
      setStockRows(rows);
      const m: Matrix = {};
      for (const r of rows) {
        m[r.product_id] = m[r.product_id] ?? {};
        m[r.product_id][key(r.color, r.size, r.fabric || 'Polialgodón')] = r.qty;
      }
      setMatrix(m);
      setSelected(prev => prev || products[0]?.id || '');
    } catch (e) {
      setError(friendlyError(e));
      setStockRows(prev => prev ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured, products.map(p => p.id).join(',')]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured, products.map(p => p.id).join(',')]);

  const totals = useMemo(() => {
    const ids = new Set(products.map(p => p.id));
    const all = Object.entries(matrix).filter(([id]) => ids.has(id)).flatMap(([, m]) => Object.values(m));
    const total = all.reduce((a, b) => a + b, 0);
    const low = all.filter(q => q >= 1 && q <= 2).length;
    return { total, low };
  }, [matrix, products]);

  const lowItems = useMemo(() => {
    const items: { product: Product; color: string; size: string; fabric: Fabric; qty: number }[] = [];
    for (const p of products) {
      const m = matrix[p.id];
      if (!m) continue;
      for (const f of FABRICS) {
        for (const color of COLOR_NAMES) {
          for (const size of ALL_SIZES) {
            const q = m[key(color, size, f)] ?? 0;
            if (q >= 1 && q <= 2) items.push({ product: p, color, size, fabric: f, qty: q });
          }
        }
      }
    }
    return items;
  }, [matrix, products]);

  const setCell = async (product: Product, color: string, size: string, value: number) => {
    const qty = Math.max(0, value);
    const k = key(color, size, fabric);
    setMatrix(prev => ({
      ...prev,
      [product.id]: { ...prev[product.id], [k]: qty },
    }));
    setSavingCell(k);
    try {
      await upsertStock(product.id, color, size as StockRow['size'], fabric, qty);
      setError(null);
    } catch (e) {
      setError(friendlyError(e, 'No se pudo guardar el stock.'));
      load();
    } finally {
      setSavingCell(null);
    }
  };

  const downloadCsvFile = () => {
    const rows: (string | number)[][] = [['Diseño', 'Tela', 'Color', 'S', 'M', 'L', 'XL', 'Total']];
    for (const p of products) {
      for (const f of FABRICS) {
        for (const color of COLOR_NAMES) {
          const counts = ALL_SIZES.map(s => matrix[p.id]?.[key(color, s, f)] ?? 0);
          rows.push([p.name, f, color, ...counts, counts.reduce((a, b) => a + b, 0)]);
        }
      }
    }
    downloadCsv(`romstil-inventario-${todayIso()}.csv`, rows);
  };

  if (!configured) {
    return (
      <div className="p-6 text-center text-sm text-mocha">
        <AlertTriangle className="w-8 h-8 text-brand mx-auto mb-2" />
        Este módulo necesita la base de datos conectada. Cuando Supabase esté vinculado al proyecto, el inventario aparecerá aquí.
      </div>
    );
  }

  const current = products.find(p => p.id === selected) ?? products[0];

  if (stockRows === null) {
    return (
      <p className="p-5 text-sm text-mocha flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando inventario…
      </p>
    );
  }

  return (
    <div className="p-5 space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border bg-bone p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Camisetas estampadas en stock</p>
          <p className="font-display text-3xl font-bold text-espresso mt-1">{totals.total}</p>
        </div>
        <div className="rounded-2xl border border-border bg-bone p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Por agotarse</p>
          <p className={`font-display text-3xl font-bold mt-1 ${totals.low > 0 ? 'text-brand' : 'text-espresso'}`}>{totals.low}</p>
        </div>
      </div>

      {lowItems.length > 0 && (
        <div className="rounded-2xl border border-peach bg-linen p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-brand mb-2">Reponer pronto</p>
          <ul className="text-sm space-y-1">
            {lowItems.slice(0, 6).map(i => (
              <li key={`${i.product.id}-${i.color}-${i.size}-${i.fabric}`}>
                {i.product.name} · {i.fabric} · {i.color} · {i.size}: <strong>quedan {i.qty}</strong>
              </li>
            ))}
            {lowItems.length > 6 && <li className="text-mocha">y {lowItems.length - 6} más…</li>}
          </ul>
        </div>
      )}

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha mb-2">Diseño</p>
        <div className="flex flex-wrap gap-2">
          {products.map(p => {
            const t = Object.entries(matrix[p.id] ?? {}).reduce((a, [, q]) => a + q, 0);
            return (
              <button
                key={p.id}
                onClick={() => setSelected(p.id)}
                aria-pressed={selected === p.id}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border transition-colors ${
                  selected === p.id ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border hover:border-brand'
                }`}
              >
                {p.name} ({t})
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha mb-2">Tela</p>
        <FabricPicker value={fabric} onChange={setFabric} />
      </div>

      {current && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-bone border-b border-border">
                <th className="text-left px-3 py-2 font-semibold text-mocha text-xs uppercase">Color</th>
                {ALL_SIZES.map(s => (
                  <th key={s} className="px-2 py-2 font-semibold text-mocha text-xs uppercase">{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COLOR_NAMES.map(color => (
                <tr key={color} className="border-b border-border last:border-0">
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-full border border-border shrink-0" style={{ backgroundColor: SHIRT_COLORS[color].hex }} />
                      <span className="truncate text-xs">{color}</span>
                    </span>
                  </td>
                  {ALL_SIZES.map(size => {
                    const k = key(color, size, fabric);
                    const q = matrix[current.id]?.[k] ?? 0;
                    return (
                      <td key={size} className="px-2 py-2">
                        <div className={`flex items-center justify-between gap-1 rounded-lg border px-1 ${
                          q >= 1 && q <= 2 ? 'border-brand bg-linen' : q === 0 ? 'border-border bg-bone/50 opacity-60' : 'border-border'
                        }`}>
                          <button
                            onClick={() => setCell(current, color, size, q - 1)}
                            disabled={q === 0}
                            aria-label={`Restar una: ${current.name}, ${fabric}, ${color}, talla ${size}`}
                            className="w-7 h-7 grid place-items-center rounded text-mocha hover:text-brand disabled:opacity-30"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-bold">{q}</span>
                          <button
                            onClick={() => setCell(current, color, size, q + 1)}
                            aria-label={`Sumar una: ${current.name}, ${fabric}, ${color}, talla ${size}`}
                            className="w-7 h-7 grid place-items-center rounded text-mocha hover:text-brand"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-mocha flex items-start gap-1.5">
        <Boxes className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        Cuando llegue mercancía, súmala aquí. Las ventas se descuentan solas.
        {savingCell && <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" />}
      </p>

      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>
      )}

      <button
        onClick={downloadCsvFile}
        className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-espresso text-bone rounded-xl font-bold hover:bg-brand transition-colors"
      >
        <Download className="w-4 h-4" /> Descargar inventario (Excel)
      </button>
    </div>
  );
}
