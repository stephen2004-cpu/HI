// The build prepends the exact list of public files and lazy chunks.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll(
          files.map((path) => new Request(path, { cache: 'reload' })),
        ),
      ),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('lbd-shell-') && key !== version)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  const path =
    request.mode === 'navigate' && url.pathname === '/'
      ? '/index.html'
      : url.pathname;
  if (!files.includes(path)) return;
  event.respondWith(
    caches
      .open(version)
      .then(async (cache) => (await cache.match(path)) ?? fetch(request)),
  );
});
