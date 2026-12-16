/* Офлайн-сборка: новый кеш становится активным только после полной загрузки. */
const VERSION = '0.6.7';
const SCOPE = new URL(self.registration.scope);
const CACHE_PREFIX = 'privychki-pwa:' + encodeURIComponent(SCOPE.pathname) + ':';
const CACHE = CACHE_PREFIX + VERSION;
const HOME_PATH = new URL('./index.html', SCOPE).pathname;
const HOME = new URL('./index.html?v=' + VERSION, SCOPE).href;
const STYLESHEET = new URL('./styles.css?v=' + VERSION, SCOPE).href;
const SCRIPT = new URL('./app.js?v=' + VERSION, SCOPE).href;
const ASSETS = [
  HOME,
  STYLESHEET,
  SCRIPT,
  ...['manifest.webmanifest', 'favicon.png', 'apple-touch-icon.png']
    .map((path) => new URL(path, SCOPE).href)
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Не записываем неполную сборку: CDN может обновить файлы в разное время.
    const responses = await Promise.all(ASSETS.map((url) => fetch(url, { cache: 'reload' })));
    if (responses.some((response) => !response.ok || response.redirected)) {
      throw new Error('Не удалось загрузить офлайн-сборку');
    }
    const [home, , script] = responses;
    if (!(await home.clone().text()).includes('<meta name="app-version" content="' + VERSION + '"') ||
        !(await script.clone().text()).includes("var appVersion = '" + VERSION + "';")) {
      throw new Error('Версия приложения ещё не опубликована целиком');
    }
    const cache = await caches.open(CACHE);
    await Promise.all(ASSETS.map((url, index) => cache.put(url, responses[index])));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === 'GET_VERSION' && event.ports[0]) {
    event.ports[0].postMessage(VERSION);
  } else if (data.type === 'APPLY_UPDATE' && data.version === VERSION) {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin) return;

  const isHome = request.mode === 'navigate' &&
    (url.pathname === SCOPE.pathname || url.pathname === HOME_PATH);
  const key = isHome ? HOME : url.href;
  // version.json и запросы вне офлайн-сборки всегда идут в сеть.
  if (!ASSETS.includes(key)) return;

  event.respondWith((async () => {
    const cached = await (await caches.open(CACHE)).match(key);
    return cached || fetch(request);
  })());
});
