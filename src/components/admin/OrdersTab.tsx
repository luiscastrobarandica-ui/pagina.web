import { useCallback, useEffect, useState } from 'react';
import { Inbox, Check, X, Loader2, AlertTriangle, RefreshCw, MessageCircle, Building2, Truck, Store, Undo2 } from 'lucide-react';
import type { Product } from '../../data';
import { ensureCatalogSynced, friendlyError, registerSale } from '../../lib/adminApi';
import { fetchOrders, updateOrder, itemFabric, PAYMENT_LABEL, STAGES } from '../../lib/ordersApi';
import type { OrderRow, OrderStage, OrderStatus } from '../../lib/ordersApi';
import { formatCop } from '../../lib/format';

interface OrdersTabProps {
  products: Product[];
  onPendingChange?: (count: number) => void;
}

const FILTERS: { id: OrderStatus; label: string }[] = [
  { id: 'pendiente', label: 'Pendientes' },
  { id: 'confirmado', label: 'Confirmados' },
  { id: 'cancelado', label: 'Cancelados' },
];

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
}

/** wa.me link to answer the customer directly (Colombian numbers get the 57 prefix). */
function customerWhatsapp(phone: string, code: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('3')) digits = `57${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(`Hola, te escribimos de Romstil sobre tu pedido ${code}.`)}`;
}

export default function OrdersTab({ products, onPendingChange }: OrdersTabProps) {
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [filter, setFilter] = useState<OrderStatus>('pendiente');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelArm, setCancelArm] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchOrders();
      setOrders(rows);
      onPendingChange?.(rows.filter(o => o.status === 'pendiente').length);
    } catch (e) {
      setError(friendlyError(e, 'No se pudieron cargar los pedidos.'));
    } finally {
      setLoading(false);
    }
  }, [onPendingChange]);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  /** Registers every item as a web sale (discounting stock), then marks the order confirmed. Safe to retry. */
  const confirm = async (order: OrderRow) => {
    setBusy(order.id);
    setError(null);
    setNotice(null);
    try {
      await ensureCatalogSynced(products);
      const items = [...order.items];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.saleId) continue; // already registered in an earlier attempt
        const known = it.productId && products.some(p => p.id === it.productId) ? it.productId : null;
        const sale = await registerSale({
          productId: known,
          productName: `${it.name}${it.detail ? ` (${it.detail})` : ''}`.slice(0, 200),
          color: it.color || 'Blanco',
          size: (it.size || 'M') as 'S' | 'M' | 'L' | 'XL',
          fabric: itemFabric(it),
          qty: it.qty,
          unitPriceCop: it.price,
          channel: 'web',
          payment: PAYMENT_LABEL[order.payment] ?? 'Efectivo',
          note: `Pedido ${order.code} · ${order.customer.name}`,
          soldAt: new Date().toISOString(),
        });
        items[i] = { ...it, saleId: sale.id };
        await updateOrder(order.id, { items }); // remember progress so a retry never duplicates
      }
      await updateOrder(order.id, { status: 'confirmado', items });
      setNotice(`Pedido ${order.code} confirmado: ${items.length} ${items.length === 1 ? 'venta registrada' : 'ventas registradas'} e inventario descontado.`);
      await load();
    } catch (e) {
      setError(friendlyError(e, 'No se pudo confirmar el pedido.') + ' Puedes intentarlo de nuevo: no se duplicará.');
      await load();
    } finally {
      setBusy(null);
    }
  };

  const setStatus = async (order: OrderRow, status: OrderStatus) => {
    setBusy(order.id);
    setError(null);
    setNotice(null);
    try {
      await updateOrder(order.id, { status });
      setNotice(status === 'cancelado' ? `Pedido ${order.code} cancelado.` : `Pedido ${order.code} vuelve a pendientes.`);
      await load();
    } catch (e) {
      setError(friendlyError(e, 'No se pudo actualizar el pedido.'));
    } finally {
      setBusy(null);
      setCancelArm(null);
    }
  };

  const setStage = async (order: OrderRow, stage: OrderStage) => {
    setBusy(order.id);
    setError(null);
    setNotice(null);
    try {
      await updateOrder(order.id, { stage });
      setNotice(`Pedido ${order.code}: ${STAGES.find(s => s.id === stage)?.label}. El cliente ya lo ve al consultar su código.`);
      await load();
    } catch (e) {
      setError(friendlyError(e, 'No se pudo actualizar el estado.'));
    } finally {
      setBusy(null);
    }
  };

  const visible = (orders ?? []).filter(o => o.status === filter);
  const counts = (s: OrderStatus) => (orders ?? []).filter(o => o.status === s).length;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs text-mocha leading-relaxed">
          Cada pedido que un cliente envía por WhatsApp desde la web queda aquí. Cuando te pague, pulsa{' '}
          <strong>Confirmar</strong>: se registra como venta web y descuenta el inventario.
        </p>
        <button
          onClick={load}
          disabled={loading}
          className="shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-border bg-white text-xs font-bold text-espresso hover:border-brand disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Actualizar
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1" role="group" aria-label="Filtrar pedidos">
        {FILTERS.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors ${
              filter === f.id ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border hover:border-brand'
            }`}
          >
            {f.label} {orders ? `(${counts(f.id)})` : ''}
          </button>
        ))}
      </div>

      {notice && <p className="text-sm text-olive bg-olive/10 border border-olive/30 rounded-xl px-3 py-2">{notice}</p>}
      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 flex items-start gap-1.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </p>
      )}

      {orders === null && !error && (
        <p className="text-sm text-mocha flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Cargando pedidos…</p>
      )}

      {orders && visible.length === 0 && (
        <div className="text-center py-10 text-mocha">
          <Inbox className="w-8 h-8 mx-auto mb-2 opacity-60" />
          <p className="text-sm">
            {filter === 'pendiente' ? 'No hay pedidos pendientes.' : filter === 'confirmado' ? 'Aún no hay pedidos confirmados.' : 'No hay pedidos cancelados.'}
          </p>
        </div>
      )}

      <ul className="space-y-3">
        {visible.map(o => {
          const c = o.customer;
          const isBusy = busy === o.id;
          const registered = o.items.filter(i => i.saleId).length;
          return (
            <li key={o.id} className="rounded-2xl border border-border bg-white p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display font-bold text-espresso">{o.code}</p>
                  <p className="text-xs text-mocha">{fmtDateTime(o.created_at)}</p>
                </div>
                <div className="text-right">
                  <p className="font-display font-bold text-brand">{formatCop(o.subtotal)}</p>
                  <p className="text-xs text-mocha">{PAYMENT_LABEL[o.payment] ?? o.payment}</p>
                </div>
              </div>

              <div className="text-sm text-espresso space-y-1">
                <p className="font-semibold">{c.name} · {c.phone}</p>
                {c.isCompany && (
                  <p className="text-xs flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-brand" /> {c.company} · NIT {c.nit}
                    {c.billingEmail ? ` · ${c.billingEmail}` : ''}
                  </p>
                )}
                <p className="text-xs flex items-center gap-1.5 text-mocha">
                  {c.pickup ? <Store className="w-3.5 h-3.5" /> : <Truck className="w-3.5 h-3.5" />}
                  {c.pickup ? `Recoge en el taller (${c.city})` : `${c.address}, ${c.city}`}
                </p>
              </div>

              <ul className="text-xs text-espresso divide-y divide-border border-y border-border">
                {o.items.map((it, idx) => (
                  <li key={idx} className="py-1.5 flex justify-between gap-2">
                    <span>
                      {it.qty} × {it.name} <span className="text-mocha">({it.detail})</span>
                      {!it.productId && <span className="ml-1 text-brand font-semibold">DTF</span>}
                    </span>
                    <span className="shrink-0 font-semibold">{formatCop(it.price * it.qty)}</span>
                  </li>
                ))}
              </ul>

              {o.status !== 'cancelado' && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-mocha mb-1">Estado para el cliente</p>
                  <div className="flex flex-wrap gap-1">
                    {STAGES.map(st => (
                      <button
                        key={st.id}
                        onClick={() => setStage(o, st.id)}
                        disabled={isBusy}
                        aria-pressed={(o.stage ?? 'recibido') === st.id}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors disabled:opacity-50 ${
                          (o.stage ?? 'recibido') === st.id ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border hover:border-brand'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {o.status === 'pendiente' && registered > 0 && (
                <p className="text-xs text-mocha">{registered} de {o.items.length} productos ya registrados como venta.</p>
              )}

              <div className="flex flex-wrap gap-2">
                <a
                  href={customerWhatsapp(c.phone, o.code)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl text-xs font-bold bg-[#25D366] text-white hover:brightness-95"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Escribir al cliente
                </a>
                {o.status === 'pendiente' && (
                  <>
                    <button
                      onClick={() => confirm(o)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl text-xs font-bold bg-brand text-white hover:bg-brand-light disabled:opacity-50"
                    >
                      {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Confirmar y registrar venta
                    </button>
                    <button
                      onClick={() => (cancelArm === o.id ? setStatus(o, 'cancelado') : setCancelArm(o.id))}
                      disabled={isBusy}
                      className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl text-xs font-bold border disabled:opacity-50 ${
                        cancelArm === o.id ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-600 border-red-200 hover:border-red-400'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" /> {cancelArm === o.id ? 'Toca otra vez para cancelar' : 'Cancelar'}
                    </button>
                  </>
                )}
                {o.status === 'cancelado' && (
                  <button
                    onClick={() => setStatus(o, 'pendiente')}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl text-xs font-bold border border-border bg-white text-espresso hover:border-brand disabled:opacity-50"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Volver a pendiente
                  </button>
                )}
                {o.status === 'confirmado' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-olive">
                    <Check className="w-3.5 h-3.5" /> Registrado en Ventas
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
