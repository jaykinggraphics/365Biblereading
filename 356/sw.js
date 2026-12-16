/* =========================================================
   DAILY WORD — PUBLIC PWA SERVICE WORKER
   Handles offline caching & installability for public/member
   pages only. Strictly excludes /admin/* and live APIs.
   ========================================================= */

const CACHE_VERSION = 'daily-word-pwa-v1';
const CORE_SHELL_URLS = [
  '/',
  '/index.html',
  '/bible.html',
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/assets/logo1.png',
  '/assets/logo2.png',
  '/assets/Logo%20Extension.png',
  '/assets/365-3d.webp',
  '/assets/365%203D.png',
  '/css/index.css?v=20261215-xmas-2',
  '/css/bible-standalone.css?v=20261216-standalone-7',
  '/css/dashboard.css?v=20261215-hero-fix-1',
  '/css/daily-verse-poster.css?v=20261215-poster-5',
  '/css/christmas.css?v=20261216-xmas-4',
  '/js/pwa.js?v=20261216-pwa-1',
  '/js/route-persist.js?v=20261216-rp-1',
  '/js/bible/floating-widget.js?v=20261215-floating-3',
  '/js/bible/standalone.js?v=20261216-standalone-4'
];

function isExcludedPath(pathname) {
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/functions/')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) =>
      Promise.allSettled(
        CORE_SHELL_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Never intercept cross-origin requests (Supabase auth/DB, fonts, CDNs)
  if (url.origin !== self.location.origin) return;

  // Strictly exclude Admin and backend endpoints from PWA caching/interception
  if (isExcludedPath(url.pathname)) return;

  // HTML navigations: Network-first with cached fallback
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(request, copy).catch(() => {});
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          return (
            (await cache.match(request)) ||
            (await cache.match(url.pathname)) ||
            (await cache.match('/index.html')) ||
            (await cache.match('/'))
          );
        })
    );
    return;
  }

  // Bible data JSON files: Cache-first for fast offline Scripture reading
  if (url.pathname.startsWith('/data/bible/')) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
          cache.put(request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      })
    );
    return;
  }

  // Static CSS, JS, fonts, and images: Stale-while-revalidate
  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkPromise;
    })
  );
});
