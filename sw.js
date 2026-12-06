/* ===================================================================
   FitTracker v2.3.2 - Service Worker (Network-First + No-Cache)
   Incluye bloque2-alvaro-config.js y fuerza descarga fresca desde
   GitHub Pages evitando caché HTTP pegada.
=================================================================== */

const CACHE_NAME = 'fittracker-v2.3.2';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './supabase-sync.js',
  './v21-upgrades.js',
  './bloque2-alvaro-config.js',
  './icon-192x192.png',
  './icon-512x512.png',
  './apple-touch-icon.png',
  './favicon-32x32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-First con cache: 'no-cache' para saltar caché HTTP de GitHub Pages
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() => {
        return caches.match(req).then((cachedRes) => {
          if (cachedRes) return cachedRes;
          if (req.mode === 'navigate') {
            return caches.match('./index.html').then((indexRes) => {
              return indexRes || new Response('Sin conexión', { status: 503, statusText: 'Offline' });
            });
          }
          return new Response('', { status: 503, statusText: 'Offline' });
        });
      })
  );
});
