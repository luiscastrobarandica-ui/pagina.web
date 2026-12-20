import { useState } from 'react';
import { Check, Loader2, AlertTriangle, Upload, Trash2, MessageCircle, Smartphone, KeyRound, DollarSign, Mail, Clock, Truck, MapPin, FileText, Building2, ExternalLink, Megaphone, Ruler, Instagram, Facebook, AtSign } from 'lucide-react';
import { useSettings, saveSettings, promoLive, socialUrl } from '../../settings';
import type { Product } from '../../data';
import { todayIso } from '../../lib/format';
import type { StoreSettings } from '../../settings';
import { uploadProductImage, uploadDocument } from '../../lib/catalogApi';
import { friendlyError } from '../../lib/adminApi';
import { readImageFile } from '../../lib/image';
import type { ShirtPhoto, ShirtView } from '../../settings';
import { SHIRT_COLORS } from '../../data';
import type { ShirtColorName } from '../../data';
import ShirtMockup from '../ShirtMockup';
import { Camera } from 'lucide-react';

/** Average brightness of the middle of the photo (where the chest usually is), 0..1. */
function photoLuminance(dataUrl: string): Promise<number> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (!ctx) return resolve(0.8);
      ctx.drawImage(img, 0, 0, 64, 64);
      const d = ctx.getImageData(19, 19, 26, 26).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      resolve(Math.max(0.03, sum / (d.length / 4)));
    };
    img.onerror = () => resolve(0.8);
    img.src = dataUrl;
  });
}

function ShirtPhotosField({ value, onChange }: {
  value: StoreSettings['shirtPhotos'];
  onChange: (v: StoreSettings['shirtPhotos']) => void;
}) {
  const [colorName, setColorName] = useState<ShirtColorName>('Blanco');
  const [view, setView] = useState<ShirtView>('Frente');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const photo = value[colorName]?.[view];
  const color = SHIRT_COLORS[colorName];

  const put = (p: ShirtPhoto | undefined) => {
    const next = { ...value, [colorName]: { ...value[colorName], [view]: p } };
    if (!p) delete next[colorName][view];
    if (!next[colorName].Frente && !next[colorName].Espalda) delete next[colorName];
    onChange(next);
  };
  const tune = (k: 's' | 'x' | 'y', v: number) => photo && put({ ...photo, [k]: v });

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setBusy(true);
    setErr(null);
    try {
      const dataUrl = await readImageFile(file, 1400, false);
      const [lum, url] = await Promise.all([photoLuminance(dataUrl), uploadProductImage(dataUrl, 'camisetas')]);
      put({ url, lum, s: photo?.s ?? 1, x: photo?.x ?? 0, y: photo?.y ?? 0 });
    } catch {
      setErr('No se pudo subir la foto. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const count = Object.values(value).reduce((n, v) => n + (v.Frente ? 1 : 0) + (v.Espalda ? 1 : 0), 0);
  const slider = (k: 's' | 'x' | 'y', label: string, min: number, max: number) => (
    <label className="block text-[11px] font-semibold text-mocha">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={0.005}
        value={photo?.[k] ?? 0}
        onChange={e => tune(k, Number(e.target.value))}
        className="w-full accent-[#E85D04]"
      />
    </label>
  );

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-mocha leading-relaxed">
        Sube fotos de tus camisetas lisas, de frente y de espalda, una por color, con fondo liso. El estudio y el carrito las usan con el
        diseño del cliente encima, siguiendo los pliegues de la tela. Los colores sin foto se ven con el dibujo. {count > 0 && <strong>{count} foto{count === 1 ? '' : 's'} cargada{count === 1 ? '' : 's'}.</strong>}
      </p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Color de la camiseta">
        {(Object.keys(SHIRT_COLORS) as ShirtColorName[]).map(n => {
          const has = value[n]?.Frente || value[n]?.Espalda;
          return (
            <button
              key={n}
              onClick={() => setColorName(n)}
              aria-pressed={colorName === n}
              title={n}
              className={`relative min-h-[40px] flex items-center gap-1.5 pl-1.5 pr-2.5 rounded-full border text-xs font-semibold ${
                colorName === n ? 'border-espresso bg-espresso text-bone' : 'border-border bg-white text-espresso'
              }`}
            >
              <span className="w-6 h-6 rounded-full border border-black/10" style={{ backgroundColor: SHIRT_COLORS[n].hex }} />
              {n}
              {has && <Check className="w-3.5 h-3.5 text-olive" />}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {(['Frente', 'Espalda'] as const).map(v => (
          <button
            key={v}
            onClick={() => setView(v)}
            aria-pressed={view === v}
            className={`min-h-[40px] rounded-xl text-xs font-bold border ${view === v ? 'bg-brand text-white border-brand' : 'bg-white text-espresso border-border'}`}
          >
            {v} {value[colorName]?.[v] ? '✓' : ''}
          </button>
        ))}
      </div>

      <div className="max-w-[260px] mx-auto">
        <ShirtMockup
          color={color}
          view={view}
          placement={view === 'Frente' ? 'pecho-central' : 'espalda-completa'}
          scale={60}
          text="TU LOGO"
          font='"Bebas Neue", sans-serif'
          ink={color.dark ? '#FFFFFF' : '#2C241E'}
          showGuides={false}
          photo={photo ?? null}
          calibrate={Boolean(photo)}
        />
      </div>

      {photo ? (
        <div className="space-y-2">
          <p className="text-[11px] text-mocha">
            Mueve la foto hasta que la camiseta quede dentro de la silueta naranja y los recuadros caigan sobre el pecho (o la espalda).
          </p>
          {slider('s', 'Tamaño', 0.5, 2)}
          {slider('x', 'Izquierda / derecha', -0.4, 0.4)}
          {slider('y', 'Arriba / abajo', -0.4, 0.4)}
          <div className="flex flex-wrap gap-2">
            <label className="relative inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-border bg-white text-xs font-bold cursor-pointer hover:border-brand">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} Cambiar foto
              <input type="file" accept="image/*" className="sr-only" onChange={onFile} disabled={busy} />
            </label>
            <button
              onClick={() => put({ ...photo, s: 1, x: 0, y: 0 })}
              className="min-h-[40px] px-3 rounded-xl border border-border bg-white text-xs font-bold hover:border-brand"
            >
              Reiniciar posición
            </button>
            <button
              onClick={() => put(undefined)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-red-200 bg-white text-xs font-bold text-red-600 hover:border-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" /> Quitar foto
            </button>
          </div>
        </div>
      ) : (
        <label className="relative flex items-center justify-center gap-2 min-h-[48px] rounded-xl border-2 border-dashed border-brand/50 bg-linen text-sm font-bold text-espresso cursor-pointer hover:border-brand">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4 text-brand" />}
          Subir foto · {colorName} · {view.toLowerCase()}
          <input id="shirt-photo-upload" type="file" accept="image/*" className="sr-only" onChange={onFile} disabled={busy} />
        </label>
      )}
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand/40';

function QrField({ label, value, onChange }: { label: string; value: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = `qr-${label.replace(/\W/g, '')}`;

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      // QR codes need sharp edges: keep PNG, no heavy downscaling
      const dataUrl = await readImageFile(file, 1200, true);
      onChange(await uploadProductImage(dataUrl, 'ajustes'));
    } catch (er) {
      setErr(friendlyError(er, 'No se pudo subir el QR.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      <div className="w-20 h-20 rounded-xl border border-border bg-white overflow-hidden grid place-items-center shrink-0">
        {value ? <img src={value} alt={`QR ${label}`} className="w-full h-full object-contain" /> : <span className="text-[10px] text-mocha text-center px-1">Sin QR</span>}
      </div>
      <div className="flex-1 space-y-1.5">
        <input id={id} type="file" accept="image/*" className="hidden" onChange={onFile} />
        <div className="flex gap-1.5">
          <label htmlFor={id} className="flex items-center gap-1.5 rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold cursor-pointer hover:border-brand hover:text-brand">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} {value ? 'Cambiar QR' : 'Subir QR'}
          </label>
          {value && (
            <button onClick={() => onChange('')} className="rounded-xl border border-border bg-white px-2.5 text-mocha hover:text-red-600" aria-label={`Quitar QR ${label}`}>
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <p className="text-[11px] text-mocha">Descárgalo desde tu app de {label} y súbelo aquí.</p>
        {err && <p className="text-[11px] text-red-600">{err}</p>}
      </div>
    </div>
  );
}

const MAX_CERT_MB = 5;

function CertField({ url, name, date, onChange }: {
  url: string;
  name: string;
  date: string;
  onChange: (v: { bankCert: string; bankCertName: string; bankCertDate: string }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const okType = file.type === 'application/pdf' || file.type.startsWith('image/');
    if (!okType) return setErr('Sube el certificado en PDF, JPG o PNG.');
    if (file.size > MAX_CERT_MB * 1024 * 1024) return setErr(`El archivo pesa más de ${MAX_CERT_MB} MB.`);
    setBusy(true);
    setErr(null);
    try {
      const publicUrl = await uploadDocument(file, 'documentos');
      onChange({ bankCert: publicUrl, bankCertName: file.name, bankCertDate: new Date().toISOString().slice(0, 10) });
    } catch (er) {
      setErr(friendlyError(er, 'No se pudo subir el certificado.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {url ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-white p-3">
          <FileText className="w-8 h-8 text-brand shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{name || 'Certificado bancario'}</p>
            {date && <p className="text-[11px] text-mocha">Subido el {new Date(`${date}T12:00:00`).toLocaleDateString('es-CO', { dateStyle: 'long' })}</p>}
            <a href={url} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-brand inline-flex items-center gap-1">
              Ver archivo <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <button
            onClick={() => onChange({ bankCert: '', bankCertName: '', bankCertDate: '' })}
            className="rounded-xl border border-border bg-white p-2 text-mocha hover:text-red-600"
            aria-label="Quitar certificado"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <p className="text-[11px] text-mocha">Aún no has subido el certificado.</p>
      )}
      <input id="cert-upload" type="file" accept="application/pdf,image/*" className="hidden" onChange={onFile} />
      <label
        htmlFor="cert-upload"
        className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-white py-3 text-sm font-semibold text-mocha cursor-pointer hover:border-brand hover:text-brand"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        {url ? 'Reemplazar certificado' : 'Subir certificado (PDF o imagen)'}
      </label>
      {err && <p className="text-[11px] text-red-600">{err}</p>}
      <p className="text-[11px] text-mocha">
        Cuando un cliente marque “Soy empresa” podrá descargarlo, y el enlace irá en su pedido por WhatsApp.
        Ojo: cualquiera con el enlace puede verlo; sube solo el certificado que normalmente compartes con clientes.
      </p>
    </div>
  );
}

export default function SettingsTab({ products }: { products: Product[] }) {
  const saved = useSettings();
  const [draft, setDraft] = useState<StoreSettings>(saved);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const set = <K extends keyof StoreSettings>(k: K, v: StoreSettings[K]) => {
    setDraft(d => ({ ...d, [k]: v }));
    setMsg(null);
  };

  const waDigits = draft.whatsapp.replace(/\D/g, '');
  const waOk = waDigits.length >= 11 && waDigits.length <= 13;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      await saveSettings({ ...draft, whatsapp: waDigits });
      setMsg({ ok: true, text: 'Ajustes guardados. Ya se ven en la web.' });
    } catch (e) {
      setMsg({ ok: false, text: friendlyError(e, 'No se pudieron guardar los ajustes.') });
    } finally {
      setSaving(false);
    }
  };

  const Label = ({ icon: Icon, children, htmlFor }: { icon: typeof Mail; children: React.ReactNode; htmlFor?: string }) => (
    <label htmlFor={htmlFor} className="text-xs font-semibold text-mocha flex items-center gap-1.5 mb-1">
      <Icon className="w-3.5 h-3.5" /> {children}
    </label>
  );

  return (
    <div className="space-y-5">
      <div className={`rounded-2xl border p-4 space-y-3 ${draft.promoActive ? 'border-brand bg-linen' : 'border-border bg-bone'}`}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
            <Megaphone className="w-3.5 h-3.5" /> Promoción en la web
          </p>
          <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={draft.promoActive}
              onChange={e => set('promoActive', e.target.checked)}
              className="accent-[#E85D04] w-5 h-5"
            />
            {draft.promoActive ? 'Activa' : 'Apagada'}
          </label>
        </div>
        <div>
          <label htmlFor="set-ptitle" className="text-xs font-semibold text-mocha mb-1 block">Título (sale en la franja de arriba)</label>
          <input id="set-ptitle" className={inputCls} maxLength={60} value={draft.promoTitle} onChange={e => set('promoTitle', e.target.value)} placeholder="Ej: 2x1 en camisetas urbanas" />
        </div>
        <div>
          <label htmlFor="set-ptext" className="text-xs font-semibold text-mocha mb-1 block">Detalle (opcional)</label>
          <input id="set-ptext" className={inputCls} maxLength={140} value={draft.promoText} onChange={e => set('promoText', e.target.value)} placeholder="Ej: Solo este fin de semana, envío gratis en Santa Marta" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="set-pend" className="text-xs font-semibold text-mocha mb-1 block">Termina el (opcional)</label>
            <input id="set-pend" type="date" min={todayIso()} className={inputCls} value={draft.promoEnds} onChange={e => set('promoEnds', e.target.value)} />
          </div>
          <div>
            <label htmlFor="set-plink" className="text-xs font-semibold text-mocha mb-1 block">El botón lleva a</label>
            <select id="set-plink" className={inputCls} value={draft.promoLink} onChange={e => set('promoLink', e.target.value)}>
              <option value="">Catálogo</option>
              <option value="#personalizador">Personalizador</option>
              <option value="#mayorista">Mayorista</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>Camiseta: {p.name}</option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-[11px] text-mocha">
          {draft.promoActive && !draft.promoTitle.trim()
            ? 'Escribe un título para que la promoción se muestre.'
            : draft.promoActive && !promoLive(draft)
              ? 'La fecha de fin ya pasó: la promoción no se muestra.'
              : 'Se muestra en una franja arriba de toda la web y en la portada, con cuenta regresiva si pones fecha de fin. Los descuentos de cada camiseta se ponen en Catálogo.'}
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-bone p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Pedidos y contacto</p>
        <div>
          <Label icon={MessageCircle} htmlFor="set-wa">WhatsApp de la tienda (con indicativo 57)</Label>
          <input id="set-wa" className={inputCls} inputMode="tel" value={draft.whatsapp} onChange={e => set('whatsapp', e.target.value)} placeholder="573001234567" />
          {!waOk && <p className="text-[11px] text-red-600 mt-1">Escribe el número completo, ej: 57 300 123 4567.</p>}
          {waOk && (
            <a href={`https://wa.me/${waDigits}`} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-brand mt-1 inline-block">
              Probar este número →
            </a>
          )}
        </div>
        <div>
          <Label icon={Mail} htmlFor="set-mail">Correo</Label>
          <input id="set-mail" className={inputCls} type="email" value={draft.email} onChange={e => set('email', e.target.value)} />
        </div>
        <div>
          <Label icon={Clock} htmlFor="set-hours">Horario</Label>
          <input id="set-hours" className={inputCls} value={draft.hours} onChange={e => set('hours', e.target.value)} />
        </div>
        <div>
          <Label icon={Truck} htmlFor="set-ship">Texto de envíos</Label>
          <input id="set-ship" className={inputCls} value={draft.shipping} onChange={e => set('shipping', e.target.value)} />
        </div>
        <div>
          <Label icon={MapPin} htmlFor="set-address">Dirección del taller (opcional)</Label>
          <input id="set-address" className={inputCls} placeholder="Ej: Calle 10 # 5-20, Santa Marta" value={draft.address} onChange={e => set('address', e.target.value)} />
        </div>
        <div>
          <Label icon={MapPin} htmlFor="set-maps">Enlace de Google Maps</Label>
          <input id="set-maps" className={inputCls} type="url" value={draft.mapsUrl} onChange={e => set('mapsUrl', e.target.value.trim())} />
          <p className="text-[11px] text-mocha mt-1">
            En Google Maps busca tu taller → Compartir → Copiar vínculo.{' '}
            {draft.mapsUrl && <a href={draft.mapsUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">Probar enlace</a>}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-bone p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Redes sociales</p>
        <p className="text-[11px] text-mocha">Pega el enlace de tu perfil o escribe el usuario (ej: @rom_still_). Las que dejes vacías no se muestran.</p>
        {([
          ['instagram', 'Instagram', Instagram],
          ['facebook', 'Facebook', Facebook],
          ['tiktok', 'TikTok', AtSign],
        ] as const).map(([key, label, Icon]) => {
          const url = socialUrl(key, draft[key]);
          return (
            <div key={key}>
              <Label icon={Icon} htmlFor={`set-${key}`}>{label}</Label>
              <input id={`set-${key}`} className={inputCls} value={draft[key]} placeholder="@usuario o enlace" onChange={e => set(key, e.target.value)} />
              {draft[key].trim() && (
                <p className="text-[11px] mt-1">
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">Probar enlace</a>
                  ) : (
                    <span className="text-red-600">Revisa el usuario o el enlace.</span>
                  )}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border bg-bone p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha">Medios de pago</p>
        <div>
          <Label icon={Smartphone} htmlFor="set-nequi">Celular Nequi</Label>
          <input id="set-nequi" className={inputCls} inputMode="tel" value={draft.nequiPhone} onChange={e => set('nequiPhone', e.target.value)} />
        </div>
        <QrField label="Nequi" value={draft.nequiQr} onChange={v => set('nequiQr', v)} />
        <div className="pt-2">
          <Label icon={KeyRound} htmlFor="set-breb">Llave Bre-B</Label>
          <input id="set-breb" className={inputCls} value={draft.brebKey} onChange={e => set('brebKey', e.target.value)} />
        </div>
        <QrField label="tu banco (Bre-B)" value={draft.brebQr} onChange={v => set('brebQr', v)} />
        <p className="text-[11px] text-mocha">Sin QR subido, el cliente solo ve el número o la llave para copiar.</p>
      </div>

      <div className="rounded-2xl border border-border bg-bone p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5" /> Certificado bancario para empresas
        </p>
        <CertField
          url={draft.bankCert}
          name={draft.bankCertName}
          date={draft.bankCertDate}
          onChange={v => {
            setDraft(d => ({ ...d, ...v }));
            setMsg(null);
          }}
        />
        {draft.bankCert && draft.bankCert !== saved.bankCert && (
          <p className="text-[11px] font-bold text-brand">Pulsa “Guardar ajustes” para publicarlo.</p>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-bone p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5" /> Fotos reales de tus camisetas
        </p>
        <ShirtPhotosField value={draft.shirtPhotos} onChange={v => set('shirtPhotos', v)} />
        {JSON.stringify(draft.shirtPhotos) !== JSON.stringify(saved.shirtPhotos) && (
          <p className="text-[11px] font-bold text-brand">Pulsa “Guardar ajustes” para publicarlas.</p>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-bone p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          <Ruler className="w-3.5 h-3.5" /> DTF por metro
        </p>
        <div className="grid grid-cols-3 gap-x-2 gap-y-1 items-stretch">
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-mocha">
            Precio por metro (COP)
            <input
              id="set-dtf-price"
              className={`${inputCls} mt-auto`}
              inputMode="numeric"
              placeholder="0"
              value={draft.dtfMeterPrice || ''}
              onChange={e => set('dtfMeterPrice', Number(e.target.value.replace(/\D/g, '')) || 0)}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-mocha">
            Ancho del rollo (cm)
            <input
              id="set-dtf-width"
              className={`${inputCls} mt-auto`}
              inputMode="numeric"
              value={draft.dtfWidthCm || ''}
              onChange={e => set('dtfWidthCm', Number(e.target.value.replace(/\D/g, '')) || 0)}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-mocha">
            Pedido mínimo (m)
            <input
              id="set-dtf-min"
              className={`${inputCls} mt-auto`}
              inputMode="decimal"
              value={draft.dtfMinMeters || ''}
              onChange={e => set('dtfMinMeters', Number(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')) || 0)}
            />
          </label>
        </div>
        <p className="text-[11px] text-mocha">
          {draft.dtfMeterPrice
            ? <>El cliente ve el total al instante: 2 metros = <strong>${(draft.dtfMeterPrice * 2).toLocaleString('es-CO')}</strong>.</>
            : <>Mientras el precio esté en 0, la web muestra “precio por confirmar” y el cliente pide la cotización por WhatsApp.</>}
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-bone p-4 space-y-2">
        <Label icon={DollarSign} htmlFor="set-poly">Valor extra del Algodón pesado (COP)</Label>
        <input
          id="set-poly"
          className={inputCls}
          inputMode="numeric"
          placeholder="0"
          value={draft.heavyExtra || ''}
          onChange={e => set('heavyExtra', Number(e.target.value.replace(/\D/g, '')) || 0)}
        />
        <p className="text-[11px] text-mocha">
          Los precios del catálogo son de <strong>Polialgodón</strong>. Si el cliente elige <strong>Algodón pesado</strong>, se le suma este valor
          {draft.heavyExtra ? <>: una de $59.900 queda en <strong>${(59900 + draft.heavyExtra).toLocaleString('es-CO')}</strong></> : ' (hoy cuestan lo mismo)'}.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-bone p-4 space-y-2">
        <Label icon={DollarSign} htmlFor="set-usd">Tasa del dólar (COP por 1 USD)</Label>
        <input
          id="set-usd"
          className={inputCls}
          inputMode="numeric"
          value={draft.usdRate || ''}
          onChange={e => set('usdRate', Number(e.target.value.replace(/\D/g, '')) || 0)}
        />
        <p className="text-[11px] text-mocha">Se usa para mostrar precios en USD. Ej: $69.900 = US${(69900 / (draft.usdRate || 1)).toFixed(2)}</p>
      </div>

      <button
        onClick={save}
        disabled={saving || !dirty || !waOk || !draft.usdRate}
        className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-brand text-white rounded-xl font-bold hover:bg-brand-light transition-colors disabled:opacity-50"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Guardar ajustes
      </button>
      {msg && (
        <p className={`text-sm rounded-xl px-3 py-2 flex items-start gap-1.5 ${msg.ok ? 'text-olive bg-olive/10 border border-olive/30' : 'text-red-600 bg-red-50 border border-red-200'}`}>
          {msg.ok ? <Check className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />} {msg.text}
        </p>
      )}
    </div>
  );
}
