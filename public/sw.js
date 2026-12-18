// Service worker de la tienda: guarda la app y las fotos para poder abrirla sin conexión.
// Los datos (artículos, ventas y cambios pendientes) los guarda la propia app en IndexedDB.

const VERSION = 'v2';
const CACHE_APP = `app-${VERSION}`;
const CACHE_FOTOS = `fotos-${VERSION}`;
const MAX_FOTOS = 300;

self.addEventListener('install', (event) => {
  // La página principal queda lista desde la primera visita.
  event.waitUntil(
    caches
      .open(CACHE_APP)
      .then((cache) => cache.add(new Request('/', { cache: 'reload' })))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nombres) =>
        Promise.all(nombres.filter((n) => n !== CACHE_APP && n !== CACHE_FOTOS).map((n) => caches.delete(n)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Fotos públicas de Supabase Storage: primero la guardada, así se ven sin conexión.
  if (url.pathname.includes('/storage/v1/object/public/')) {
    event.respondWith(primeroCache(request, CACHE_FOTOS, true));
    return;
  }
  if (url.origin !== self.location.origin) return; // La API de Supabase la maneja la app.
  if (url.pathname.startsWith('/api/')) return; // Siempre directo a la red (p. ej. /api/version).

  // Páginas: primero la red (para tener siempre lo último); sin conexión, la guardada.
  if (request.mode === 'navigate') {
    event.respondWith(primeroRed(request, true));
    return;
  }
  // Archivos de la app con nombre versionado: nunca cambian.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(primeroCache(request, CACHE_APP, false));
    return;
  }
  // Íconos, manifest y demás: red y, si falla, lo guardado.
  if (!url.pathname.startsWith('/_next/') || url.pathname.startsWith('/_next/image')) {
    event.respondWith(primeroRed(request, false));
  }
});

async function primeroRed(request, esPagina) {
  const cache = await caches.open(CACHE_APP);
  try {
    const respuesta = await fetch(request);
    if (respuesta.ok) cache.put(request, respuesta.clone());
    return respuesta;
  } catch (error) {
    const guardada = await cache.match(request, { ignoreSearch: esPagina });
    if (guardada) return guardada;
    // Cualquier página de la tienda puede abrir con el catálogo guardado.
    if (esPagina) {
      const inicio = await cache.match('/');
      if (inicio) return inicio;
    }
    throw error;
  }
}

async function primeroCache(request, nombreCache, limitar) {
  const cache = await caches.open(nombreCache);
  const guardada = await cache.match(request);
  if (guardada) return guardada;
  const respuesta = await fetch(request);
  // Las fotos de otro dominio llegan "opacas" (status 0): también se pueden guardar.
  if (respuesta.ok || respuesta.type === 'opaque') {
    await cache.put(request, respuesta.clone());
    if (limitar) recortar(cache);
  }
  return respuesta;
}

async function recortar(cache) {
  const llaves = await cache.keys();
  const sobran = llaves.length - MAX_FOTOS;
  for (let i = 0; i < sobran; i++) await cache.delete(llaves[i]);
}
