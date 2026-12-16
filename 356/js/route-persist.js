/* =========================================================
   DAILY WORD — PREVIEW ROUTE PERSISTENCE
   Preserves the current page across preview/iframe reloads
   while allowing explicit Home links and sign-outs to open /.
   ========================================================= */
(function () {
  var ROUTE_KEY = 'dw-current-route';
  var HOME_INTENT_KEY = 'dw-intentional-home';
  var path = location.pathname || '/';
  var fullRoute = path + (location.search || '') + (location.hash || '');
  var isHome = path === '/' || path === '/index.html';
  var inIframe = false;

  try {
    inIframe = window.self !== window.top;
  } catch (_) {
    inIframe = true;
  }

  function readSavedRoute() {
    var saved = '';
    try {
      saved = sessionStorage.getItem(ROUTE_KEY) || '';
    } catch (_) {}
    if (!saved && inIframe) {
      try {
        saved = localStorage.getItem(ROUTE_KEY) || '';
      } catch (_) {}
    }
    return saved;
  }

  function writeSavedRoute(value) {
    try {
      sessionStorage.setItem(ROUTE_KEY, value);
    } catch (_) {}
    if (inIframe) {
      try {
        localStorage.setItem(ROUTE_KEY, value);
      } catch (_) {}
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
      if (
        saved &&
        saved !== '/' &&
        saved !== '/index.html' &&
        /^\/(?:pages\/|auth\/|admin\/|bible\.html)/.test(saved)
      ) {
        document.documentElement.style.visibility = 'hidden';
        location.replace(saved);
        return;
      }
    } else {
      writeSavedRoute('/');
    }
  } else {
    writeSavedRoute(fullRoute);
  }

  window.addEventListener('pageshow', function (event) {
    if (event.persisted) {
      writeSavedRoute(isHome ? '/' : fullRoute);
    }
  });

  document.addEventListener(
    'click',
    function (event) {
      var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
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
