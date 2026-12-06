/* ===================================================================
   FitTracker v2.3.0 - Service Worker (Network-First + Auto-Update)
   Incluye bloque2-alvaro-config.js en caché para actualización limpia
   en ambos dispositivos (Álvaro y Ariel).
=================================================================== */

const CACHE_NAME = 'fittracker-v2.3.0';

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

  // Estrategia Network-First: siempre busca la versión más nueva en GitHub Pages
  // y cae a caché si el gimnasio tiene mala señal.
  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() => caches.match(req))
  );
});
