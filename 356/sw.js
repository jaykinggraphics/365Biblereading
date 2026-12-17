/* =========================================================
   DAILY WORD — PUBLIC PWA SERVICE WORKER
   Handles offline caching & installability for public/member
   pages only. Strictly excludes /admin/* and live APIs.
   ========================================================= */

const CACHE_VERSION = 'daily-word-pwa-v8';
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

  // HTML navigations: Network-first, returning live response untouched (including auth redirects)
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
          const candidates = [
            await cache.match(request),
            await cache.match(url.pathname),
            await cache.match('/index.html'),
            await cache.match('/')
          ];
          const validCached = candidates.find((res) => res && !res.redirected);
          if (validCached) return validCached;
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

  // CSS and JS: Network-first so fresh updates apply immediately, falling back to cache offline
  if (url.pathname.startsWith('/css/') || url.pathname.startsWith('/js/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        try {
          const networkResponse = await fetch(request);
          if (isCacheableResponse(networkResponse)) {
            cache.put(request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        } catch (err) {
          const cached = await cache.match(request);
          if (cached && !cached.redirected) return cached;
          throw err;
        }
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
  const displayOnly = payload.displayOnly === true || payload.clickAction === 'none';
  const targetUrl = displayOnly ? '' : (String(payload.url || '/').trim() || '/');
  // Always assign a fresh tag. Ignore sender-provided tags because
  // browsers replace an existing notification when the tag is reused.
  const tag = `daily-word-notification-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const options = {
    body: body,
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/pwa-192x192.png',
    tag: tag,
    renotify: true,
    requireInteraction: false,
    silent: false,
    vibrate: [200, 100, 200],
    timestamp: Date.now(),
    data: { displayOnly: displayOnly, url: targetUrl }
  };
  if (payload.image) options.image = String(payload.image);

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notificationData = (event.notification && event.notification.data) || {};
  if (notificationData.displayOnly === true) return;
  const rawUrl = notificationData.url || '/';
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
