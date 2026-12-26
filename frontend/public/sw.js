/* Minimal service worker — PWA o'rnatish va oflayn qobiq uchun.
   API so'rovlari hech qachon keshlanmaydi. */
const CACHE = 'temirchi-shell-v2';
const SHELL = ['/', '/icon.svg', '/icon-192.png', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Mijozning tasdiqlash sahifasi: keshga ham, oflayn qobiqqa ham tushmaydi
  if (url.pathname.startsWith('/approve')) return;
  if (url.origin !== self.location.origin) return; // API va tashqi resurslar — to'g'ridan-to'g'ri tarmoq

  // Sahifa: avval tarmoq, oflaynda keshdagi qobiq
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Oflayn qobiq doim oxirgi versiya bo'lsin (ilova bitta sahifadan iborat)
          if (res.ok && url.pathname === '/') {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE).then((c) => c.put('/', copy)));
          }
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Statik fayllar (_next/static): stale-while-revalidate
  if (url.pathname.startsWith('/_next/static') || url.pathname.endsWith('.svg')) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const network = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
