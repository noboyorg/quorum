/* QUORUM lightweight service worker (production & dev-safe).
 * Strictly bypasses /api/*, non-GET, cross-origin, live JSON feeds, and Vite dev paths.
 * Note: Production Vite builds generate dist/sw.js via vite-plugin-pwa with matching NetworkOnly /api/* rules.
 */
const SHELL_CACHE = 'quorum-shell-v1';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/quorum-icon.svg',
  '/favicon.svg',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
];

const BYPASS_PREFIXES = [
  '/api/',
  '/.well-known/',
  '/downloads/',
  '/@vite/',
  '/@fs/',
  '/@id/',
  '/@react-refresh',
  '/src/',
  '/node_modules/',
];

const BYPASS_EXACT = new Set([
  '/api',
  '/sw.js',
  '/krypt-data.json',
  '/markets-live.json',
  '/whales-live.json',
  '/control-status.json',
  '/margin-status.json',
]);

function shouldBypassRequest(request, url) {
  if (request.method !== 'GET') return true;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return true;
  if (url.origin !== self.location.origin) return true;
  const lowerPath = url.pathname.toLowerCase();
  if (lowerPath.endsWith('.map')) return true;
  if (BYPASS_EXACT.has(lowerPath)) return true;
  return BYPASS_PREFIXES.some((prefix) => lowerPath.startsWith(prefix));
}

function isCacheableStaticAsset(pathname) {
  if (pathname.startsWith('/assets/')) return true;
  return /\.(?:png|jpg|jpeg|webp|svg|ico|woff|woff2|css|js)$/i.test(pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ASSETS.map((asset) =>
            fetch(new Request(asset, { cache: 'reload' })).then((response) => {
              if (response.ok && response.type === 'basic') {
                return cache.put(asset, response);
              }
              return undefined;
            })
          )
        )
      )
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('quorum-shell-') && key !== SHELL_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly network-only for /api/*, non-GET, cross-origin, live JSON feeds, and dev modules.
  if (shouldBypassRequest(request, url)) {
    return;
  }

  // Navigations: network-first with cached app-shell fallback for offline launches.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put('/index.html', copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cached = (await caches.match('/index.html')) || (await caches.match('/'));
          return cached || Response.error();
        })
    );
    return;
  }

  // Manifest: network-first so theme/icon updates apply immediately.
  if (url.pathname === '/manifest.json') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || Response.error())
    );
    return;
  }

  // Static shell assets only: cache-first with background fill on miss.
  if (isCacheableStaticAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        });
      })
    );
  }
});
