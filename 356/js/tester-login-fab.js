/* Private app-only login shortcut for the 365 Daily Word Android app. */
(() => {
  'use strict';

  const FAB_ID = 'dwTesterLoginFab';

  function isAndroidApp() {
    try {
      const capacitor = window.Capacitor;
      return Boolean(
        capacitor &&
        typeof capacitor.isNativePlatform === 'function' &&
        capacitor.isNativePlatform() &&
        typeof capacitor.getPlatform === 'function' &&
        capacitor.getPlatform() === 'android'
      );
    } catch (_) {
      return false;
    }
  }

  function mountTesterLoginFab() {
    if (!isAndroidApp() || !document.body || document.getElementById(FAB_ID)) return;

    const link = document.createElement('a');
    link.id = FAB_ID;
    link.className = 'dw-tester-login-fab';
    link.href = '/auth/login.html';
    link.setAttribute('aria-label', 'Tester login');
    link.title = 'Tester login';
    link.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/></svg>';
    document.body.appendChild(link);
  }

  // Capacitor's native bridge may become available just after the page scripts run.
  function checkAndMount() {
    mountTesterLoginFab();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAndMount, { once: true });
  } else {
    checkAndMount();
  }

  window.addEventListener('load', checkAndMount, { once: true });
  window.addEventListener('pageshow', checkAndMount);
  document.addEventListener('deviceready', checkAndMount, { once: true });

  let attempts = 0;
  const retry = window.setInterval(() => {
    checkAndMount();
    attempts += 1;
    if (document.getElementById(FAB_ID) || attempts >= 20) {
      window.clearInterval(retry);
    }
  }, 250);
})();
