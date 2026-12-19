/* =========================================================
   DAILY WORD — PUBLIC PWA SERVICE WORKER
   Handles offline caching & installability for public/member
   pages only. Strictly excludes /admin/* and live APIs.
   ========================================================= */

const CACHE_VERSION = 'daily-word-pwa-v23';
const CORE_SHELL_URLS = [
  '/',
  '/offline.html',
  '/page.html',
  '/bible',
  '/guide',
  '/manifest.webmanifest',
  '/css/index.css',
  '/css/dashboard.css',
  '/css/daily-verse-poster.css',
  '/css/christmas.css',
  '/css/push-notifications.css',
  '/css/reading-fellowship.css',
  '/js/route-persist.js',
  '/js/pwa.js',
  '/js/features/pull-to-refresh.js',
  '/js/features/site-studio-runtime.js',
  '/js/features/visitor-tracker.js',
  '/js/features/push-notifications.js',
  '/js/features/reading-fellowship.js',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/assets/logo1.png',
  '/assets/logo2.png',
  '/assets/Logo%20Extension.png',
  '/assets/365-3d.webp',
  '/assets/365%203D.png'
];

function isExcludedPath(pathname) {
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/functions/')
  );
}

function isCacheableResponse(response) {
  return Boolean(
    response &&
    response.ok &&
    !response.redirected &&
    response.type === 'basic'
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) =>
      Promise.allSettled(
        CORE_SHELL_URLS.map(async (url) => {
          try {
            const response = await fetch(
              new Request(url, { cache: 'reload', credentials: 'same-origin' })
            );
            if (isCacheableResponse(response)) {
              await cache.put(url, response);
            }
          } catch (_) {
            // Skip failed optional precache entries without blocking SW install
          }
        })
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('daily-word-pwa-') && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;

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

  // HTML navigations: Network-first with fast cached fallback on slow/offline networks
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (isCacheableResponse(networkResponse)) {
            const copy = networkResponse.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(request, copy).catch(() => {});
            });
          }
          return networkResponse;
        } catch (_) {
          const cache = await caches.open(CACHE_VERSION);
          const isRootPath = url.pathname === '/' || url.pathname === '/index.html';
          const isMemberOrAuthPage =
            url.pathname.startsWith('/pages/') || url.pathname.startsWith('/auth/');

          const exactMatch =
            (await cache.match(request)) ||
            (await cache.match(url.pathname, { ignoreSearch: true }));

          if (exactMatch && !exactMatch.redirected) {
            if (url.pathname.startsWith('/pages/')) {
              const hasDashboardCss = await cache.match('/css/dashboard.css', { ignoreSearch: true });
              if (hasDashboardCss) return exactMatch;
            } else {
              return exactMatch;
            }
          }

          if (isRootPath && !isMemberOrAuthPage) {
            const rootCached =
              (await cache.match('/index.html')) ||
              (await cache.match('/'));
            if (rootCached && !rootCached.redirected) return rootCached;
          }

          const offlinePage = await cache.match('/offline.html', { ignoreSearch: true });
          if (offlinePage && !offlinePage.redirected) return offlinePage;

          return new Response('You appear to be offline. Please reconnect and refresh.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        }
      })()
    );
    return;
  }

  // Bible JSON data: Cache-first for fast offline Scripture reading
  if (url.pathname.startsWith('/data/bible/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        const cached = await cache.match(request);
        if (cached && !cached.redirected) return cached;
        const networkResponse = await fetch(request);
        if (isCacheableResponse(networkResponse)) {
          cache.put(request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      })()
    );
    return;
  }

  // CSS and JS: Network-first with 1200ms cached race so slow mobile networks open quickly
  if (url.pathname.startsWith('/css/') || url.pathname.startsWith('/js/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        const cached =
          (await cache.match(request)) ||
          (await cache.match(url.pathname, { ignoreSearch: true }));
        const networkPromise = fetch(request).then((networkResponse) => {
          if (isCacheableResponse(networkResponse)) {
            cache.put(request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        });

        if (cached && !cached.redirected) {
          return Promise.race([
            networkPromise.catch(() => cached),
            new Promise((resolve) => setTimeout(() => resolve(cached), 1200))
          ]);
        }
        return networkPromise;
      })()
    );
    return;
  }

  // Other static assets (images, fonts, icons): Stale-while-revalidate with safe fallback
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(request);
      const networkFetch = fetch(request).then((networkResponse) => {
        if (isCacheableResponse(networkResponse)) {
          cache.put(request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      });

      if (cached && !cached.redirected) {
        networkFetch.catch(() => {});
        return cached;
      }
      return networkFetch;
    })()
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    try {
      payload = { body: event.data ? event.data.text() : '' };
    } catch {
      payload = {};
    }
  }

  const title = String(payload.title || 'Daily Word — 365 Bible Reading').trim();
  const body = String(payload.body || 'A new Scripture update is available for you today.').trim();
  const targetUrl = String(payload.url || '/').trim() || '/';
  const tag = String(
    payload.tag || ('daily-word-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7))
  ).trim();

  event.waitUntil(
    self.registration.showNotification(title, {
      body: body,
      icon: payload.icon || '/pwa-192x192.png',
      badge: payload.badge || '/pwa-192x192.png',
      tag: tag,
      renotify: true,
      data: { url: targetUrl }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        try {
          if (new URL(client.url).origin === self.location.origin) {
            if ('navigate' in client && client.url !== targetUrl) {
              client.navigate(targetUrl).catch(() => {});
            }
            if ('focus' in client) {
              return client.focus();
            }
          }
        } catch {}
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
