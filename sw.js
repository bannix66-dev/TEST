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
    caches.open(CACHE_NAME).then(async (cache) => {
      // 1. Сначала мгновенно берем файл из кэша телефона (если он там есть)
      const cached = await cache.match(event.request);

      // 2. Параллельно в фоне идем на GitHub проверять свежую версию
      const networkFetch = fetch(event.request, { cache: 'no-store' })
        .then(async (response) => {
          if (response && response.status === 200) {
            // Если обновился HTML и он отличается от старого — сообщаем странице
            if (isHtml && cached) {
              const oldText = await cached.clone().text();
              const newText = await response.clone().text();
              if (oldText !== newText) {
                const clientsList = await self.clients.matchAll({ type: 'window' });
                clientsList.forEach((client) => client.postMessage({ type: 'RELOAD' }));
              }
            }
            // Сохраняем новую версию в кэш для следующего запуска
            await cache.put(event.request, response.clone());
          }
          return response;
        })
        .catch(() => null); // Если интернета нет — просто молчим

      // Отдаем кэш сразу (за 0.05 сек), а сеть ждем только при самом первом запуске
      return cached || networkFetch;
    })
  );
});
