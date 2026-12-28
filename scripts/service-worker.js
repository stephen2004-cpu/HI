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

// Only activate early after an explicit request from the same-origin update page.
// Open tabs keep their in-memory edits. No client is reloaded by the worker.
self.addEventListener('message', (event) => {
  if (!event.source?.url) return;
  const url = new URL(event.source.url);
  if (
    url.origin !== location.origin ||
    url.pathname !== '/cap-nhat-iphone.html'
  )
    return;
  if (event.data === 'lbd-activate') event.waitUntil(self.skipWaiting());
  if (event.data === 'lbd-version') event.ports[0]?.postMessage(version);
});
