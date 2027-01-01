// Service worker do jogo instalado. Sempre busca na rede primeiro (publicação nova aparece na hora);
// a cópia guardada só é usada quando não há internet. O ranking (/api) nunca é guardado.
const CACHE = 'cartoonrace-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || req.headers.has('range')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.status === 200) e.waitUntil(cache.put(req, res.clone()));
      return res;
    } catch (err) {
      const saved = await cache.match(req) ?? (req.mode === 'navigate' ? await cache.match('/') : undefined);
      if (saved) return saved;
      throw err;
    }
  })());
});
