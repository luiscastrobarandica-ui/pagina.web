-- =====================================================================
-- Catálogo RomStil · Colección 2027 (fotos de Canva)
-- Pega TODO este archivo en Supabase → Editor SQL y pulsa Ejecutar.
-- 1) Quita las 5 camisetas de ejemplo (Urbana Sunset, Street Glow, Lino Minimal, Neon Kult, Retro Vhs).
-- 2) Agrega las 12 camisetas nuevas. "Tu Idea Aquí" se queda.
-- Se puede ejecutar varias veces sin duplicar nada.
-- =====================================================================

delete from public.products
 where id in ('seed-urb-1','seed-urb-2','seed-min-1','seed-geek-1','seed-retro-1');

insert into public.products
  (id, name, category, price_cop, promo_price_cop, tag, image, colors, sizes, rating, reviews, available, sort_order)
values
  ('rs-retrato-floral', 'Retrato en Flores', 'Personalizables', 59900, null, 'Personalizado', 'catalogo/retrato-floral.jpg', array['Negro'], array['S','M','L','XL'], 0, 0, true, 0),
  ('rs-yo-amo-cerro-grande', 'Yo Amo Cerro Grande', 'Plato 400 Años', 59900, null, null, 'catalogo/yo-amo-cerro-grande.jpg', array['Blanco'], array['S','M','L','XL'], 0, 0, true, 1),
  ('rs-cerro-grande-muelle', 'Cerro Grande Muelle', 'Plato 400 Años', 59900, null, null, 'catalogo/cerro-grande-muelle.jpg', array['Blanco'], array['S','M','L','XL'], 0, 0, true, 2),
  ('rs-plato-magdalena-sunset', 'Plato Magdalena Sunset', 'Plato 400 Años', 59900, null, null, 'catalogo/plato-magdalena-sunset.jpg', array['Negro'], array['S','M','L','XL'], 0, 0, true, 3),
  ('rs-plato-iglesia-azul', 'Plato Grabado Azul', 'Retro', 59900, null, null, 'catalogo/plato-iglesia-azul.jpg', array['Blanco'], array['S','M','L','XL'], 0, 0, true, 4),
  ('rs-plato-400-verde', 'Plato 400 Verde', 'Plato 400 Años', 59900, null, null, 'catalogo/plato-400-verde.jpg', array['Blanco'], array['S','M','L','XL'], 0, 0, true, 5),
  ('rs-plato-iglesia-nocturna', 'Plato Iglesia Nocturna', 'Plato 400 Años', 59900, null, null, 'catalogo/plato-iglesia-nocturna.jpg', array['Negro'], array['S','M','L','XL'], 0, 0, true, 6),
  ('rs-plato-1626-tierra-de-leyenda', 'Plato 1626 Tierra de Leyenda', 'Urbano', 59900, null, null, 'catalogo/plato-1626-tierra-de-leyenda.jpg', array['Beige Arena'], array['S','M','L','XL'], 0, 0, true, 7),
  ('rs-festival-wilson-choperena', 'Festival Wilson Choperena', 'Plato 400 Años', 59900, null, null, 'catalogo/festival-wilson-choperena.jpg', array['Negro'], array['S','M','L','XL'], 0, 0, true, 8),
  ('rs-tierra-de-mujeres-bellas', 'Tierra de Mujeres Bellas', 'Plato 400 Años', 59900, null, null, 'catalogo/tierra-de-mujeres-bellas.jpg', array['Blanco'], array['S','M','L','XL'], 0, 0, true, 9),
  ('rs-plato-400-leyenda', 'Plato 400 Leyenda', 'Plato 400 Años', 59900, null, null, 'catalogo/plato-400-leyenda.jpg', array['Blanco'], array['S','M','L','XL'], 0, 0, true, 10),
  ('rs-plato-paisaje-verde', 'Plato Paisaje Verde', 'Minimalista', 59900, null, null, 'catalogo/plato-paisaje-verde.jpg', array['Blanco'], array['S','M','L','XL'], 0, 0, true, 11)
on conflict (id) do update set
  name = excluded.name, category = excluded.category, image = excluded.image,
  colors = excluded.colors, sort_order = excluded.sort_order, updated_at = now();

-- "Tu Idea Aquí" va al final del catálogo
update public.products set sort_order = 12 where id = 'seed-pers-1';

-- Camiseta de la portada: "Yo Amo Cerro Grande" (solo si la destacada era una de ejemplo o no había ninguna)
insert into public.settings (id, data) values (1, '{}'::jsonb) on conflict (id) do nothing;
update public.settings
   set data = jsonb_set(data, '{featuredId}', to_jsonb('rs-yo-amo-cerro-grande'::text)), updated_at = now()
 where id = 1
   and coalesce(data->>'featuredId', '') in ('', 'seed-urb-1','seed-urb-2','seed-min-1','seed-geek-1','seed-retro-1');
