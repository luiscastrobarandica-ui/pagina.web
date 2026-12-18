import { useEffect, useRef, useState } from 'react';
import { Star, MessageSquareHeart, Loader2, CheckCircle2, Camera, X } from 'lucide-react';
import type { Product } from '../data';
import { submitReview, uploadReviewPhoto, MAX_REVIEW_PHOTOS, type Review } from '../lib/reviewsApi';

interface ReviewsProps {
  reviews: Review[];
  products: Product[];
}

function Stars({ value, size = 'w-4 h-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} className={`${size} ${i <= Math.round(value) ? 'text-brand fill-brand' : 'text-border'}`} aria-hidden />
      ))}
    </span>
  );
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
}

const SENT_KEY = 'romstil_review_sent';

/** Reseñas reales de clientes: se publican solo cuando el admin las aprueba. */
export default function Reviews({ reviews, products }: ReviewsProps) {
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [productId, setProductId] = useState('');
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);
  const [zoom, setZoom] = useState<string | null>(null);

  // Libera las vistas previas que queden al salir de la página
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach(p => URL.revokeObjectURL(p.preview)), []);

  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom]);

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    const imgs = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (imgs.length < files.length) setError('Solo puedes adjuntar fotos (JPG, PNG o WEBP).');
    const room = MAX_REVIEW_PHOTOS - photos.length;
    if (imgs.length > room) setError(`Puedes adjuntar máximo ${MAX_REVIEW_PHOTOS} fotos.`);
    setPhotos(prev => [...prev, ...imgs.slice(0, room).map(file => ({ file, preview: URL.createObjectURL(file) }))]);
  };

  const count = reviews.length;
  const avg = count ? reviews.reduce((s, r) => s + r.rating, 0) / count : 0;
  const visible = showAll ? reviews : reviews.slice(0, 6);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Escribe tu nombre.');
    if (!rating) return setError('Elige de 1 a 5 estrellas.');
    if (comment.trim().length < 5) return setError('Cuéntanos un poco más en tu comentario.');
    try {
      // Freno simple contra envíos repetidos desde el mismo navegador
      const last = Number(sessionStorage.getItem(SENT_KEY) ?? 0);
      if (Date.now() - last < 60_000) return setError('Ya enviaste una reseña hace un momento. Espera un minuto.');
    } catch {
      /* ignore */
    }
    setSending(true);
    setError(null);
    try {
      const product = products.find(p => p.id === productId);
      let urls: string[] = [];
      try {
        urls = await Promise.all(photos.map(p => uploadReviewPhoto(p.file)));
      } catch {
        setError('No pudimos subir tus fotos. Prueba con otras fotos (JPG o PNG) o envía la reseña sin fotos.');
        return;
      }
      await submitReview({
        photos: urls,
        name: name.trim().slice(0, 60),
        city: city.trim().slice(0, 60),
        rating,
        comment: comment.trim().slice(0, 600),
        product_id: product?.id ?? null,
        product_name: product?.name ?? '',
      });
      try {
        sessionStorage.setItem(SENT_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
      setSent(true);
      setName('');
      setCity('');
      setRating(0);
      setProductId('');
      setComment('');
      photos.forEach(p => URL.revokeObjectURL(p.preview));
      setPhotos([]);
    } catch {
      setError('No pudimos enviar tu reseña. Intenta de nuevo en un momento.');
    } finally {
      setSending(false);
    }
  };

  const input =
    'w-full min-w-0 min-h-[46px] rounded-xl border border-border bg-bone px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40';

  return (
    <section id="resenas" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 scroll-mt-28">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand mb-1 flex items-center gap-2">
            <MessageSquareHeart className="w-4 h-4" /> Reseñas
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">Lo que dicen nuestros clientes</h2>
          {count > 0 ? (
            <p className="mt-2 flex items-center gap-2 text-sm text-mocha">
              <Stars value={avg} />
              <span className="font-bold text-espresso">{avg.toFixed(1)}</span> de 5 · {count} {count === 1 ? 'reseña' : 'reseñas'}
            </p>
          ) : (
            <p className="mt-2 text-sm text-mocha">Aún no hay reseñas. ¡Sé el primero en contarnos cómo te fue!</p>
          )}
        </div>
        {!open && (
          <button
            onClick={() => {
              setOpen(true);
              setSent(false);
            }}
            className="self-start sm:self-auto min-h-[46px] px-5 rounded-full bg-espresso text-bone font-bold hover:bg-brand transition-colors"
          >
            Escribir una reseña
          </button>
        )}
      </div>

      {open && (
        <div className="rounded-3xl border border-border bg-white p-5 sm:p-7 shadow-card mb-6">
          {sent ? (
            <div className="text-center py-4">
              <CheckCircle2 className="w-10 h-10 text-brand mx-auto mb-2" />
              <p className="font-bold text-espresso">¡Gracias por tu reseña!</p>
              <p className="text-sm text-mocha mt-1">La revisamos y aparecerá aquí muy pronto.</p>
              <button onClick={() => setOpen(false)} className="mt-4 text-sm font-semibold text-brand hover:underline">
                Cerrar
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-espresso mb-1.5">¿Cuántas estrellas nos das?</p>
                <div className="flex gap-1" role="radiogroup" aria-label="Calificación" onMouseLeave={() => setHover(0)}>
                  {[1, 2, 3, 4, 5].map(i => (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      aria-checked={rating === i}
                      aria-label={`${i} ${i === 1 ? 'estrella' : 'estrellas'}`}
                      onClick={() => setRating(i)}
                      onMouseEnter={() => setHover(i)}
                      className="p-1"
                    >
                      <Star className={`w-8 h-8 transition-colors ${i <= (hover || rating) ? 'text-brand fill-brand' : 'text-border'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block text-sm font-semibold text-espresso">
                  Tu nombre
                  <input value={name} onChange={e => setName(e.target.value)} maxLength={60} className={`${input} mt-1 font-normal`} placeholder="Ej: Laura M." />
                </label>
                <label className="block text-sm font-semibold text-espresso">
                  Ciudad <span className="font-normal text-mocha">(opcional)</span>
                  <input value={city} onChange={e => setCity(e.target.value)} maxLength={60} className={`${input} mt-1 font-normal`} placeholder="Ej: Santa Marta" />
                </label>
              </div>
              <label className="block text-sm font-semibold text-espresso">
                ¿Qué camiseta compraste? <span className="font-normal text-mocha">(opcional)</span>
                <select value={productId} onChange={e => setProductId(e.target.value)} className={`${input} mt-1 font-normal`}>
                  <option value="">Diseño personalizado / otra</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold text-espresso">
                Tu comentario
                <textarea
                  value={comment}
                  onChange={e => setComment(e.target.value)}
                  maxLength={600}
                  rows={4}
                  className={`${input} mt-1 py-2 font-normal`}
                  placeholder="¿Cómo te pareció la calidad, el estampado y la atención?"
                />
                <span className="block text-right text-xs font-normal text-mocha">{comment.length}/600</span>
              </label>
              <div>
                <p className="text-sm font-semibold text-espresso mb-1.5">
                  Fotos de tu camiseta <span className="font-normal text-mocha">(opcional, hasta {MAX_REVIEW_PHOTOS})</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {photos.map((p, i) => (
                    <div key={p.preview} className="relative w-20 h-20 rounded-xl overflow-hidden border border-border">
                      <img src={p.preview} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => {
                          URL.revokeObjectURL(p.preview);
                          setPhotos(prev => prev.filter(x => x !== p));
                        }}
                        aria-label={`Quitar foto ${i + 1}`}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-espresso/80 text-white grid place-items-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {photos.length < MAX_REVIEW_PHOTOS && (
                    <label className="relative w-20 h-20 rounded-xl border-2 border-dashed border-border bg-bone text-mocha hover:border-brand hover:text-brand cursor-pointer flex flex-col items-center justify-center gap-1 text-[11px] font-semibold">
                      <Camera className="w-5 h-5" />
                      Agregar
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="sr-only"
                        onChange={e => {
                          addPhotos(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
              {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
              <div className="flex flex-wrap gap-3 items-center">
                <button
                  type="submit"
                  disabled={sending}
                  className="min-h-[46px] px-6 rounded-full bg-brand text-white font-bold hover:bg-espresso transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {sending && <Loader2 className="w-4 h-4 animate-spin" />} {sending && photos.length ? 'Subiendo fotos…' : 'Enviar reseña'}
                </button>
                <button type="button" onClick={() => setOpen(false)} className="text-sm text-mocha hover:text-espresso">
                  Cancelar
                </button>
              </div>
              <p className="text-xs text-mocha">Revisamos cada reseña antes de publicarla. Solo mostramos tu nombre y ciudad.</p>
            </form>
          )}
        </div>
      )}

      {count > 0 && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visible.map(r => (
              <article key={r.id} className="rounded-2xl border border-border bg-white p-5 flex flex-col gap-2">
                <Stars value={r.rating} />
                <p className="text-sm text-espresso leading-relaxed whitespace-pre-line break-words">“{r.comment}”</p>
                {r.photos.length > 0 && (
                  <div className="flex gap-2">
                    {r.photos.map((url, i) => (
                      <button key={url} onClick={() => setZoom(url)} className="w-20 h-20 rounded-xl overflow-hidden border border-border" aria-label={`Ver foto ${i + 1} de ${r.name}`}>
                        <img src={url} alt={`Foto de ${r.name}`} loading="lazy" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-xs text-mocha mt-auto pt-1">
                  <strong className="text-espresso">{r.name}</strong>
                  {r.city && ` · ${r.city}`}
                  {r.product_name && ` · ${r.product_name}`}
                  <br />
                  {fmtDate(r.created_at)}
                </p>
                {r.reply && (
                  <p className="text-xs text-espresso bg-linen rounded-xl p-3 break-words">
                    <strong>Respuesta de RomStil:</strong> {r.reply}
                  </p>
                )}
              </article>
            ))}
          </div>
          {count > 6 && (
            <button onClick={() => setShowAll(v => !v)} className="mt-4 text-sm font-semibold text-brand hover:underline">
              {showAll ? 'Ver menos' : `Ver las ${count} reseñas`}
            </button>
          )}
        </>
      )}
      {zoom && (
        <div className="fixed inset-0 z-[80] bg-black/85 grid place-items-center p-4" onClick={() => setZoom(null)} role="dialog" aria-label="Foto de la reseña">
          <img src={zoom} alt="Foto de la reseña" className="max-w-full max-h-[85vh] rounded-2xl object-contain" />
          <button onClick={() => setZoom(null)} aria-label="Cerrar foto" className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white text-espresso grid place-items-center">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </section>
  );
}
