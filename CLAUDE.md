@AGENTS.md

# ModaShop: catálogo de ropa

Catálogo pensado para el celular. La administradora publica ropa, zapatos y accesorios, y las clientas
apartan por WhatsApp. El enlace se comparte por WhatsApp, así que importan la vista previa (Open Graph) y la vista móvil.

## Forma de trabajo

- **Responder siempre en español.** Textos de la interfaz, mensajes de commit y comentarios del código, también en español.
- **Probar en local antes de subir.** Primero se prueba en `http://localhost:3000`, con el servidor `dev` de
  `.claude/launch.json`. Solo cuando la usuaria lo pida («ya probé, súbelo») se hace commit y push.
- No hacer commit ni push sin que lo pidan.
- No mostrar en pantalla secretos ni valores de `.env.local` (llaves de Supabase y tokens).

## Stack

- Next.js 16 (App Router, Turbopack), TypeScript, Tailwind v4, lucide-react. Antes de usar APIs de Next, revisar
  `node_modules/next/dist/docs/` (ver AGENTS.md).
- Supabase:
  - Auth con un solo usuario administrador.
  - Tabla `productos` y tabla `ventas`.
  - Bucket público `productos` para las fotos.
- `browser-image-compression` + `heic2any`: las fotos se convierten a JPEG de ~250 KB y 1080 px en el navegador antes de subirlas.

## Despliegue

- **Vercel:** proyecto `neutrobis-projects/catalogo-ropa`, conectado a GitHub (`neutrobi/catalogo-ropa`, rama `main`).
  **Cada push a `main` se despliega solo.** Producción: https://catalogo-ropa-wheat-theta.vercel.app
- **Variables de entorno.** Las `NEXT_PUBLIC_*` se meten en el código al compilar:
  - Son `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_WHATSAPP_NUMBER` (solo dígitos, con 52 de México) y `NEXT_PUBLIC_STORE_NAME=ModaShop`.
  - Viven en `.env.local`, que Git ignora, **y** en Vercel. Si cambian en local, hay que cambiarlas también en Vercel y volver a desplegar.
  - Para cambiar un valor: `npx vercel env update NOMBRE --environment production --value X --yes`.
    `vercel env rm` pide aprobación humana; mejor usar `update`.
  - Para desplegar sin push: `npx vercel --prod --yes`.

## Base de datos (Supabase)

Las migraciones están en `supabase/` y se corren a mano en el SQL Editor; Claude no tiene acceso directo.

| Archivo | Qué hace | Estado |
|---|---|---|
| `002_inventario_y_ventas.sql` | `stock`, `visible`, `agotado_at`; tabla `ventas`; funciones `registrar_venta`, `reponer_stock`, `cancelar_venta`; política RLS para clientas | Aplicada |
| `003_varias_fotos.sql` | Columna `imagenes text[]` (máx. 3); `imagen_url` = portada | Aplicada |
| `004_ventas_editables.sql` | `ventas.cliente`, `ventas.pagado`; `total` deja de ser calculado (descuentos); `registrar_venta` recibe `p_cliente` | Aplicada |
| `005_solo_administradora.sql` | Tabla `administradoras` y función `es_administradora()`; reglas RESTRICTIVAS en `productos`, `ventas` y fotos del bucket para que otra cuenta con sesión no pueda administrar | Aplicada |
| `006_descripcion.sql` | Columna `descripcion` (texto opcional, máx. 600; `MAX_DESCRIPCION` en `FormularioProducto` debe coincidir) | Aplicada |

Seguridad: el registro de cuentas de Supabase debe estar **desactivado** (Authentication → Sign In / Providers →
«Allow new users to sign up»). Las reglas originales daban todos los permisos a cualquier `authenticated`.

Reglas importantes:
- **Clientas (rol `anon`):** la política RLS solo deja ver artículos `visible` que tengan piezas o que se hayan agotado hace
  menos de 3 días (`DIAS_AGOTADO_VISIBLE` en `lib/config.ts` debe coincidir con el SQL).
- `vendido` se mantiene sincronizado con `stock = 0` por compatibilidad.
- `imagen_url` siempre es igual a `imagenes[0]`. El mensaje de WhatsApp usa la portada.
- Ventas: `total` es lo cobrado (puede llevar descuento) y `pagado` es lo que ya pagó la clienta (`pagado <= total`).
  Lo que falta por cobrar es `total - pagado`. La cantidad no se edita: para corregirla se cancela la venta.
- Si una migración agrega columnas, `normalizar()` en `lib/productos.ts` pone valores por defecto para que la app
  no falle antes de correr el SQL.

## Mapa del código

- `components/Catalogo.tsx`: toda la app (cliente). Vista de clientas y modo administradora, con pestañas Catálogo/Ventas
  y filtros por estado y categoría. La usan `app/page.tsx` (`/`) y `app/p/[id]/page.tsx`.
- `app/p/[id]/page.tsx`: enlace directo a un artículo. Abre el catálogo con ese artículo en grande y genera
  la vista previa (título con precio y foto) para WhatsApp. Lee con la llave anon, así que los artículos ocultos
  no tienen vista previa. Con Cache Components, `params` va dentro de `<Suspense>` y la consulta usa `'use cache'`.
- `app/layout.tsx` y `app/opengraph-image.tsx`: metadatos e imagen para compartir de 1200x630.
- `lib/config.ts`: nombre de la tienda, WhatsApp, categorías, formato de precio y mensajes de error en español.
- `lib/productos.ts`: lectura y orden del catálogo, publicar/editar/borrar (incluye las fotos en Storage), ventas y visibilidad.
- `lib/ventas.ts`: reporte de ventas por día, semana y mes.
- Sin conexión:
  - `lib/sincronizacion.ts`: las acciones de la administradora (`venderSeguro`, `publicarSeguro`, etc.) se intentan
    en línea; sin red se guardan en una cola y se aplican en pantalla. `sincronizar()` sube la cola en orden al volver la
    conexión (reintenta cada 30 s); lo que el servidor rechaza se avisa y se descarta.
  - `lib/almacen.ts`: IndexedDB (`cola`, `datos` con copia del catálogo/ventas/clientas/usuario, `fotos` comprimidas).
  - `public/sw.js`: service worker (solo en producción; `next dev` no lo usa). Guarda la app y las fotos.
    Si cambia, subir `VERSION`. Para probarlo: `npx next build` y `npx next start -p 3005`.
  - `app/manifest.ts`, `app/icon.tsx`, `app/apple-icon.tsx`: la tienda se puede instalar en la pantalla de inicio.
  - Actualizaciones: `NEXT_PUBLIC_VERSION` (commit de Vercel, en `next.config.ts`) va dentro del código y `/api/version`
    responde la del despliegue vigente. `Catalogo` las compara al volver a la app y cada 15 min: se recarga sola si no hay
    nada abierto ni cambios por subir; si no, muestra el aviso «Actualizar». En local vale `local` y no hace nada.
- `components/`:
  - `TarjetaProducto`: galería deslizable y barra de administradora (Vender/Reponer, Ocultar, Editar).
  - `FormularioProducto`: alta y edición, hasta 3 fotos.
  - `VisorImagen`: foto en pantalla completa, con carrusel; el botón «atrás» del celular lo cierra.
  - `ReporteVentas`, `Avisos` (avisos tipo toast; no se usan `alert` ni `confirm`), `Contador`, `PanelLogin` y `estilos.ts`.

## Cuidado en Windows

- **Codificación.** En PowerShell 5.1, `Get-Content -Raw` sin `-Encoding UTF8` lee los archivos como ANSI, y al
  reescribirlos daña los acentos («artÃculos»). Para editar código usa la herramienta Edit. Si hace falta
  PowerShell, usa `[IO.File]::ReadAllText(ruta, [Text.Encoding]::UTF8)` y escribe con `UTF8Encoding($false)`.
- Las pruebas de administradora (publicar, vender, editar) necesitan la sesión de la usuaria. Claude puede probar
  la vista de clientas y, para revisar el carrusel, simular fotos de forma temporal en `normalizar()`. Esa simulación
  hay que quitarla antes de entregar.

## Historial de cambios importantes

1. Catálogo base con Supabase y WhatsApp.
2. Sin `alert`/`confirm`, diseño pulido, avisos tipo toast.
3. Marca ModaShop, metadatos Open Graph e imagen para compartir.
4. Inventario por piezas, ocultar/mostrar, agotados visibles 3 días, reporte de ventas, edición y visor de fotos.
5. Hasta 3 fotos por artículo con carrusel en la tarjeta y en el visor.
6. Ventas editables: nombre de la clienta, descuentos y pagos parciales con sección «Por cobrar».
7. Enlace directo por artículo (`/p/[id]`) con botón Compartir en el visor; autocompletado de clientas
   (los nombres se unifican sin importar mayúsculas ni acentos) y «Por cobrar» agrupado por clienta.
8. Nombre ModaShop. Modo sin conexión para la administradora (cola de cambios que se sube sola) y app instalable.
9. Invitación para que las clientas instalen la app; barra de administradora legible en celulares angostos.
10. Auditoría de seguridad (método de cloudflare/security-audit-skill): registro de cuentas desactivado, solo
    las cuentas de `administradoras` administran, datos privados borrados del teléfono al salir y cabeceras anti-iframe.
11. Fotos copiadas a memoria al elegirlas (en Android el permiso de lectura caduca), descripción opcional del
    artículo y actualización automática de la app instalada.

Pendiente sugerido: agregar la URL de producción en Supabase → Authentication → URL Configuration, si aún no está.
