/* =========================================================
   DAILY WORD ADMIN — PRIVATE PWA SERVICE WORKER
   Scope: /admin/ only.
   Caches the admin app shell and same-origin static assets.
   NEVER caches Supabase/API responses or administrator data.
   ========================================================= */

const CACHE_NAME = 'daily-word-admin-pwa-v13';
const ADMIN_SHELL = [
  '/admin/index.html',
  '/admin/offline.html',
  '/admin/css/styles.css',
  '/admin/js/utils.js',
  '/admin/js/supabase.js',
  '/admin/js/readingPlan.js',
  '/admin/js/studyFormat.js',
  '/admin/js/quizFormat.js',
  '/admin/js/quizPerformanceCache.js',
  '/admin/js/components/modals.js',
  '/admin/js/components/layout.js',
  '/admin/js/pages/login.js',
  '/admin/js/pages/overview.js',
  '/admin/js/pages/studyEditor.js',
  '/admin/js/pages/preparedStudies.js',
  '/admin/js/pages/quizBuilder.js',
  '/admin/js/pages/preparedQuizzes.js',
  '/admin/js/pages/quizPerformance.js',
  '/admin/js/pages/homepageImage.js',
  '/admin/js/pages/dashboardImage.js',
  '/admin/js/pages/guideImages.js',
  '/admin/js/pages/members.js',
  '/admin/js/pages/attendance.js',
  '/admin/js/pages/comments.js',
  '/admin/js/pages/community.js',
  '/admin/js/pages/activity.js',
  '/admin/js/pages/visitors.js',
  '/admin/js/pages/siteStudio.js',
  '/admin/js/pages/engagement.js',
  '/admin/js/pages/notifications.js',
  '/admin/js/pages/adminSettings.js',
  '/admin/js/admin-android.js',
  '/admin/js/app.js',
  '/admin/js/admin-pwa.js',
  '/admin/assets/Logo%20Extension.png',
  '/admin/assets/logo1.png',
  '/admin/assets/logo2.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png'
];

function isSameOriginAdmin(url) {
  return url.origin === self.location.origin &&
    url.pathname.startsWith('/admin/');
}

function isSensitiveRequest(request, url) {
  return request.method !== 'GET' ||
    url.pathname.startsWith('/admin/functions/') ||
    url.pathname.startsWith('/admin/api/');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        ADMIN_SHELL.map(async (path) => {
          try {
            const response = await fetch(path, {
              cache: 'reload',
              credentials: 'same-origin'
            });
            if (response.ok && response.type === 'basic' && !response.redirected) {
              await cache.put(path, response);
            }
          } catch (_) {
            // A missing optional shell asset must not prevent installation.
          }
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('daily-word-admin-pwa-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }

  // The admin worker never intercepts the public website or external services.
  if (!isSameOriginAdmin(url) || isSensitiveRequest(request, url)) return;

  // HTML stays network-first so the latest authorisation checks and code load.
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic' && !response.redirected) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put('/admin/index.html', response.clone());
        }
        return response;
      } catch (_) {
        const cache = await caches.open(CACHE_NAME);
        const offlinePage = await cache.match('/admin/offline.html', { ignoreSearch: true });
        if (offlinePage && !offlinePage.redirected) return offlinePage;
        const cachedIndex = await cache.match('/admin/index.html', { ignoreSearch: true });
        if (cachedIndex && !cachedIndex.redirected) return cachedIndex;
        return new Response(
          'You are offline. Reconnect to verify your administrator account and use the Admin workspace.',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
        );
      }
    })());
    return;
  }

  // Cache only same-origin static assets. Never cache data/API responses.
  if (['script', 'style', 'image', 'font'].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic' && !response.redirected) {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch (error) {
        const cached =
          (await cache.match(request)) ||
          (await cache.match(url.pathname, { ignoreSearch: true }));
        if (cached) return cached;
        throw error;
      }
    })());
  }
});
