/* =========================================================
   DAILY WORD — PREVIEW ROUTE PERSISTENCE
   Preserves the current page across same-tab preview reloads
   without hijacking fresh opens, Shared URLs, logouts, or Home.
   ========================================================= */
(function () {
  var ROUTE_KEY = 'dw-current-route';
  var HOME_INTENT_KEY = 'dw-intentional-home';
  var AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';
  var path = location.pathname || '/';
  var fullRoute = path + (location.search || '') + (location.hash || '');
  var isHome = path === '/' || path === '/index.html';
  var inIframe = false;

  try {
    inIframe = window.self !== window.top;
  } catch (_) {
    inIframe = true;
  }

  // Clean up legacy localStorage route key so fresh sessions/Shared URLs always open Home.
  try {
    localStorage.removeItem(ROUTE_KEY);
  } catch (_) {}

  // Capture PWA beforeinstallprompt early in <head> on non-admin pages so reloads never miss it.
  if (path !== '/admin' && path.indexOf('/admin/') !== 0) {
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      window.__dwDeferredInstallPrompt = event;
      window.dispatchEvent(new CustomEvent('dw:install-ready'));
    });
  }

  function readSavedRoute() {
    try {
      return sessionStorage.getItem(ROUTE_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function writeSavedRoute(value) {
    try {
      sessionStorage.setItem(ROUTE_KEY, value);
    } catch (_) {}
  }

  function hasCachedAuthSession() {
    try {
      var raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      var session = parsed && (parsed.currentSession || parsed.session || parsed);
      return Boolean(session && session.user && session.user.id && session.access_token);
    } catch (_) {
      return false;
    }
  }

  window.__dwMarkIntentionalHome = function () {
    try {
      sessionStorage.setItem(HOME_INTENT_KEY, '1');
    } catch (_) {}
    writeSavedRoute('/');
  };

  var navType = '';
  try {
    var navEntry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    navType = (navEntry && navEntry.type) ||
      (performance.navigation && performance.navigation.type === 2 ? 'back_forward' : '');
  } catch (_) {}

  if (isHome) {
    var intentional = false;
    try {
      intentional = sessionStorage.getItem(HOME_INTENT_KEY) === '1';
      sessionStorage.removeItem(HOME_INTENT_KEY);
    } catch (_) {}

    var sameOriginSubpageReferrer = false;
    try {
      if (document.referrer && document.referrer.indexOf(location.origin) === 0) {
        var refPath = new URL(document.referrer).pathname;
        if (refPath && refPath !== '/' && refPath !== '/index.html') {
          sameOriginSubpageReferrer = true;
        }
      }
    } catch (_) {}

    if (intentional || sameOriginSubpageReferrer || navType === 'back_forward') {
      writeSavedRoute('/');
    } else if (inIframe) {
      var saved = readSavedRoute();
      var isAllowedSubroute = Boolean(
        saved &&
        saved !== '/' &&
        saved !== '/index.html' &&
        /^\/(?:pages\/|auth\/|admin\/|bible\.html)/.test(saved)
      );
      var canRestoreRoute = isAllowedSubroute && (!/^\/pages\//.test(saved) || hasCachedAuthSession());

      if (canRestoreRoute) {
        document.documentElement.style.visibility = 'hidden';
        setTimeout(function () {
          document.documentElement.style.visibility = '';
        }, 1200);
        location.replace(saved);
        return;
      }
      writeSavedRoute('/');
    } else {
      writeSavedRoute('/');
    }
  } else {
    writeSavedRoute(fullRoute);
  }

  window.addEventListener('pageshow', function (event) {
    document.documentElement.style.visibility = '';
    if (event.persisted) {
      writeSavedRoute(isHome ? '/' : fullRoute);
    }
  });

  document.addEventListener(
    'click',
    function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      var logoutBtn = target.closest('#topLogoutButton, #logoutButton, #publicLogoutButton, [data-logout-button]');
      if (logoutBtn) {
        window.__dwMarkIntentionalHome();
        return;
      }

      var anchor = target.closest('a[href]');
      if (!anchor) return;
      try {
        var targetUrl = new URL(anchor.getAttribute('href'), location.href);
        if (
          targetUrl.origin === location.origin &&
          (targetUrl.pathname === '/' || targetUrl.pathname === '/index.html')
        ) {
          window.__dwMarkIntentionalHome();
        }
      } catch (_) {}
    },
    true
  );
})();
