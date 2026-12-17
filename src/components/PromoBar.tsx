import { useEffect, useState } from 'react';
import { Tag, X, ArrowRight } from 'lucide-react';
import { promoEndsAt, promoLive, useSettings } from '../settings';
import type { StoreSettings } from '../settings';

/** Where the promo button takes the visitor. */
export function promoHref(s: StoreSettings): string {
  if (!s.promoLink) return '#catalogo';
  if (s.promoLink.startsWith('#')) return s.promoLink;
  return `#producto-${s.promoLink}`;
}

export function countdown(endMs: number, now: number): string | null {
  const ms = endMs - now;
  if (ms <= 0) return null;
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (d > 0) return `Termina en ${d} día${d === 1 ? '' : 's'} ${h} h`;
  if (h > 0) return `Termina en ${h} h ${m} min`;
  return `¡Últimos ${Math.max(1, m)} minutos!`;
}

/** Keeps "now" fresh once a minute (for countdowns and expiry). */
export function useNow(intervalMs = 60000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export default function PromoBar() {
  const s = useSettings();
  const now = useNow();
  const key = `romstil_promo_closed_${s.promoTitle}`;
  const [closed, setClosed] = useState(() => {
    try {
      return sessionStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });

  if (!promoLive(s, now) || closed) return null;
  const end = promoEndsAt(s);
  const left = end ? countdown(end, now) : null;

  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="bg-brand text-white text-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-3">
        <Tag className="w-4 h-4 shrink-0" />
        <a href={promoHref(s)} className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 hover:underline underline-offset-2">
          <strong className="font-bold">{s.promoTitle}</strong>
          {s.promoText && <span className="text-white/90">{s.promoText}</span>}
          {left && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">{left}</span>}
          <ArrowRight className="w-3.5 h-3.5 hidden sm:block" />
        </a>
        <button onClick={close} className="p-1 rounded-full hover:bg-white/20 shrink-0" aria-label="Cerrar promoción">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
