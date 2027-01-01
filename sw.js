/* Marasmo · service worker. Red primero (así una actualización llega al recargar) y caché de respaldo sin conexión. */
const VERSION = 'marasmo-v1.11.0';
const CORE = [
  './', 'index.html', 'trabajo.html', 'bitacora.html', 'familia.html', 'bebe.html', 'magia.html', 'lecturas.html', 'listas.html', 'teleprompter.html', 'apps.html',
  'js/shim.js', 'js/sync.js', 'js/shell.js', 'js/arrastrar.js', 'js/tablas.js', 'js/textos.js', 'js/apuntes.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'
];
const EXTRA_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const mine = url.origin === self.location.origin;
  if (!mine && !EXTRA_HOSTS.includes(url.hostname)) return;

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(req, { ignoreSearch: mine });
    const net = fetch(req).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    });
    if (!cached) {
      try { return await net; }
      catch (err) { return req.mode === 'navigate' ? (await cache.match('index.html')) || Response.error() : Response.error(); }
    }
    // Con copia guardada: si la red tarda más de 4 s, se sirve la copia.
    const slow = new Promise((resolve) => setTimeout(() => resolve(cached), 4000));
    try { return await Promise.race([net, slow]); } catch (err) { return cached; }
  })());
});
