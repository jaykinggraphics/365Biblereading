/* Show the private login shortcut only inside the installed Android app. */
(() => {
  'use strict';

  function isNativeApp() {
    try {
      return Boolean(
        window.Capacitor &&
        typeof window.Capacitor.isNativePlatform === 'function' &&
        window.Capacitor.isNativePlatform() &&
        window.Capacitor.getPlatform() === 'android'
      );
    } catch (_) {
      return false;
    }
  }

  if (!isNativeApp() || document.getElementById('dwTesterLoginFab')) return;

  const link = document.createElement('a');
  link.id = 'dwTesterLoginFab';
  link.className = 'dw-tester-login-fab';
  link.href = '/auth/login.html';
  link.setAttribute('aria-label', 'Tester login');
  link.title = 'Tester login';
  link.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/></svg>';
  document.body.appendChild(link);
})();
