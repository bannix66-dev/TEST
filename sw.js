const CACHE_NAME = 'integra-app-v4';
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
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const isHtml =
    event.request.mode === 'navigate' ||
    event.request.url.endsWith('index.html');

  // Для иконок, манифеста и прочих статических файлов — только кэш (не стучимся в сеть)
  if (!isHtml) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
    return;
  }

  // Для index.html — сначала мгновенно отдаём из кэша, в фоне проверяем GitHub
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(event.request);

      const networkFetch = fetch(event.request, { cache: 'no-store' })
        .then(async (response) => {
          if (response && response.status === 200) {
            if (cached) {
              const oldText = await cached.clone().text();
              const newText = await response.clone().text();
              if (oldText !== newText) {
                await cache.put(event.request, response.clone());
                const clientsList = await self.clients.matchAll({ type: 'window' });
                clientsList.forEach((client) => client.postMessage({ type: 'RELOAD' }));
                return response;
              }
            } else {
              await cache.put(event.request, response.clone());
            }
          }
          return response;
        })
        .catch(() => null); // Нет интернета — просто молчим

      // Гарантируем, что телефон дождётся записи нового index.html в кэш
      event.waitUntil(networkFetch);

      // Отдаём кэш мгновенно (офлайн работает всегда), сеть ждём только при самом первом запуске
      return cached || networkFetch;
    })
  );
});
