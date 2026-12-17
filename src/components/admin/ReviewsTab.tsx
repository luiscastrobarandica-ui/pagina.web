import { useCallback, useEffect, useState } from 'react';
import { Star, Loader2, Check, EyeOff, Trash2, RotateCcw, MessageSquareReply } from 'lucide-react';
import { fetchAllReviews, updateReview, deleteReview, deleteReviewPhoto, type Review } from '../../lib/reviewsApi';
import { friendlyError } from '../../lib/adminApi';

type Filter = 'pendientes' | 'publicadas';

function fmt(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' });
}

/** Admin: aprobar, responder u ocultar las reseñas que dejan los clientes. */
export default function ReviewsTab({ onPendingChange }: { onPendingChange?: (n: number) => void }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('pendientes');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [confirmPhoto, setConfirmPhoto] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await fetchAllReviews();
      setReviews(all);
      setError(null);
    } catch (e) {
      setError(friendlyError(e, 'No se pudieron cargar las reseñas.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = reviews.filter(r => !r.approved);
  const published = reviews.filter(r => r.approved);
  useEffect(() => {
    onPendingChange?.(pending.length);
  }, [pending.length, onPendingChange]);

  const act = async (id: string, fn: () => Promise<void>) => {
    setBusy(id);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(friendlyError(e, 'No se pudo guardar el cambio.'));
    } finally {
      setBusy(null);
    }
  };

  const list = filter === 'pendientes' ? pending : published;
  const avg = published.length ? published.reduce((s, r) => s + r.rating, 0) / published.length : 0;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-display text-xl font-bold">Reseñas de clientes</h3>
        <p className="text-sm text-mocha">
          Las reseñas nuevas no se ven en la web hasta que las apruebes.
          {published.length > 0 && ` Promedio publicado: ${avg.toFixed(1)} ★ (${published.length}).`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(['pendientes', 'publicadas'] as Filter[]).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`min-h-[44px] rounded-xl text-sm font-bold border ${filter === f ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'}`}
          >
            {f === 'pendientes' ? `Por revisar (${pending.length})` : `Publicadas (${published.length})`}
          </button>
        ))}
      </div>

      {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
      {loading && (
        <p className="text-sm text-mocha flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
        </p>
      )}
      {!loading && list.length === 0 && !error && (
        <p className="text-sm text-mocha rounded-xl bg-white border border-border p-4">
          {filter === 'pendientes' ? 'No hay reseñas por revisar.' : 'Todavía no has publicado ninguna reseña.'}
        </p>
      )}

      <ul className="space-y-3">
        {list.map(r => (
          <li key={r.id} className="rounded-2xl border border-border bg-white p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-espresso truncate">
                  {r.name}
                  {r.city && <span className="font-normal text-mocha"> · {r.city}</span>}
                </p>
                <p className="text-xs text-mocha">
                  {fmt(r.created_at)}
                  {r.product_name && ` · ${r.product_name}`}
                </p>
              </div>
              <span className="shrink-0 inline-flex" aria-label={`${r.rating} de 5`}>
                {[1, 2, 3, 4, 5].map(i => (
                  <Star key={i} className={`w-4 h-4 ${i <= r.rating ? 'text-brand fill-brand' : 'text-border'}`} />
                ))}
              </span>
            </div>
            <p className="text-sm text-espresso whitespace-pre-line break-words">{r.comment}</p>
            {r.photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {r.photos.map((url, i) => (
                  <div key={url} className="w-24 space-y-1">
                    <a href={url} target="_blank" rel="noopener noreferrer" className="block w-24 h-24 rounded-xl overflow-hidden border border-border">
                      <img src={url} alt={`Foto ${i + 1} de ${r.name}`} className="w-full h-full object-cover" />
                    </a>
                    {confirmPhoto === url ? (
                      <button
                        disabled={busy === r.id}
                        onClick={() => act(r.id, () => deleteReviewPhoto(r, url)).then(() => setConfirmPhoto(null))}
                        className="w-full min-h-[32px] rounded-lg bg-red-600 text-white text-[11px] font-bold disabled:opacity-50"
                      >
                        ¿Borrar? Sí
                      </button>
                    ) : (
                      <button
                        onClick={() => setConfirmPhoto(url)}
                        className="w-full min-h-[32px] rounded-lg border border-border text-[11px] font-semibold text-red-600 flex items-center justify-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Borrar foto
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {r.reply && replyFor !== r.id && (
              <p className="text-xs bg-linen rounded-xl p-2.5 break-words">
                <strong>Tu respuesta:</strong> {r.reply}
              </p>
            )}

            {replyFor === r.id && (
              <div className="space-y-2">
                <textarea
                  value={replyText}
                  onChange={e => setReplyText(e.target.value)}
                  maxLength={600}
                  rows={3}
                  className="w-full rounded-xl border border-border bg-bone px-3 py-2 text-base"
                  placeholder="Ej: ¡Gracias Laura! Nos alegra que te haya gustado."
                />
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      act(r.id, async () => {
                        await updateReview(r.id, { reply: replyText.trim() });
                        setReplyFor(null);
                      })
                    }
                    className="min-h-[40px] px-4 rounded-lg bg-espresso text-bone text-sm font-bold"
                  >
                    Guardar respuesta
                  </button>
                  <button onClick={() => setReplyFor(null)} className="min-h-[40px] px-3 text-sm text-mocha">
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {!r.approved ? (
                <button
                  disabled={busy === r.id}
                  onClick={() => act(r.id, () => updateReview(r.id, { approved: true }))}
                  className="min-h-[40px] px-4 rounded-lg bg-brand text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {busy === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Publicar
                </button>
              ) : (
                <button
                  disabled={busy === r.id}
                  onClick={() => act(r.id, () => updateReview(r.id, { approved: false }))}
                  className="min-h-[40px] px-3 rounded-lg border border-border text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <EyeOff className="w-4 h-4" /> Ocultar
                </button>
              )}
              {replyFor !== r.id && (
                <button
                  onClick={() => {
                    setReplyFor(r.id);
                    setReplyText(r.reply);
                  }}
                  className="min-h-[40px] px-3 rounded-lg border border-border text-sm font-semibold flex items-center gap-1.5"
                >
                  <MessageSquareReply className="w-4 h-4" /> {r.reply ? 'Editar respuesta' : 'Responder'}
                </button>
              )}
              {confirmDelete === r.id ? (
                <>
                  <button
                    onClick={() => act(r.id, () => deleteReview(r)).then(() => setConfirmDelete(null))}
                    className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-sm font-bold"
                  >
                    Sí, eliminar
                  </button>
                  <button onClick={() => setConfirmDelete(null)} className="min-h-[40px] px-2 text-sm text-mocha flex items-center gap-1">
                    <RotateCcw className="w-3.5 h-3.5" /> No
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setConfirmDelete(r.id)}
                  className="min-h-[40px] px-3 rounded-lg border border-border text-sm font-semibold text-red-600 flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" /> Eliminar
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
