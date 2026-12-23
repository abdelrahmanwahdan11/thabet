// THABIT (ثابت) v3.0 — Network-First Service Worker (prevents stale HTML/JS cache bugs!)
const CACHE_NAME = 'thabit-shell-v6';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Immediately purge ALL legacy stale caches (v1, v2, v3)
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (url.pathname.startsWith('/v1/')) return;
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML/JS/JSON so updates appear IMMEDIATELY in Chrome!
  const isCodeOrHtml = url.pathname === '/' || /\.(html|js|mjs|json|css)$/i.test(url.pathname);
  if (isCodeOrHtml) {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(event.request)),
    );
    return;
  }

  // Stale-while-revalidate for heavy immutable assets (.wasm, .glb, .png)
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const net = fetch(event.request).then((resp) => {
        if (resp && resp.status === 200) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
        }
        return resp;
      }).catch(() => cached);
      return cached || net;
    }),
  );
});
