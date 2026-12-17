/* Loads Android-only assets packaged in the APK. The public website ignores this. */
(function () {
  'use strict';
  var attached = false;
  var attempts = 0;

  function attachAndroidAssets() {
    if (attached) return true;
    var cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== 'function' ||
        !cap.isNativePlatform() || typeof cap.getPlatform !== 'function' ||
        cap.getPlatform() !== 'android') return false;

    attached = true;
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://localhost/android-only.css?v=1';
    document.head.appendChild(css);

    var script = document.createElement('script');
    script.src = 'https://localhost/android-only.js?v=1';
    script.async = true;
    document.head.appendChild(script);
    return true;
  }

  if (attachAndroidAssets()) return;
  var retry = window.setInterval(function () {
    attempts += 1;
    if (attachAndroidAssets() || attempts >= 40) window.clearInterval(retry);
  }, 250);
})();
