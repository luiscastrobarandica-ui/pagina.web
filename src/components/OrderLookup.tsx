import { useEffect, useState } from 'react';
import { PackageSearch, Loader2, Check, XCircle } from 'lucide-react';
import { lookupOrder, STAGES, type OrderStatusResult } from '../lib/ordersApi';

function codeFromHash(): string {
  const m = /#pedido=([A-Za-z0-9-]+)/.exec(location.hash);
  return m ? decodeURIComponent(m[1]).toUpperCase() : '';
}

function fmt(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota',
  });
}

/** El cliente escribe su código (RS-XXXXXX) y ve en qué va su pedido. */
export default function OrderLookup() {
  const [code, setCode] = useState(codeFromHash);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<OrderStatusResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const search = async (raw = code) => {
    const c = raw.trim().toUpperCase();
    if (!/^RS-[A-Z0-9]{4,10}$/.test(c)) {
      setResult(null);
      setMessage('Escribe el código tal como aparece en tu pedido, por ejemplo RS-4F7K2A.');
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const r = await lookupOrder(c);
      setResult(r);
      if (!r) setMessage('No encontramos ese código. Revísalo o escríbenos por WhatsApp.');
    } catch {
      setResult(null);
      setMessage('No pudimos consultar ahora. Intenta de nuevo en un momento.');
    } finally {
      setLoading(false);
    }
  };

  // Enlace directo desde el mensaje de WhatsApp: …#pedido=RS-XXXXXX
  useEffect(() => {
    const open = () => {
      const c = codeFromHash();
      if (!c) return;
      setCode(c);
      search(c);
      document.getElementById('pedido')?.scrollIntoView({ behavior: 'smooth' });
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stageIdx = result ? STAGES.findIndex(s => s.id === result.stage) : -1;

  return (
    <section id="pedido" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 scroll-mt-28">
      <div className="rounded-3xl border border-border bg-white p-5 sm:p-8 shadow-card">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand mb-1 flex items-center gap-2">
          <PackageSearch className="w-4 h-4" /> Mi pedido
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mb-2">¿En qué va tu pedido?</h2>
        <p className="text-sm text-mocha mb-4">Escribe el código que aparece en tu mensaje de WhatsApp.</p>

        <form
          className="flex gap-2"
          onSubmit={e => {
            e.preventDefault();
            search();
          }}
        >
          <input
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase())}
            placeholder="RS-4F7K2A"
            aria-label="Código del pedido"
            autoCapitalize="characters"
            className="flex-1 min-w-0 min-h-[48px] rounded-xl border border-border bg-bone px-4 text-base font-semibold tracking-wider focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
          <button
            type="submit"
            disabled={loading}
            className="shrink-0 min-h-[48px] px-5 rounded-xl bg-espresso text-bone font-bold hover:bg-brand transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />} Consultar
          </button>
        </form>

        {message && <p className="mt-3 text-sm text-mocha">{message}</p>}

        {result && result.status === 'cancelado' && (
          <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-red-600">
            <XCircle className="w-4 h-4" /> El pedido {result.code} fue cancelado. Escríbenos por WhatsApp si tienes dudas.
          </p>
        )}

        {result && result.status !== 'cancelado' && (
          <div className="mt-5">
            <ol className="grid grid-cols-5 gap-1" aria-label={`Estado del pedido ${result.code}`}>
              {STAGES.map((s, i) => {
                const done = i <= stageIdx;
                return (
                  <li key={s.id} className="flex flex-col items-center text-center gap-1">
                    <span
                      className={`w-8 h-8 rounded-full grid place-items-center text-xs font-bold border-2 ${
                        done ? 'bg-brand border-brand text-white' : 'bg-white border-border text-mocha'
                      }`}
                      aria-current={i === stageIdx ? 'step' : undefined}
                    >
                      {done ? <Check className="w-4 h-4" /> : i + 1}
                    </span>
                    <span className={`text-[10px] sm:text-xs leading-tight ${i === stageIdx ? 'font-bold text-espresso' : 'text-mocha'}`}>
                      {s.label}
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-sm text-espresso">
              <strong>{result.code}:</strong> {STAGES[Math.max(0, stageIdx)].hint}
            </p>
            <p className="text-xs text-mocha mt-1">
              Pedido hecho el {fmt(result.created_at)} · última actualización {fmt(result.updated_at)}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
