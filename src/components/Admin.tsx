import { useEffect, useRef, useState } from 'react';
import { X, Lock, LogOut, Plus, Trash2, RotateCcw, Upload, Percent, Eye, EyeOff, Receipt, Boxes, BarChart3, Settings2, Inbox, Pencil, Star, Loader2, AlertTriangle, Cloud, CloudOff, Shirt as ShirtIcon, MessageSquareHeart } from 'lucide-react';
import type { CategoryName, Product, ShirtColorName, Size } from '../data';
import { ALL_SIZES, CATEGORIES, SHIRT_COLORS } from '../data';
import { INITIAL_PRODUCTS, useProducts } from '../store';
import { uploadProductImage } from '../lib/catalogApi';
import { friendlyError } from '../lib/adminApi';
import { supabase, isDemoMode } from '../lib/supabase';
import { resetDemoData } from '../lib/demoBackend';
import { FlaskConical } from 'lucide-react';
import { readImageFile } from '../lib/image';
import SalesTab from './admin/SalesTab';
import InventoryTab from './admin/InventoryTab';
import SummaryTab from './admin/SummaryTab';
import SettingsTab from './admin/SettingsTab';
import ReviewsTab from './admin/ReviewsTab';
import { fetchAllReviews } from '../lib/reviewsApi';
import OrdersTab from './admin/OrdersTab';
import { fetchOrders } from '../lib/ordersApi';
import { getSettings, saveSettings, useSettings } from '../settings';

type Catalog = ReturnType<typeof useProducts>;

interface AdminProps {
  open: boolean;
  onClose: () => void;
  catalog: Catalog;
}

interface AdminPanelProps {
  catalog: Catalog;
  onClose: () => void;
  onSignOut: () => void;
}

type Mode = 'login' | 'panel';
type TabId = 'pedidos' | 'ventas' | 'inventario' | 'resumen' | 'catalogo' | 'resenas' | 'ajustes';

const TABS: { id: TabId; label: string; icon: typeof Receipt }[] = [
  { id: 'pedidos', label: 'Pedidos', icon: Inbox },
  { id: 'ventas', label: 'Ventas', icon: Receipt },
  { id: 'inventario', label: 'Inventario', icon: Boxes },
  { id: 'resumen', label: 'Resumen', icon: BarChart3 },
  { id: 'catalogo', label: 'Catálogo', icon: ShirtIcon },
  { id: 'resenas', label: 'Reseñas', icon: MessageSquareHeart },
  { id: 'ajustes', label: 'Ajustes', icon: Settings2 },
];

/** Tells the real reason a sign-in failed instead of always blaming the password. */
function loginErrorMessage(err: { message?: string; code?: string; status?: number; name?: string }): string {
  const msg = (err.message ?? '').toLowerCase();
  const code = err.code ?? '';
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return 'Tu correo aún no está confirmado. En Supabase → Authentication → Users, confirma el usuario (o créalo con "Auto Confirm User").';
  }
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos. Verifica que el usuario exista en este proyecto de Supabase (Authentication → Users).';
  }
  if (code === 'over_request_rate_limit' || err.status === 429) {
    return 'Demasiados intentos seguidos. Espera unos minutos e intenta de nuevo.';
  }
  if (msg.includes('invalid api key') || msg.includes('no api key') || err.status === 401) {
    return 'La clave de Supabase de la web no es válida. Revisa los secretos VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en GitHub.';
  }
  if (err.status === 0 || err.name === 'AuthRetryableFetchError' || /fetch|network|load failed/.test(msg)) {
    return 'No hay conexión con Supabase. Revisa tu internet. (En la vista previa de Claude el inicio de sesión no funciona: pruébalo en tu web publicada.)';
  }
  return `No se pudo iniciar sesión: ${err.message || 'error desconocido'}`;
}

function EmailLogin({ onUnlock, onClose }: { onUnlock: () => void; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    setError(null);
    let err: { message?: string; code?: string; status?: number; name?: string } | null = null;
    try {
      ({ error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password }));
    } catch (e) {
      err = { message: e instanceof Error ? e.message : String(e), status: 0 };
    }
    setLoading(false);
    if (err) {
      setError(loginErrorMessage(err));
      return;
    }
    onUnlock();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="w-12 h-12 rounded-full bg-linen border border-peach grid place-items-center text-brand mx-auto">
        <Lock className="w-5 h-5" />
      </div>
      <h3 className="font-display text-xl font-bold text-center">Panel de administración</h3>
      {isDemoMode ? (
        <>
          <p className="text-sm text-mocha text-center leading-relaxed">
            Todavía no hay base de datos conectada, así que el panel funciona en <strong>modo de prueba</strong>: entra sin contraseña y
            prueba todo. Lo que hagas se guarda solo en este navegador y nadie más lo ve.
          </p>
          <button
            onClick={async () => {
              setLoading(true);
              await supabase.auth.signInWithPassword({ email: 'prueba@romstil.local', password: 'modo-prueba' });
              setLoading(false);
              onUnlock();
            }}
            disabled={loading}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-brand text-white rounded-xl font-bold hover:bg-brand-light transition-colors disabled:opacity-50"
          >
            <FlaskConical className="w-4 h-4" /> Entrar al panel de prueba
          </button>
          <button onClick={onClose} className="w-full text-sm text-mocha hover:text-espresso">
            Cancelar
          </button>
        </>
      ) : (<>
      <p className="text-sm text-mocha text-center">Ingresa con tu cuenta de administrador.</p>
      <div>
        <label htmlFor="admin-email" className="block text-xs font-semibold text-mocha mb-1">Correo</label>
        <input
          id="admin-email"
          type="email"
          autoComplete="email"
          autoFocus
          value={email}
          onChange={e => { setEmail(e.target.value); setError(null); }}
          onKeyDown={e => e.key === 'Enter' && submit()}
          placeholder="admin@romstil.co"
          className={`w-full rounded-xl border-2 bg-bone px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-brand/40 ${
            error ? 'border-red-400' : 'border-border'
          }`}
        />
      </div>
      <div>
        <label htmlFor="admin-password" className="block text-xs font-semibold text-mocha mb-1">Contraseña</label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => { setPassword(e.target.value); setError(null); }}
          onKeyDown={e => e.key === 'Enter' && submit()}
          placeholder="••••••••"
          className={`w-full rounded-xl border-2 bg-bone px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-brand/40 ${
            error ? 'border-red-400' : 'border-border'
          }`}
        />
      </div>
      {error && <p className="text-sm text-red-600 text-center">{error}</p>}
      <button
        onClick={submit}
        disabled={loading || !email || !password}
        className="w-full min-h-[48px] bg-brand text-white rounded-xl py-3 font-bold hover:bg-brand-light transition-colors disabled:opacity-50"
      >
        {loading ? 'Ingresando…' : 'Ingresar'}
      </button>
      <button onClick={onClose} className="w-full text-sm text-mocha hover:text-espresso">
        Cancelar
      </button>
      </>)}
    </div>
  );
}

const EMPTY_DRAFT = {
  name: '',
  category: 'Urbano' as CategoryName,
  price: '',
  tag: '',
  image: '',
  promo: false,
  promoPrice: '',
  colors: ['Blanco', 'Negro', 'Beige Arena'] as ShirtColorName[],
  sizes: ['S', 'M', 'L', 'XL'] as Size[],
};

const ALL_COLOR_NAMES = Object.keys(SHIRT_COLORS) as ShirtColorName[];

function SaveBadge({ catalog }: { catalog: Catalog }) {
  const { saveState, saveError, source, retrySave } = catalog;
  if (saveState === 'saving') {
    return <p className="text-xs text-mocha flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Guardando en la web…</p>;
  }
  if (saveState === 'error') {
    return (
      <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 space-y-1.5">
        <p className="flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {saveError} Tus cambios siguen en este dispositivo.</p>
        <button onClick={() => retrySave()} className="font-bold underline">Reintentar</button>
      </div>
    );
  }
  if (source === 'offline') {
    return <p className="text-xs text-red-600 flex items-center gap-1.5"><CloudOff className="w-3.5 h-3.5" /> Sin conexión con la base de datos: se muestra la copia guardada en este dispositivo.</p>;
  }
  return (
    <p className="text-xs text-olive flex items-center gap-1.5">
      <Cloud className="w-3.5 h-3.5" /> {saveState === 'saved' ? 'Guardado. ' : ''}Los cambios se publican en la web para todos los clientes.
    </p>
  );
}

function AdminPanel({ catalog, onSignOut }: AdminPanelProps) {
  const { products, setProducts } = catalog;
  const [tab, setTab] = useState<TabId>('pedidos');
  const [pending, setPending] = useState<number | null>(null);
  const [pendingReviews, setPendingReviews] = useState<number | null>(null);
  const [resetArm, setResetArm] = useState(false);

  // Badge with the number of web orders waiting for confirmation
  useEffect(() => {
    let alive = true;
    fetchOrders()
      .then(rows => alive && setPending(rows.filter(o => o.status === 'pendiente').length))
      .catch(() => {});
    fetchAllReviews()
      .then(rows => alive && setPendingReviews(rows.filter(r => !r.approved).length))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);

  // First login with an empty products table: publish the current catalog once
  useEffect(() => {
    if (catalog.source === 'empty') catalog.publishAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog.source]);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [confirmReset, setConfirmReset] = useState(false);
  const [deleteArm, setDeleteArm] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const editing = products.find(p => p.id === editingId) ?? null;

  // Featured (hero) shirt, saved in the store settings
  const settings = useSettings();
  const featuredId = products.some(p => p.id === settings.featuredId && p.available)
    ? settings.featuredId
    : products.find(p => p.available)?.id ?? '';
  const [bulkPct, setBulkPct] = useState('20');
  const [bulkArm, setBulkArm] = useState<'apply' | 'clear' | null>(null);
  const bulk = (mode: 'apply' | 'clear') => {
    if (bulkArm !== mode) {
      setBulkArm(mode);
      setTimeout(() => setBulkArm(a => (a === mode ? null : a)), 4000);
      return;
    }
    const pct = Math.min(90, Math.max(1, Number(bulkPct) || 0));
    setProducts(
      products.map(p => ({
        ...p,
        promoPrice: mode === 'apply' ? Math.round((p.price * (100 - pct)) / 100 / 100) * 100 : null,
      }))
    );
    setBulkArm(null);
  };
  const [featureBusy, setFeatureBusy] = useState<string | null>(null);
  const [featureError, setFeatureError] = useState<string | null>(null);
  const makeFeatured = async (id: string) => {
    setFeatureBusy(id);
    setFeatureError(null);
    try {
      await saveSettings({ ...getSettings(), featuredId: id });
    } catch (e) {
      setFeatureError(friendlyError(e, 'No se pudo cambiar la camiseta destacada.'));
    } finally {
      setFeatureBusy(null);
    }
  };

  const startEdit = (p: Product) => {
    setEditingId(p.id);
    setUploadNote(null);
    setDraft({
      name: p.name,
      category: p.category,
      price: String(p.price),
      tag: p.tag ?? '',
      image: p.image,
      promo: p.promoPrice != null && p.promoPrice < p.price,
      promoPrice: p.promoPrice ? String(p.promoPrice) : '',
      colors: [...p.colors],
      sizes: [...p.sizes],
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    if (fileRef.current) fileRef.current.value = '';
  };

  const addProduct = () => {
    const price = Number(draft.price);
    if (!draft.name.trim() || !price || price <= 0 || draft.colors.length === 0 || draft.sizes.length === 0) return;
    const p: Product = {
      ...(editing ?? {}),
      id: editing?.id ?? `adm-${Date.now()}`,
      name: draft.name.trim(),
      category: draft.category,
      price,
      tag: draft.tag.trim() || undefined,
      image: draft.image || 'https://images.pexels.com/photos/15258903/pexels-photo-15258903.png?auto=compress&cs=tinysrgb&h=900&w=700',
      colors: draft.colors,
      size: draft.category,
      sizes: ALL_SIZES.filter(s => draft.sizes.includes(s)),
      rating: editing?.rating ?? 0,
      reviews: editing?.reviews ?? 0,
      available: editing?.available ?? true,
      promoPrice: draft.promo && Number(draft.promoPrice) > 0 && Number(draft.promoPrice) < price ? Number(draft.promoPrice) : null,
    };
    setProducts(editing ? products.map(x => (x.id === editing.id ? p : x)) : [p, ...products]);
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    if (fileRef.current) fileRef.current.value = '';
  };

  const update = (id: string, patch: Partial<Product>) => {
    setProducts(products.map(p => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removeProduct = (id: string) => {
    if (deleteArm !== id) {
      setDeleteArm(id);
      return;
    }
    setProducts(products.filter(p => p.id !== id));
    setDeleteArm(null);
    if (editingId === id) cancelEdit();
  };

  const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadNote(null);
    readImageFile(file, 900)
      .then(async dataUrl => {
        try {
          const url = await uploadProductImage(dataUrl);
          setDraft(d => ({ ...d, image: url }));
        } catch (err) {
          // Fallback: keep the image inside the catalog row (heavier but works)
          setDraft(d => ({ ...d, image: dataUrl }));
          setUploadNote(`No se pudo subir al almacenamiento (${friendlyError(err)}). La imagen se guardará dentro del catálogo.`);
        }
      })
      .finally(() => setUploading(false));
  };

  // Two taps: first arms, second restores
  const resetCatalog = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    setProducts(INITIAL_PRODUCTS);
    setConfirmReset(false);
  };

  return (
    <div className="p-5 pt-3 space-y-5 overflow-y-auto max-h-[calc(90vh-3.5rem)]">
      <div role="tablist" aria-label="Secciones del panel" className="grid grid-cols-4 sm:grid-cols-7 gap-1 sticky -top-3 bg-bone z-10 -mx-5 px-5 pt-4 pb-2 border-b border-border/60">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`relative flex flex-col items-center justify-center gap-1 min-h-[56px] px-1 py-2 rounded-xl text-[11px] font-bold border transition-colors ${
              tab === id ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border hover:border-brand'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
            {((id === 'pedidos' && !!pending) || (id === 'resenas' && !!pendingReviews)) && (
              <span className="absolute top-1 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-white text-[10px] leading-[18px]" aria-label={`${id === 'pedidos' ? pending : pendingReviews} pendientes`}>
                {id === 'pedidos' ? pending : pendingReviews}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'catalogo' && (
      <>
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl font-bold">Gestión de catálogo</h3>
        <button
          onClick={resetCatalog}
          className={`flex items-center gap-1.5 text-xs font-semibold transition-colors ${confirmReset ? 'text-red-600' : 'text-mocha hover:text-brand'}`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {confirmReset ? 'Confirmar restauración' : 'Restaurar catálogo inicial'}
        </button>
      </div>

      <SaveBadge catalog={catalog} />

      {/* Add product (catalog tab content) */}
      <div ref={formRef} className={`rounded-2xl border p-4 space-y-3 scroll-mt-20 ${editing ? 'border-brand bg-linen' : 'border-border bg-bone'}`}>
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          {editing ? <><Pencil className="w-3.5 h-3.5" /> Editando: {editing.name}</> : <><Plus className="w-3.5 h-3.5" /> Agregar nueva camiseta</>}
        </p>
        <input
          value={draft.name}
          onChange={e => setDraft(d => ({ ...d, name: e.target.value }))}
          placeholder="Nombre de la camiseta"
          className="w-full rounded-xl border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={draft.category}
            onChange={e => setDraft(d => ({ ...d, category: e.target.value as CategoryName }))}
            className="rounded-xl border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
          >
            {CATEGORIES.filter(c => c !== 'Todos').map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            value={draft.price}
            onChange={e => setDraft(d => ({ ...d, price: e.target.value.replace(/\D/g, '') }))}
            placeholder="Precio COP"
            inputMode="numeric"
            className="rounded-xl border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
        </div>
        <input
          value={draft.tag}
          onChange={e => setDraft(d => ({ ...d, tag: e.target.value }))}
          placeholder="Etiqueta (opcional, ej: Nueva)"
          className="w-full rounded-xl border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
        <div className="flex gap-2">
          <input
            value={draft.image.startsWith('data:') ? 'Imagen cargada desde archivo' : draft.image}
            onChange={e => setDraft(d => ({ ...d, image: e.target.value }))}
            placeholder="URL de imagen"
            readOnly={draft.image.startsWith('data:')}
            className="flex-1 min-w-0 rounded-xl border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
          <input ref={fileRef} type="file" accept="image/*" onChange={onFile} className="hidden" id="admin-upload" />
          <label
            htmlFor="admin-upload"
            className="shrink-0 flex items-center gap-1.5 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-mocha hover:text-brand hover:border-brand cursor-pointer transition-colors"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Archivo
          </label>
        </div>
        {draft.image && (
          <img src={draft.image} alt="Vista previa" className="w-16 h-20 rounded-lg object-cover bg-sand border border-border" />
        )}
        {uploadNote && <p className="text-xs text-brand">{uploadNote}</p>}
        <div>
          <p className="text-xs font-semibold text-mocha mb-1.5">Colores disponibles</p>
          <div className="flex flex-wrap gap-2">
            {ALL_COLOR_NAMES.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setDraft(d => ({ ...d, colors: toggleIn(d.colors, c) }))}
                aria-pressed={draft.colors.includes(c)}
                title={c}
                className={`w-8 h-8 rounded-full border-2 transition-all ${draft.colors.includes(c) ? 'border-brand scale-110' : 'border-border opacity-50'}`}
                style={{ backgroundColor: SHIRT_COLORS[c].hex }}
              />
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold text-mocha mb-1.5">Tallas disponibles</p>
          <div className="flex gap-1.5">
            {ALL_SIZES.map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setDraft(d => ({ ...d, sizes: toggleIn(d.sizes, s) }))}
                aria-pressed={draft.sizes.includes(s)}
                className={`min-w-[40px] px-2 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  draft.sizes.includes(s) ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={draft.promo}
              onChange={e => setDraft(d => ({ ...d, promo: e.target.checked }))}
              className="accent-[#E85D04] w-4 h-4"
            />
            Activar promo
          </label>
          {draft.promo && (
            <input
              value={draft.promoPrice}
              onChange={e => setDraft(d => ({ ...d, promoPrice: e.target.value.replace(/\D/g, '') }))}
              placeholder="Precio rebajado COP"
              inputMode="numeric"
              className="flex-1 min-w-0 rounded-xl border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
          )}
        </div>
        <button
          onClick={addProduct}
          disabled={uploading || catalog.source === 'loading' || !draft.name.trim() || !Number(draft.price) || draft.colors.length === 0 || draft.sizes.length === 0}
          className="w-full bg-espresso text-bone rounded-xl py-2.5 text-sm font-bold hover:bg-brand transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {editing ? 'Guardar cambios' : 'Agregar al catálogo'}
        </button>
        {editing && (
          <button onClick={cancelEdit} className="w-full text-sm font-semibold text-mocha hover:text-espresso">
            Cancelar edición
          </button>
        )}
      </div>

      {/* Bulk discount */}
      <div className="rounded-2xl border border-border bg-bone p-4 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-mocha flex items-center gap-1.5">
          <Percent className="w-3.5 h-3.5" /> Descuento para todo el catálogo
        </p>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-border bg-white pr-2">
            <input
              value={bulkPct}
              onChange={e => setBulkPct(e.target.value.replace(/\D/g, '').slice(0, 2))}
              inputMode="numeric"
              aria-label="Porcentaje de descuento"
              className="w-12 rounded-xl px-2 py-2 text-sm font-bold text-right focus:outline-none"
            />
            <span className="text-sm font-bold text-mocha">%</span>
          </div>
          <button
            onClick={() => bulk('apply')}
            disabled={!Number(bulkPct)}
            className={`flex-1 rounded-xl py-2 text-xs font-bold transition-colors disabled:opacity-40 ${bulkArm === 'apply' ? 'bg-red-600 text-white' : 'bg-brand text-white hover:bg-brand-light'}`}
          >
            {bulkArm === 'apply' ? `Confirmar -${bulkPct}% a todas` : 'Aplicar a todas'}
          </button>
          <button
            onClick={() => bulk('clear')}
            className={`rounded-xl px-3 py-2 text-xs font-bold border transition-colors ${bulkArm === 'clear' ? 'bg-red-600 text-white border-red-600' : 'bg-white border-border text-mocha hover:text-brand'}`}
          >
            {bulkArm === 'clear' ? 'Confirmar' : 'Quitar todos'}
          </button>
        </div>
        <p className="text-[11px] text-mocha">Los precios rebajados se redondean a la centena; luego puedes ajustar cualquiera.</p>
      </div>

      {/* Product list */}
      <p className="text-xs text-mocha flex items-center gap-1.5">
        <Star className="w-3.5 h-3.5 text-brand fill-brand" /> Toca <strong>Destacar</strong> para elegir la camiseta de la portada.
      </p>
      {featureError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{featureError}</p>}
      <div className="space-y-2">
        {products.map(p => {
          const hasPromo = p.promoPrice != null && p.promoPrice < p.price;
          return (
            <div key={p.id} className="rounded-xl border border-border bg-white p-3 flex gap-3 items-center">
              <img src={p.image} alt="" className="w-12 h-14 rounded-lg object-cover bg-sand shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{p.name}</p>
                <p className="text-xs text-mocha">{p.category}</p>
                <label className="flex items-center gap-1 text-xs text-mocha">
                  $
                  <input
                    value={p.price}
                    onChange={e => update(p.id, { price: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                    onBlur={() => { if (!p.price) update(p.id, { price: 1000 }); }}
                    inputMode="numeric"
                    aria-label={`Precio de ${p.name}`}
                    className="w-20 rounded-md border border-border bg-bone px-1.5 py-0.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand/40"
                  />
                  COP
                </label>
                <div className="flex items-center gap-2 mt-1.5">
                  <button
                    onClick={() => update(p.id, { promoPrice: hasPromo ? null : Math.round(p.price * 0.8) })}
                    className={`flex items-center gap-1 text-[11px] font-bold rounded-full px-2 py-0.5 transition-colors ${
                      hasPromo ? 'bg-brand text-white' : 'bg-linen text-brand border border-peach hover:bg-peach/50'
                    }`}
                  >
                    <Percent className="w-3 h-3" /> {hasPromo ? `-${Math.round((1 - p.promoPrice! / p.price) * 100)}% activa` : 'Activar promo -20%'}
                  </button>
                  {hasPromo && (
                    <input
                      value={p.promoPrice ?? ''}
                      onChange={e => update(p.id, { promoPrice: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                      onBlur={() => {
                        // An empty/invalid promo price would silently hide the promo: restore a valid -20%
                        if (!p.promoPrice || p.promoPrice >= p.price) update(p.id, { promoPrice: Math.round(p.price * 0.8) });
                      }}
                      inputMode="numeric"
                      className="w-24 rounded-lg border border-peach bg-linen px-2 py-0.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand/40"
                      aria-label={`Precio promocional de ${p.name}`}
                    />
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-1.5 items-end shrink-0">
                <button
                  onClick={() => update(p.id, { available: !p.available })}
                  className={`flex items-center gap-1 text-[11px] font-bold rounded-full px-2.5 py-1 transition-colors ${
                    p.available ? 'bg-olive/10 text-olive border border-olive/30' : 'bg-red-50 text-red-600 border border-red-200'
                  }`}
                >
                  {p.available ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {p.available ? 'Disponible' : 'No disponible'}
                </button>
                <button
                  onClick={() => makeFeatured(p.id)}
                  disabled={!p.available || featuredId === p.id || featureBusy !== null}
                  title={!p.available ? 'Solo se pueden destacar camisetas disponibles' : undefined}
                  className={`flex items-center gap-1 text-[11px] font-bold rounded-full px-2.5 py-1 border transition-colors ${
                    featuredId === p.id
                      ? 'bg-brand text-white border-brand'
                      : 'bg-white text-espresso border-border hover:border-brand hover:text-brand disabled:opacity-40'
                  }`}
                  aria-label={featuredId === p.id ? `${p.name} es la destacada` : `Destacar ${p.name}`}
                >
                  {featureBusy === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Star className={`w-3 h-3 ${featuredId === p.id ? 'fill-white' : ''}`} />}
                  {featuredId === p.id ? 'Destacada' : 'Destacar'}
                </button>
                <button
                  onClick={() => startEdit(p)}
                  className="flex items-center gap-1 text-[11px] font-bold rounded-full px-2.5 py-1 border border-border bg-white text-espresso hover:border-brand hover:text-brand transition-colors"
                  aria-label={`Editar ${p.name}`}
                >
                  <Pencil className="w-3 h-3" /> Editar
                </button>
                <button
                  onClick={() => removeProduct(p.id)}
                  onBlur={() => setDeleteArm(a => (a === p.id ? null : a))}
                  className={`flex items-center gap-1 p-1.5 rounded-lg transition-colors text-[11px] font-bold ${
                    deleteArm === p.id ? 'bg-red-600 text-white' : 'text-mocha hover:text-red-600 hover:bg-red-50'
                  }`}
                  aria-label={deleteArm === p.id ? `Confirmar eliminar ${p.name}` : `Eliminar ${p.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                  {deleteArm === p.id && 'Confirmar'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pb-2"><SaveBadge catalog={catalog} /></div>
      </>
      )}

      {tab === 'pedidos' && <OrdersTab products={products} onPendingChange={setPending} />}
      {tab === 'ventas' && <SalesTab products={products} configured={true} />}
      {tab === 'inventario' && <InventoryTab products={products} configured={true} />}
      {tab === 'resumen' && <SummaryTab products={products} configured={true} />}
      {tab === 'resenas' && <ReviewsTab onPendingChange={setPendingReviews} />}
      {tab === 'ajustes' && <SettingsTab products={products} />}

      {isDemoMode && (
        <div className="rounded-2xl border-2 border-dashed border-brand/50 bg-linen p-4 space-y-2">
          <p className="text-sm font-bold text-espresso flex items-center gap-1.5">
            <FlaskConical className="w-4 h-4 text-brand" /> Modo de prueba
          </p>
          <p className="text-xs text-mocha leading-relaxed">
            Todo funciona como en la tienda real, pero los datos (ventas, inventario, pedidos, catálogo, ajustes y fotos) se guardan solo
            en este navegador. Cuando conectes la base de datos, el panel pedirá correo y contraseña y empezará vacío.
          </p>
          <button
            onClick={() => {
              if (!resetArm) {
                setResetArm(true);
                return;
              }
              resetDemoData();
              window.location.reload();
            }}
            onBlur={() => setResetArm(false)}
            className={`w-full min-h-[44px] rounded-xl text-sm font-bold border transition-colors ${
              resetArm ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-600 border-red-200 hover:border-red-400'
            }`}
          >
            {resetArm ? 'Toca otra vez para borrar todo' : 'Borrar datos de prueba y empezar de cero'}
          </button>
        </div>
      )}

      <button
        onClick={onSignOut}
        className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-border bg-white text-espresso font-bold hover:border-brand hover:text-brand transition-colors"
      >
        <LogOut className="w-4 h-4" /> Cerrar sesión
      </button>
    </div>
  );
}

export default function Admin({ open, onClose, catalog }: AdminProps) {
  const [mode, setMode] = useState<Mode | null>(null);

  // Track the Supabase session: keep the panel open across reloads and on sign-out.
  useEffect(() => {
    if (!supabase) {
      setMode('login');
      return;
    }
    supabase.auth.getSession().then(({ data: { session } }) => {
      setMode(session ? 'panel' : 'login');
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setMode(session ? 'panel' : 'login');
    });
    return () => subscription.unsubscribe();
  }, []);

  if (!open || mode === null) return null;

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
    setMode('login');
  };

  return (
    <div className="fixed inset-0 z-[60] bg-espresso/60 backdrop-blur-sm grid place-items-center p-4 animate-fade-in" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Panel de administración"
        className="bg-bone rounded-3xl shadow-soft w-full max-w-md max-h-[90vh] overflow-hidden animate-pop-in relative"
        onClick={e => e.stopPropagation()}
      >
        {mode === 'login' ? (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full hover:bg-sand transition-colors z-10"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <div className="h-14 px-5 flex items-center justify-between border-b border-border">
            <p className="font-display font-bold text-lg flex items-center gap-2">
              Panel RomStil
              {isDemoMode && mode === 'panel' && (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-brand text-white rounded-full px-2 py-0.5">Prueba</span>
              )}
            </p>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-sand transition-colors" aria-label="Cerrar">
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
        {mode === 'login' ? (
          <EmailLogin onUnlock={() => setMode('panel')} onClose={onClose} />
        ) : (
          <AdminPanel catalog={catalog} onClose={onClose} onSignOut={signOut} />
        )}
      </div>
    </div>
  );
}
