# Romstil · Web DTF (versión corregida)

## Funcionalidades (todas conservadas)
- Catálogo con filtros por categoría, colores, tallas, promos con % de descuento y productos agotados.
- Estudio DTF en vivo: color base, frente/espalda, subir imagen, texto con tipografía y tinta, 3 ubicaciones, escala, talla y precio automático.
- Carrito lateral (se guarda en el dispositivo) con pago por Nequi, Llave Bre-B y Efectivo + pedido por WhatsApp.
- Cotizador mayorista de 1 a 500 unidades con descuentos por volumen.
- Moneda COP / USD.
- Panel Admin (Supabase Auth): Ventas, Inventario, Resumen y Catálogo, con descargas a Excel.
- **Catálogo compartido en Supabase**: lo que cambias en Admin → Catálogo (agregar, precios, promos,
  disponible/agotado, eliminar, fotos) se guarda solo y lo ven todos los clientes. Las fotos subidas van a
  Supabase Storage (bucket `product-images`). Sin conexión, la web muestra la última copia guardada.
- La primera vez que entres al Admin con la base vacía, tu catálogo actual se publica automáticamente.

## Modo de prueba (mientras no conectes la base de datos)
El código **no trae ninguna base de datos conectada**. Mientras sea así, la web funciona en **modo de prueba**:
- Toca el escudo 🛡️ → **Entrar al panel de prueba** (sin contraseña) y prueba todo: pedidos, ventas, inventario, resumen,
  catálogo, destacada, promociones, ajustes, QR, certificado y fotos de camisetas.
- Los cambios se ven en la tienda **en ese mismo navegador** (por ejemplo, haz un pedido desde el carrito y aparece en Pedidos).
- Todo se guarda solo en ese navegador; nadie más lo ve. En el panel, **Borrar datos de prueba** deja todo de cero.
- Cuando conectes la base de datos (abajo), el modo de prueba se apaga solo: el panel pide correo y contraseña y empieza vacío.
- Ojo: si publicas la web sin conectar la base de datos, cualquier visitante también podría abrir el panel de prueba
  (solo vería y cambiaría su propia copia, no la de los demás). Conéctala antes de anunciar la web.

## Conectar la base de datos (Supabase, gratis)

### 1. Crear el proyecto — en supabase.com
1. Entra a **supabase.com** → *Start your project* → crea tu cuenta (puede ser con GitHub).
2. **New project**: nombre `romstil`, una contraseña de base de datos (guárdala), región **South America (São Paulo)**, plan **Free**.
   Espera 1–2 minutos a que se cree.

### 2. Crear las tablas — en Supabase → SQL Editor
1. Menú izquierdo → **SQL Editor** → **New query**.
2. Abre el archivo `supabase/schema.sql` de este proyecto, copia **todo** el contenido, pégalo y pulsa **Run**.
3. Debe decir *Success. No rows returned*. (Se puede volver a ejecutar sin perder datos, por ejemplo después de una actualización.)

### 3. Crear tu usuario administrador — en Supabase → Authentication
1. **Authentication → Users → Add user → Create new user**.
2. Escribe tu correo y una contraseña segura y marca **Auto Confirm User**.
3. **MUY IMPORTANTE:** en **Authentication → Sign In / Providers** (o *Settings*) desactiva **Allow new users to sign up**.
   Si queda activado, cualquier persona podría crearse una cuenta y entrar a tu panel.

### 4. Copiar los 2 datos de conexión — en Supabase → Project Settings
1. Botón **Connect** (arriba) o **Project Settings → API / API Keys**.
2. Copia el **Project URL** (`https://xxxx.supabase.co`) y la clave pública **anon** / **publishable** (`sb_publishable_…` o `eyJ…`).
3. **Nunca uses la clave `service_role` / `secret`**: esa da control total y no debe ir en la web.

### 5. Guardar esos datos en GitHub — en tu repositorio → Settings
1. Abre tu repositorio `Pagina-web` en github.com → **Settings → Secrets and variables → Actions → New repository secret**.
2. Crea dos secretos (nombre exacto, en mayúsculas):
   - `VITE_SUPABASE_URL` → el Project URL
   - `VITE_SUPABASE_ANON_KEY` → la clave anon / publishable
3. En **Settings → Pages**, en *Source* elige **GitHub Actions**.

## Subir la web — en github.com
1. Descomprime el zip. Vas a subir **el contenido** de la carpeta `project` (no la carpeta en sí), **sin** `node_modules` ni `dist`.
2. En tu repositorio: **Add file → Upload files**, arrastra todos los archivos y carpetas (incluida la carpeta oculta `.github`;
   en Mac se muestran los ocultos con Cmd + Shift + punto) → **Commit changes** en la rama `main`.
3. Ve a la pestaña **Actions**: el proceso *Deploy to GitHub Pages* tarda 1–2 minutos. Cuando tenga ✅ verde, la web está en
   `https://TU-USUARIO.github.io/Pagina-web/`.
4. Abre la web, toca el escudo 🛡️, entra con el usuario del paso 3 y ve a **Ajustes** para poner tu WhatsApp, Nequi, QR, etc.
   La primera vez que entras, el catálogo se publica solo en la base de datos.

**Si cambias los secretos** (por ejemplo, otro proyecto de Supabase): en **Actions → Deploy to GitHub Pages → Run workflow** para volver a publicar.

**Plan gratis de Supabase:** si el proyecto pasa una semana sin uso, Supabase lo pausa. Entra a supabase.com y pulsa **Restore project**.

## Probar en tu computador (opcional)
Requiere Node.js 20 o superior.
```
npm ci
cp .env.example .env    # y pon tus datos de Supabase en .env (sin .env, funciona sin base de datos)
npm run dev             # abre http://localhost:5173/Pagina-web/
```

## Ajustes de la tienda (sin tocar código)
En **Admin → Ajustes** cambias: número de WhatsApp, celular Nequi, llave Bre-B, tus **QR reales** de Nequi y Bre-B
(se suben como imagen), tasa del dólar, correo, horario y texto de envíos. Se guardan en Supabase y se ven en la web al instante.
Mientras no subas un QR, el cliente solo ve el número/llave para copiar (no se muestra un QR falso).

## Certificado bancario para empresas
En **Admin → Ajustes → Certificado bancario para empresas** subes tu certificado (PDF, JPG o PNG, máx. 5 MB) y pulsas
**Guardar ajustes**. Desde ese momento:
- En el carrito, si el cliente elige **Soy empresa**, llena razón social, NIT (y correo de factura opcional) y le aparece
  **Descargar certificado bancario**.
- El pedido por WhatsApp incluye los datos de la empresa y el enlace al certificado, así queda en el chat.
- En el cotizador mayorista aparece el botón "¿Eres empresa? Descarga nuestro certificado bancario".
El archivo queda en un enlace público: súbelo solo si es el que normalmente compartes con clientes.

## Camiseta destacada y promociones
- **Destacada:** en Admin → Catálogo toca ⭐ **Destacar** en la camiseta que quieras en la portada
  (con su precio, descuento, colores, tallas y botón de compra).
- **Promoción:** en Admin → Ajustes → *Promoción en la web* activa la promo, escribe título y detalle,
  pon fecha de fin (opcional) y elige a dónde lleva el botón. Sale en una franja arriba de toda la web y en la portada,
  con cuenta regresiva, y se apaga sola al terminar la fecha.
- **Descuento para todo el catálogo:** en Admin → Catálogo aplicas un % a todas las camisetas (o los quitas) en dos toques.

## Estudio de personalización
Frente y espalda en la misma camiseta (precio de ambos), arrastrar el diseño, ubicación nueva "Espalda Alta",
tamaño de impresión en cm, aviso de baja resolución, 5 tipografías, frases rápidas, aviso si la tinta no se ve
sobre el color de la camiseta, cantidad y desglose de precio.

## Logo de la marca

- El logo RomStil ("Moda con identidad") está en el encabezado, el pie de página, el ícono de la pestaña y la imagen al compartir el enlace.
- Archivos: `src/assets/logo.webp` (web), `public/logo.png` y `public/favicon.png`. Para cambiarlo, reemplaza esos archivos con el mismo nombre.

## Fotos reales de tus camisetas

1. Toma fotos de tus camisetas lisas, de frente y de espalda, con fondo liso y buena luz (camiseta estirada, centrada, sin modelo).
2. Entra a **Admin → Ajustes → Fotos reales de tus camisetas**, elige el color y el lado, y sube la foto.
3. Con los controles Tamaño / Izquierda-derecha / Arriba-abajo, encaja la camiseta dentro de la silueta naranja para que los recuadros queden sobre el pecho o la espalda.
4. Pulsa **Guardar ajustes**. Desde ese momento el estudio y el carrito muestran la foto real con el diseño del cliente encima, sombreado con los pliegues de la tela.
- Los colores sin foto siguen viéndose con el dibujo.

## Logo bolsillero y camiseta realista

- En el estudio, la ubicación **Logo Bolsillero** (hasta 10×10 cm, en el pecho izquierdo de quien la usa).
- Botón **Combo uniforme**: pone tu logo pequeño al frente y el mismo diseño grande en la espalda con un toque.
- El cotizador mayorista pregunta el tipo de estampado (logo bolsillero, bolsillero + espalda, frente, frente + espalda) y lo incluye en el WhatsApp.
- La camiseta del estudio y del carrito tiene tela con textura, pliegues, sombras, cuello acanalado y costuras; el estampado sigue los pliegues de la tela.

## Pedidos pendientes

- Cada pedido que un cliente envía por WhatsApp desde el carrito queda guardado en **Admin → Pedidos** con un código (ej. `RS-ZX73ET`), que también aparece en el mensaje de WhatsApp.
- Cuando el cliente pague, pulsa **Confirmar y registrar venta**: cada producto se registra como venta "Web / WhatsApp" con su medio de pago y se descuenta del inventario. Si falla a mitad, puedes repetirlo: no se duplica.
- **Cancelar** (dos toques) lo pasa a Cancelados; desde ahí se puede volver a pendiente.
- Si el cliente envía el mismo pedido dos veces el mismo día, se guarda una sola vez.
- Los clientes solo pueden crear pedidos: nunca pueden ver los de otros.
- En **Ventas** puedes registrar a mano un **Diseño personalizado (DTF)**: escribes la descripción y no descuenta inventario.

## Otras funciones
- Carrito con **datos de entrega** (nombre, celular, ciudad, dirección o "recojo en el taller"); el pedido por WhatsApp
  llega completo y no se envía si faltan datos. Los datos se recuerdan en el dispositivo del cliente.
- **Editar** camisetas existentes desde Admin → Catálogo (nombre, foto, categoría, colores, tallas, etiqueta, promo).
- Menú de secciones en celular.

## Dominio propio (Namecheap)

1. **GitHub → Settings → Secrets and variables → Actions → pestaña Variables → New repository variable**
   - Nombre: `CUSTOM_DOMAIN` · Valor: tu dominio sin https (ej. `romstil.co`).
2. **Namecheap → Domain List → Manage → Advanced DNS.** Borra los registros que trae por defecto (parking) y crea:
   - 4 registros **A**, Host `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - 1 registro **CNAME**, Host `www`, Valor: `romstil234.github.io.` (tu usuario de GitHub)
3. **GitHub → Settings → Pages → Custom domain:** escribe el dominio y pulsa Save. Cuando el chequeo DNS salga en verde, marca **Enforce HTTPS** (puede tardar hasta 24 h la primera vez).
4. **Vuelve a publicar:** Actions → Deploy to GitHub Pages → Run workflow.
5. **Supabase → Authentication → URL Configuration:** pon `https://tu-dominio/` en *Site URL* (así los correos de recuperar contraseña llevan a tu web).

Recomendado: en GitHub → tu foto → Settings → Pages → *Add a verified domain*, para que nadie más pueda usar tu dominio en GitHub.

## Publicar en Cloudflare Pages (recomendado: repositorio privado, gratis, sin marca de agua)

**1. Repositorio privado en GitHub.** Crea el repositorio como *Private* (o en uno existente: Settings → General → Danger Zone → Change visibility → Private) y sube el contenido de la carpeta `project`.
   Si no vas a usar GitHub Pages, puedes borrar la carpeta `.github/workflows` para que GitHub no intente publicar.

**2. Conectar Cloudflare (dash.cloudflare.com, cuenta gratis).**
   Workers & Pages → Create → pestaña **Pages** → **Connect to Git** → autoriza GitHub y elige el repositorio.
   - Framework preset: **Vite** (o None)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variables (Production):
     - `VITE_SUPABASE_URL` = Project URL de Supabase
     - `VITE_SUPABASE_ANON_KEY` = clave anon / publishable de Supabase
     - `VITE_SITE_URL` = `https://tu-dominio/` (con la barra final)
     - `NODE_VERSION` = `20`
   Pulsa **Save and Deploy**. Te da una dirección gratis tipo `romstil.pages.dev` para probar.

**3. Tu dominio de Namecheap.**
   - En Cloudflare: **Add a domain** → escribe tu dominio → plan **Free**. Te muestra 2 *nameservers*.
   - En Namecheap: Domain List → Manage → **Nameservers** → *Custom DNS* → pega los 2 de Cloudflare → guarda. (Tarda de minutos a unas horas.)
   - En Cloudflare: tu proyecto de Pages → **Custom domains** → agrega `tu-dominio` y también `www.tu-dominio`. El HTTPS se activa solo.

**4. Supabase → Authentication → URL Configuration:** *Site URL* = `https://tu-dominio/`.

Cada vez que subas cambios al repositorio, Cloudflare vuelve a publicar la web sola.
