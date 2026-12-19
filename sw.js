const CACHE_NAME = 'integra-app-v5';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // bypass HTTP-кэша при установке нового воркера
      Promise.all(
        ASSETS.map((url) =>
          fetch(url, { cache: 'no-store' }).then((res) => {
            if (res.ok) return cache.put(url, res);
          })
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const isHtml =
    event.request.mode === 'navigate' ||
    event.request.url.endsWith('index.html');

  // Для иконок, манифеста и статики — только кэш (в интернет не стучимся)
  if (!isHtml) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
    return;
  }

  // Для HTML запускаем проверку сети СРАЗУ (синхронно для event.waitUntil)
  const updatePromise = caches.open(CACHE_NAME).then(async (cache) => {
    const cached = (await cache.match('./index.html')) || (await cache.match('./'));
    try {
      const response = await fetch('./index.html', { cache: 'no-store' });
      if (response && response.status === 200) {
        const newText = await response.clone().text();
        const oldText = cached ? await cached.clone().text() : null;

        // Всегда обновляем оба ключа ('./' и './index.html'), чтобы не было рассинхрона
        await cache.put('./', response.clone());
        await cache.put('./index.html', response.clone());

        if (oldText && oldText !== newText) {
          const clientsList = await self.clients.matchAll({ type: 'window' });
          clientsList.forEach((client) => client.postMessage({ type: 'RELOAD' }));
        }
        return response;
      }
    } catch (_) {
      // Нет интернета — работаем полностью автономно из кэша
    }
    return null;
  });

  event.waitUntil(updatePromise);

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached =
        (await cache.match(event.request)) ||
        (await cache.match('./index.html')) ||
        (await cache.match('./'));
      return cached || updatePromise;
    })
  );
});
