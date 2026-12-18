const CACHE_NAME = 'integra-app-v3';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const isHtml = event.request.mode === 'navigate' || event.request.url.endsWith('index.html');

  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then(async (response) => {
        const copy = response.clone();
        const cache = await caches.open(CACHE_NAME);

        if (isHtml) {
          const cached = await cache.match(event.request);
          if (cached) {
            const oldText = await cached.text();
            const newText = await response.clone().text();
            if (oldText !== newText) {
              const clientsList = await self.clients.matchAll({ type: 'window' });
              clientsList.forEach((client) => client.postMessage({ type: 'RELOAD' }));
            }
          }
        }

        await cache.put(event.request, copy);
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
