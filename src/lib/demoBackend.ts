/**
 * TEST MODE backend: used only while no real Supabase project is connected.
 * It answers the same REST / RPC / Auth requests the app makes, and keeps the data in this browser
 * (localStorage, or memory if storage is blocked). Nothing leaves the device.
 */

type Row = Record<string, unknown>;
interface DemoDb {
  products: Row[];
  stock: Row[];
  sales: Row[];
  orders: Row[];
  settings: Row[];
  visits: Row[];
  reviews: Row[];
  dtf_sales: Row[];
}

const KEY = 'romstil_demo_db_v1';
const EMPTY: DemoDb = { products: [], stock: [], sales: [], orders: [], settings: [], visits: [], reviews: [], dtf_sales: [] };
let memory: DemoDb | null = null;
/** false when the browser blocks storage (private mode, embedded previews): data then lives in memory only. */
let persist = true;

const fresh = (): DemoDb => JSON.parse(JSON.stringify(EMPTY)) as DemoDb;

function load(): DemoDb {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    memory = raw ? { ...fresh(), ...(JSON.parse(raw) as DemoDb) } : fresh();
  } catch {
    persist = false;
    memory = fresh();
  }
  return memory;
}

function save(db: DemoDb): string | null {
  memory = db;
  if (!persist) return null;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return null;
  } catch (e) {
    const full = e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22);
    if (!full) {
      persist = false; // storage not available: keep working in memory
      return null;
    }
    return 'El almacenamiento del navegador está lleno. Usa fotos más livianas o pulsa “Borrar datos de prueba”.';
  }
}

/** Removes every test-mode record (and the copies the shop cached from them). */
export function resetDemoData(): void {
  memory = fresh();
  try {
    localStorage.removeItem(KEY);
    Object.keys(localStorage)
      .filter(k => k.startsWith('romstil_') || k.startsWith('sb-'))
      .forEach(k => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;

const PK: Record<keyof DemoDb, string[]> = {
  products: ['id'],
  stock: ['product_id', 'color', 'size', 'fabric'],
  sales: ['id'],
  orders: ['id'],
  settings: ['id'],
  visits: ['day'],
  reviews: ['id'],
  dtf_sales: ['id'],
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function pgError(message: string, code = 'P0001', status = 400): Response {
  return json({ code, message, details: null, hint: null }, status);
}

/** PostgREST filter value → predicate (supports eq / in, which is all the app uses). */
function parseFilter(raw: string): (v: unknown) => boolean {
  if (raw.startsWith('eq.')) {
    const want = raw.slice(3);
    return v => String(v) === want;
  }
  if (raw.startsWith('in.(') && raw.endsWith(')')) {
    const list = raw
      .slice(4, -1)
      .split(',')
      .map(s => s.trim().replace(/^"|"$/g, ''));
    return v => list.includes(String(v));
  }
  return () => true;
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function applyQuery(rows: Row[], q: URLSearchParams, headers: Headers): Row[] {
  let out = rows.filter(r => {
    for (const [k, v] of q.entries()) {
      if (RESERVED.has(k)) continue;
      if (!parseFilter(v)(r[k])) return false;
    }
    return true;
  });
  const order = q.get('order');
  if (order) {
    const keys = order.split(',').map(p => {
      const [col, dir] = p.split('.');
      return { col, desc: dir === 'desc' };
    });
    out = [...out].sort((a, b) => {
      for (const { col, desc } of keys) {
        const x = a[col] as string | number;
        const y = b[col] as string | number;
        if (x === y) continue;
        const c = x == null ? 1 : y == null ? -1 : x < y ? -1 : 1;
        return desc ? -c : c;
      }
      return 0;
    });
  }
  let offset = Number(q.get('offset') ?? 0);
  let limit = q.has('limit') ? Number(q.get('limit')) : Infinity;
  const range = headers.get('range');
  if (range && /^\d+-\d+$/.test(range)) {
    const [a, b] = range.split('-').map(Number);
    offset = a;
    limit = b - a + 1;
  }
  return out.slice(offset, offset + limit);
}

function samePk(table: keyof DemoDb, a: Row, b: Row, conflict?: string | null): boolean {
  const cols = conflict ? conflict.split(',') : PK[table];
  return cols.every(c => String(a[c]) === String(b[c]));
}

const DEMO_USER = {
  id: '00000000-0000-4000-8000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'prueba@romstil.local',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};

function b64url(o: unknown): string {
  return btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function session() {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
  const token = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: DEMO_USER.id, role: 'authenticated', email: DEMO_USER.email, exp })}.demo`;
  return { access_token: token, token_type: 'bearer', expires_in: exp - Math.floor(Date.now() / 1000), expires_at: exp, refresh_token: 'demo-refresh', user: DEMO_USER };
}

async function bodyOf(req: Request): Promise<unknown> {
  const text = await req.text();
  return text ? JSON.parse(text) : null;
}

/* ---------- RPC: same rules as supabase/schema.sql ---------- */

function registerSale(db: DemoDb, p: Row): Response {
  const qty = Number(p.p_qty);
  if (!(qty > 0)) return pgError('La cantidad debe ser mayor que cero');
  const productId = (p.p_product_id as string | null) ?? null;
  let name = (p.p_product_name as string | null) ?? 'Diseño personalizado (DTF)';
  let fromStock = 0;
  if (productId) {
    const prod = db.products.find(r => r.id === productId);
    if (!prod) return pgError('Producto no encontrado');
    name = String(prod.name);
    const fabric = (p.p_fabric as string) || 'Polialgodón';
    const st = db.stock.find(r => r.product_id === productId && r.color === p.p_color && r.size === p.p_size && (r.fabric ?? 'Polialgodón') === fabric);
    if (st) {
      fromStock = Math.min(Number(st.qty), qty);
      st.qty = Number(st.qty) - fromStock;
    }
  }
  const sale: Row = {
    id: uuid(),
    sold_at: (p.p_sold_at as string) || new Date().toISOString(),
    channel: p.p_channel,
    product_id: productId,
    product_name: name,
    color: p.p_color,
    size: p.p_size,
    qty,
    unit_price_cop: Number(p.p_unit_price),
    payment: p.p_payment,
    note: p.p_note ?? null,
    from_stock: fromStock,
    fabric: (p.p_fabric as string) ?? '',
    voided: false,
    created_by: DEMO_USER.id,
    created_at: new Date().toISOString(),
  };
  db.sales.push(sale);
  const err = save(db);
  return err ? pgError(err) : json(sale);
}

function voidSale(db: DemoDb, p: Row): Response {
  const sale = db.sales.find(s => s.id === p.p_sale_id);
  if (!sale) return pgError('Venta no encontrada');
  if (sale.voided) return json(null, 204);
  sale.voided = true;
  const n = Number(sale.from_stock);
  if (sale.product_id && n > 0) {
    const fabric = (sale.fabric as string) || 'Polialgodón';
    const st = db.stock.find(r => r.product_id === sale.product_id && r.color === sale.color && r.size === sale.size && (r.fabric ?? 'Polialgodón') === fabric);
    if (st) st.qty = Number(st.qty) + n;
    else db.stock.push({ product_id: sale.product_id, color: sale.color, size: sale.size, fabric, qty: n, updated_at: new Date().toISOString() });
  }
  const err = save(db);
  return err ? pgError(err) : json(null, 204);
}

/* ---------- fetch handler ---------- */

export const demoFetch: typeof fetch = async (input, init) => {
  const req = new Request(input, init);
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();

  // Auth: any email/password opens the test panel
  if (path.startsWith('/auth/v1/')) {
    if (path === '/auth/v1/token') return json(session());
    if (path === '/auth/v1/user') return json(DEMO_USER);
    if (path === '/auth/v1/logout') return json(null, 204);
    return json({});
  }

  const db = load();

  if (path.startsWith('/rest/v1/rpc/')) {
    const fn = path.slice('/rest/v1/rpc/'.length);
    const p = ((await bodyOf(req)) ?? {}) as Row;
    if (fn === 'register_sale') return registerSale(db, p);
    if (fn === 'void_sale') return voidSale(db, p);
    if (fn === 'order_status') {
      const code = String(p.p_code ?? '').trim().toUpperCase();
      const o = db.orders.find(r => String(r.code).toUpperCase() === code);
      return json(o ? [{ code: o.code, status: o.status, stage: o.stage ?? 'recibido', created_at: o.created_at, updated_at: o.updated_at ?? o.created_at }] : []);
    }
    if (fn === 'log_visit') {
      const day = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
      const v = db.visits.find(r => r.day === day);
      if (v) v.views = Number(v.views) + 1;
      else db.visits.push({ day, views: 1 });
      save(db);
      return json(null, 204);
    }
    return pgError(`Función ${fn} no existe`, 'PGRST202', 404);
  }

  if (path.startsWith('/rest/v1/')) {
    const table = path.slice('/rest/v1/'.length) as keyof DemoDb;
    if (!(table in db)) return pgError(`Tabla ${table} no existe`, 'PGRST205', 404);
    const q = url.searchParams;
    const prefer = req.headers.get('prefer') ?? '';
    const wantsObject = (req.headers.get('accept') ?? '').includes('vnd.pgrst.object');

    if (method === 'GET' || method === 'HEAD') {
      const rows = applyQuery(db[table], q, req.headers);
      if (wantsObject) {
        if (rows.length === 1) return json(rows[0]);
        return json({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: null, hint: null }, 406);
      }
      return json(rows);
    }

    if (method === 'POST') {
      const body = await bodyOf(req);
      const incoming = (Array.isArray(body) ? body : [body]) as Row[];
      const conflict = q.get('on_conflict');
      const ignore = prefer.includes('ignore-duplicates');
      const merge = prefer.includes('merge-duplicates');
      const written: Row[] = [];
      for (const row of incoming) {
        if (table === 'orders' && row.status !== 'pendiente') return pgError('new row violates row-level security policy', '42501', 403);
        if (table === 'reviews' && (row.approved || row.reply)) return pgError('new row violates row-level security policy', '42501', 403);
        const i = db[table].findIndex(r => samePk(table, r, row, conflict));
        if (i >= 0) {
          if (ignore) continue;
          if (!merge && !conflict) return pgError('duplicate key value violates unique constraint', '23505', 409);
          db[table][i] = { ...db[table][i], ...row };
          written.push(db[table][i]);
        } else {
          const fresh: Row = { ...row };
          if ((table === 'sales' || table === 'orders' || table === 'reviews' || table === 'dtf_sales') && !fresh.id) fresh.id = uuid();
          if (table === 'dtf_sales' && !fresh.sold_at) fresh.sold_at = new Date().toISOString();
          if (table === 'dtf_sales' && fresh.voided === undefined) fresh.voided = false;
          if (table === 'reviews' && !fresh.created_at) fresh.created_at = new Date().toISOString();
          if (table === 'orders' && !fresh.created_at) fresh.created_at = new Date().toISOString();
          db[table].push(fresh);
          written.push(fresh);
        }
      }
      const err = save(db);
      if (err) return pgError(err, '53100', 507);
      return prefer.includes('return=representation') ? json(written, 201) : json(null, 201);
    }

    if (method === 'PATCH') {
      const patch = ((await bodyOf(req)) ?? {}) as Row;
      const hit = applyQuery(db[table], q, new Headers());
      hit.forEach(r => Object.assign(r, patch));
      const err = save(db);
      if (err) return pgError(err, '53100', 507);
      return prefer.includes('return=representation') ? json(hit) : json(null, 204);
    }

    if (method === 'DELETE') {
      const hit = new Set(applyQuery(db[table], q, new Headers()));
      db[table] = db[table].filter(r => !hit.has(r));
      if (table === 'products') {
        const ids = new Set(db.products.map(p => p.id));
        db.stock = db.stock.filter(s => ids.has(s.product_id)); // same as ON DELETE CASCADE
        db.sales.forEach(s => {
          if (s.product_id && !ids.has(s.product_id)) s.product_id = null; // ON DELETE SET NULL
        });
      }
      const err = save(db);
      if (err) return pgError(err, '53100', 507);
      return json(null, 204);
    }
  }

  return json({ message: 'No disponible en modo de prueba' }, 404);
};
