// Offline support for 11 Studio Billing. Generated at build time by vite.config.js.
// Keeps a copy of the app's own files (never any business data, which stays in
// IndexedDB and Google Drive) so the app opens without internet.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `11studio-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map((f) => new URL(f, self.registration.scope).href));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // keep this version and the one before it, so a tab left open across an update still works
    const names = (await caches.keys()).filter((n) => n.startsWith('11studio-')).sort().reverse();
    await Promise.all(names.slice(2).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Google sign-in and Drive always go to the network

  if (req.mode === 'navigate') {
    // the page itself: newest from the network, the saved copy when offline
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put(new URL('./', self.registration.scope).href, res.clone());
        return res;
      } catch {
        const opts = { ignoreVary: true, ignoreSearch: true };
        return (await caches.match(new URL('./', self.registration.scope).href, opts)) || (await caches.match(new URL('index.html', self.registration.scope).href, opts)) || Response.error();
      }
    })());
    return;
  }

  // app files have unique names per version, so a saved copy is always right
  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
    return res;
  })());
});
