/* =========================================================
   DAILY WORD — PREVIEW ROUTE PERSISTENCE
   Preserves the current page across same-tab preview reloads
   without hijacking fresh opens, Shared URLs, logouts, or Home.
   ========================================================= */
(function () {
  var ROUTE_KEY = 'dw-current-route';
  var HOME_INTENT_KEY = 'dw-intentional-home';
  var AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';
  var LAUNCH_TIMESTAMP_MS = Date.parse('2027-01-01T00:00:00+01:00');
  var TEST_ACCESS_EMAIL = 'joshuaiyanu249@gmail.com';
  var path = location.pathname || '/';
  var cleanPath = (path.length > 1 ? path.replace(/\/+$/, '') : path).toLowerCase();
  var fullRoute = path + (location.search || '') + (location.hash || '');
  var isAdminRoute = cleanPath === '/admin' || cleanPath.indexOf('/admin/') === 0;
  var isHome = cleanPath === '/' || cleanPath === '/index' || cleanPath === '/index.html';
  var isPreLaunchAllowedPage =
    cleanPath === '/guide' ||
    cleanPath === '/guide.html' ||
    cleanPath === '/auth/login' ||
    cleanPath === '/auth/login.html';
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
  if (!isAdminRoute) {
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

  function readCachedSession() {
    try {
      var raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return (parsed && (parsed.currentSession || parsed.session || parsed)) || null;
    } catch (_) {
      return null;
    }
  }

  function hasCachedAuthSession() {
    var session = readCachedSession();
    return Boolean(session && session.user && session.user.id && session.access_token);
  }

  document.documentElement.classList.toggle('dw-has-session', hasCachedAuthSession());

  function isTestAccountSignedIn() {
    var session = readCachedSession();
    var email = String(session && session.user && session.user.email || '').trim().toLowerCase();
    return Boolean(session && session.user && session.user.id && session.access_token && email === TEST_ACCESS_EMAIL);
  }

  var isPreLaunchLocked = !isAdminRoute && Date.now() < LAUNCH_TIMESTAMP_MS && !isTestAccountSignedIn();
  window.__dwPreLaunchLocked = isPreLaunchLocked;

  if (isPreLaunchLocked) {
    if (isHome) {
      document.documentElement.classList.add('dw-launch-locked');
      window.__dwSkipIntro = true;
      writeSavedRoute('/');
    } else if (isPreLaunchAllowedPage) {
      document.documentElement.classList.add('dw-prelaunch-auth');
      writeSavedRoute(fullRoute);
    } else {
      document.documentElement.style.visibility = 'hidden';
      writeSavedRoute('/');
      location.replace('/');
      return;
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
    if (isPreLaunchLocked) {
      writeSavedRoute('/');
    } else {
      var intentional = false;
      try {
        intentional = sessionStorage.getItem(HOME_INTENT_KEY) === '1';
        sessionStorage.removeItem(HOME_INTENT_KEY);
      } catch (_) {}

      var sameOriginSubpageReferrer = false;
      try {
        if (document.referrer && document.referrer.indexOf(location.origin) === 0) {
          var refPath = new URL(document.referrer).pathname.replace(/\/+$/, '').toLowerCase() || '/';
          if (refPath && refPath !== '/' && refPath !== '/index' && refPath !== '/index.html') {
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
          saved !== '/index' &&
          saved !== '/index.html' &&
          /^\/(?:pages\/|auth\/|admin(?:\/|$)|bible(?:\.html)?$|guide(?:\.html)?(?:\?|#|$))/.test(saved)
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
