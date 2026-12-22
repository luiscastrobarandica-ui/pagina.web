-- =====================================================================
-- Romstil · Esquema de base de datos para el panel de administración
-- Ejecuta TODO este archivo una sola vez en Supabase:
--   Dashboard → SQL Editor → New query → pegar → Run
-- Es idempotente: puedes volver a ejecutarlo sin perder datos.
-- =====================================================================

-- ---------- Tablas ----------
create table if not exists public.products (
  id              text primary key,              -- mismo id que el catálogo de la web (ej: seed-urb-1)
  name            text not null,
  category        text not null default '',
  price_cop       integer not null default 0 check (price_cop >= 0),
  promo_price_cop integer check (promo_price_cop is null or promo_price_cop >= 0),
  updated_at      timestamptz not null default now()
);

create table if not exists public.stock (
  product_id text not null references public.products(id) on delete cascade,
  color      text not null,
  size       text not null check (size in ('S','M','L','XL')),
  qty        integer not null default 0 check (qty >= 0),
  updated_at timestamptz not null default now(),
  primary key (product_id, color, size)
);

create table if not exists public.sales (
  id             uuid primary key default gen_random_uuid(),
  sold_at        timestamptz not null default now(),
  channel        text not null check (channel in ('tienda','web')),
  product_id     text references public.products(id) on delete set null,
  product_name   text not null,                  -- copia del nombre al momento de la venta
  color          text not null,
  size           text not null check (size in ('S','M','L','XL')),
  qty            integer not null check (qty > 0),
  unit_price_cop integer not null check (unit_price_cop >= 0),
  payment        text not null check (payment in ('Efectivo','Nequi','Llave Bre-B','Transferencia','Tarjeta','Otro')),
  note           text,
  from_stock     integer not null default 0 check (from_stock >= 0), -- unidades descontadas del inventario
  voided         boolean not null default false,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);

create index if not exists sales_sold_at_idx on public.sales (sold_at desc);

-- ---------- Inventario por tela (Polialgodón / Algodón pesado) ----------
-- El stock que ya existía queda como Polialgodón.
alter table public.stock add column if not exists fabric text not null default 'Polialgodón';
alter table public.sales add column if not exists fabric text not null default '';
do $$
begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.stock'::regclass and contype = 'p' and array_length(conkey, 1) = 3) then
    alter table public.stock drop constraint stock_pkey;
    alter table public.stock add constraint stock_pkey primary key (product_id, color, size, fabric);
  end if;
end $$;

-- ---------- Catálogo completo en la base de datos (lo ven todos los visitantes) ----------
alter table public.products add column if not exists tag        text;
alter table public.products add column if not exists image      text not null default '';
alter table public.products add column if not exists colors     text[] not null default array['Blanco','Negro'];
alter table public.products add column if not exists sizes      text[] not null default array['S','M','L','XL'];
alter table public.products add column if not exists rating     numeric(2,1) not null default 4.8;
alter table public.products add column if not exists reviews    integer not null default 0;
alter table public.products add column if not exists available  boolean not null default true;
alter table public.products add column if not exists sort_order integer not null default 0;

-- ---------- Seguridad (RLS): solo usuarios autenticados (admin) ----------
alter table public.products enable row level security;
alter table public.stock    enable row level security;
alter table public.sales    enable row level security;

drop policy if exists "admin all products" on public.products;
create policy "admin all products" on public.products
  for all to authenticated using (true) with check (true);

-- Cualquier visitante (anónimo) puede LEER el catálogo; solo el admin lo modifica.
drop policy if exists "public read products" on public.products;
create policy "public read products" on public.products
  for select to anon, authenticated using (true);

drop policy if exists "admin all stock" on public.stock;
create policy "admin all stock" on public.stock
  for all to authenticated using (true) with check (true);

drop policy if exists "admin all sales" on public.sales;
create policy "admin all sales" on public.sales
  for all to authenticated using (true) with check (true);

-- ---------- Registrar venta (descuenta inventario sin dejarlo negativo) ----------
-- p_product_id puede ser NULL para camisetas personalizadas (DTF): se usa p_product_name y no toca inventario.
drop function if exists public.register_sale(text, text, text, integer, integer, text, text, text, timestamptz);
drop function if exists public.register_sale(text, text, text, integer, integer, text, text, text, timestamptz, text);

create or replace function public.register_sale(
  p_product_id   text,
  p_color        text,
  p_size         text,
  p_qty          integer,
  p_unit_price   integer,
  p_channel      text,
  p_payment      text,
  p_note         text,
  p_sold_at      timestamptz,
  p_product_name text default null,
  p_fabric       text default 'Polialgodón'
) returns public.sales
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_name  text;
  v_avail integer;
  v_take  integer := 0;
  v_sale  public.sales;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para registrar ventas';
  end if;
  if p_qty is null or p_qty < 1 then
    raise exception 'La cantidad debe ser al menos 1';
  end if;

  if p_product_id is null then
    v_name := coalesce(nullif(trim(p_product_name), ''), 'Diseño DTF personalizado');
  else
    select name into v_name from public.products where id = p_product_id;
    if v_name is null then
      raise exception 'El diseño no existe en la base de datos (abre la pestaña Inventario para sincronizar el catálogo)';
    end if;

    -- Bloquea la fila de stock para evitar carreras entre dos ventas simultáneas
    select qty into v_avail from public.stock
     where product_id = p_product_id and color = p_color and size = p_size and fabric = p_fabric
     for update;

    v_take := least(coalesce(v_avail, 0), p_qty);

    if v_take > 0 then
      update public.stock
         set qty = qty - v_take, updated_at = now()
       where product_id = p_product_id and color = p_color and size = p_size and fabric = p_fabric;
    end if;
  end if;

  insert into public.sales (sold_at, channel, product_id, product_name, color, size, qty,
                            unit_price_cop, payment, note, from_stock, fabric)
  values (coalesce(p_sold_at, now()), p_channel, p_product_id, v_name, p_color, p_size, p_qty,
          p_unit_price, p_payment, nullif(trim(p_note), ''), v_take, coalesce(p_fabric, ''))
  returning * into v_sale;

  return v_sale;
end;
$$;

-- ---------- Anular venta (devuelve al inventario lo que se descontó) ----------
create or replace function public.void_sale(p_sale_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_sale public.sales;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para anular ventas';
  end if;

  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'La venta no existe';
  end if;
  if v_sale.voided then
    return; -- ya estaba anulada
  end if;

  update public.sales set voided = true where id = p_sale_id;

  if v_sale.from_stock > 0 and v_sale.product_id is not null then
    insert into public.stock (product_id, color, size, fabric, qty)
    values (v_sale.product_id, v_sale.color, v_sale.size, coalesce(nullif(v_sale.fabric, ''), 'Polialgodón'), v_sale.from_stock)
    on conflict (product_id, color, size, fabric)
    do update set qty = public.stock.qty + excluded.qty, updated_at = now();
  end if;
end;
$$;

grant execute on function public.register_sale(text, text, text, integer, integer, text, text, text, timestamptz, text, text) to authenticated;
grant execute on function public.void_sale(uuid) to authenticated;


-- ---------- Imágenes del catálogo (Supabase Storage) ----------
-- Bucket público: cualquiera ve las fotos, solo el admin sube/borra.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "admin upload product images" on storage.objects;
create policy "admin upload product images" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images');

drop policy if exists "admin update product images" on storage.objects;
create policy "admin update product images" on storage.objects
  for update to authenticated using (bucket_id = 'product-images');

drop policy if exists "admin delete product images" on storage.objects;
create policy "admin delete product images" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images');

drop policy if exists "public read product images" on storage.objects;
create policy "public read product images" on storage.objects
  for select to anon, authenticated using (bucket_id = 'product-images');

-- ---------- Ajustes de la tienda (WhatsApp, Nequi, Bre-B, QR, contacto) ----------
create table if not exists public.settings (
  id         integer primary key default 1 check (id = 1),  -- una sola fila
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.settings enable row level security;

drop policy if exists "public read settings" on public.settings;
create policy "public read settings" on public.settings
  for select to anon, authenticated using (true);

drop policy if exists "admin write settings" on public.settings;
create policy "admin write settings" on public.settings
  for all to authenticated using (true) with check (true);


-- ---------- Pedidos de la web (quedan pendientes hasta que el admin los confirma) ----------
create table if not exists public.orders (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,                    -- RS-4F7K2, va en el mensaje de WhatsApp
  created_at timestamptz not null default now(),
  status     text not null default 'pendiente' check (status in ('pendiente','confirmado','cancelado')),
  customer   jsonb not null default '{}'::jsonb,      -- nombre, celular, ciudad, dirección, empresa, NIT…
  items      jsonb not null default '[]'::jsonb,      -- productos del pedido (sin imágenes)
  subtotal   integer not null default 0 check (subtotal >= 0),
  payment    text not null default '',
  updated_at timestamptz not null default now(),
  -- límites para evitar abusos desde la web pública
  constraint orders_size_ck check (octet_length(customer::text) < 4000 and octet_length(items::text) < 30000)
);

create index if not exists orders_created_idx on public.orders (created_at desc);

alter table public.orders enable row level security;

-- Los clientes (anónimos) solo pueden CREAR pedidos pendientes; no pueden leer ni cambiar ninguno.
drop policy if exists "public create orders" on public.orders;
create policy "public create orders" on public.orders
  for insert to anon, authenticated with check (status = 'pendiente');

drop policy if exists "admin all orders" on public.orders;
create policy "admin all orders" on public.orders
  for all to authenticated using (true) with check (true);

-- ---------- Estado del pedido (el cliente lo consulta con su código) ----------
alter table public.orders add column if not exists stage text not null default 'recibido';
alter table public.orders drop constraint if exists orders_stage_ck;
alter table public.orders add constraint orders_stage_ck
  check (stage in ('recibido','produccion','listo','enviado','entregado'));

-- Solo devuelve el estado, nunca los datos del cliente.
create or replace function public.order_status(p_code text)
returns table (code text, status text, stage text, created_at timestamptz, updated_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select o.code, o.status, o.stage, o.created_at, o.updated_at
    from public.orders o
   where upper(o.code) = upper(trim(p_code))
   limit 1;
$$;
grant execute on function public.order_status(text) to anon, authenticated;

-- ---------- Visitas (un contador por día; no guarda datos de las personas) ----------
create table if not exists public.visits (
  day   date primary key,
  views integer not null default 0
);
alter table public.visits enable row level security;
drop policy if exists "admin read visits" on public.visits;
create policy "admin read visits" on public.visits for select to authenticated using (true);

create or replace function public.log_visit()
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.visits (day, views)
  values ((now() at time zone 'America/Bogota')::date, 1)
  on conflict (day) do update set views = public.visits.views + 1;
$$;
grant execute on function public.log_visit() to anon, authenticated;

-- ---------- Permisos de acceso a la API ----------
-- Los proyectos nuevos de Supabase pueden no exponer las tablas automáticamente.
-- Estos permisos solo abren la puerta; las políticas RLS de arriba deciden qué puede hacer cada quien.
grant usage on schema public to anon, authenticated;
grant select on public.products, public.settings to anon;
grant insert on public.orders to anon;
grant select, insert, update, delete on public.products, public.stock, public.sales, public.settings, public.orders to authenticated;
grant select on public.visits to authenticated;

-- ---------- Reseñas de clientes ----------
-- Cualquiera puede ESCRIBIR una reseña, pero solo se publica cuando el admin la aprueba.
create table if not exists public.reviews (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  name         text not null check (char_length(name) between 2 and 60),
  city         text not null default '' check (char_length(city) <= 60),
  rating       integer not null check (rating between 1 and 5),
  comment      text not null check (char_length(comment) between 5 and 600),
  product_id   text,
  product_name text not null default '' check (char_length(product_name) <= 120),
  approved     boolean not null default false,
  reply        text not null default '' check (char_length(reply) <= 600)
);

create index if not exists reviews_created_idx on public.reviews (created_at desc);

alter table public.reviews enable row level security;

drop policy if exists "public read approved reviews" on public.reviews;
create policy "public read approved reviews" on public.reviews
  for select to anon using (approved);

drop policy if exists "public create reviews" on public.reviews;
create policy "public create reviews" on public.reviews
  for insert to anon, authenticated with check (approved = false and reply = '');

drop policy if exists "admin all reviews" on public.reviews;
create policy "admin all reviews" on public.reviews
  for all to authenticated using (true) with check (true);

grant select, insert on public.reviews to anon;
grant select, insert, update, delete on public.reviews to authenticated;

-- ---------- Fotos en las reseñas ----------
alter table public.reviews add column if not exists photos text[] not null default '{}';
alter table public.reviews drop constraint if exists reviews_photos_ck;
alter table public.reviews add constraint reviews_photos_ck check (cardinality(photos) <= 3);

-- Los clientes solo pueden adjuntar fotos subidas a la carpeta de reseñas de esta tienda.
drop policy if exists "public create reviews" on public.reviews;
create policy "public create reviews" on public.reviews
  for insert to anon, authenticated with check (
    approved = false and reply = ''
    and (cardinality(photos) = 0
         or array_to_string(photos, ' ') ~ '^(https://[a-z0-9.-]+/storage/v1/object/public/review-photos/resenas/[A-Za-z0-9._-]+( |$))+$')
  );

-- Bucket público para las fotos de las reseñas: máx. 3 MB por foto y solo imágenes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "public upload review photos" on storage.objects;
create policy "public upload review photos" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'review-photos' and name like 'resenas/%');

drop policy if exists "public read review photos" on storage.objects;
create policy "public read review photos" on storage.objects
  for select to anon, authenticated using (bucket_id = 'review-photos');

drop policy if exists "admin delete review photos" on storage.objects;
create policy "admin delete review photos" on storage.objects
  for delete to authenticated using (bucket_id = 'review-photos');

-- ---------- Horario de atención ----------
-- Cambia el horario de ejemplo por el real (solo si aún tiene el de ejemplo; no toca uno que hayas editado).
update public.settings
   set data = jsonb_set(data, '{hours}', to_jsonb('Lunes a sábado · 8:00 a. m. – 6:00 p. m.'::text)), updated_at = now()
 where id = 1 and data->>'hours' = 'Lun a Sáb · 9 am – 6 pm';

-- ---------- Ventas de DTF por metro ----------
-- Registro aparte de las camisetas: cliente, metros, si lleva montaje (planchado en la prenda) y precio.
create table if not exists public.dtf_sales (
  id            uuid primary key default gen_random_uuid(),
  sold_at       timestamptz not null default now(),
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 80),
  meters        numeric(6,2) not null check (meters > 0 and meters <= 1000),
  mounting      boolean not null default false,
  price_cop     integer not null check (price_cop >= 0),
  payment       text not null check (payment in ('Efectivo','Nequi','Llave Bre-B','Transferencia','Tarjeta','Otro')),
  note          text check (note is null or char_length(note) <= 300),
  voided        boolean not null default false,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists dtf_sales_sold_at_idx on public.dtf_sales (sold_at desc);
alter table public.dtf_sales enable row level security;
drop policy if exists "admin manage dtf sales" on public.dtf_sales;
create policy "admin manage dtf sales" on public.dtf_sales
  for all to authenticated using (true) with check (true);
grant select, insert, update on public.dtf_sales to authenticated;
