/* =========================================================
   DAILY WORD — PUBLIC PWA INSTALL & OFFLINE CONTROLLER
   File: js/pwa.js
   Registers /sw.js, reads early-captured beforeinstallprompt,
   shows a 5-second install pop-up on every load/reload (when
   not already installed), and triggers immediate native web app
   installation on click. Strictly disabled on /admin/*.
   ========================================================= */
(function () {
  'use strict';

  var pathname = String(window.location.pathname || '');
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return;
  }

  var INSTALL_LAST_SHOWN_KEY = 'dw-pwa-install-last-shown-at';
  var INSTALL_REMINDER_INTERVAL_MS = 24 * 60 * 60 * 1000;
  var AUTO_HIDE_MS = 5000;
  var deferredPrompt = window.__dwDeferredInstallPrompt || null;
  var installBannerEl = null;
  var autoHideTimer = null;
  var dismissedThisLoad = false;
  var offlineBannerEl = null;
  var toastEl = null;
  var toastTimer = null;

  function wasInstallPromptShownRecently() {
    try {
      var lastShown = Number(localStorage.getItem(INSTALL_LAST_SHOWN_KEY) || 0);
      return lastShown > 0 && (Date.now() - lastShown) < INSTALL_REMINDER_INTERVAL_MS;
    } catch (_) {
      return false;
    }
  }

  function recordInstallPromptShown() {
    try {
      localStorage.setItem(INSTALL_LAST_SHOWN_KEY, String(Date.now()));
    } catch (_) {}
  }

  function isNativeAppRuntime() {
    try {
      if (window.Capacitor) {
        if (typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
          return true;
        }
        if (window.Capacitor.isNative === true) return true;
        if (typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() !== 'web') {
          return true;
        }
      }
      if (window.androidBridge || window.ReactNativeWebView) return true;
    } catch (_) {}
    try {
      var ua = window.navigator.userAgent || '';
      if (/;\s*wv\)/i.test(ua) || /\bCapacitor\b/i.test(ua)) return true;
    } catch (_) {}
    return false;
  }

  function isStandaloneMode() {
    if (isNativeAppRuntime()) return true;
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
        return true;
      }
    } catch (_) {}
    if (window.navigator.standalone === true) return true;
    if (document.referrer && document.referrer.indexOf('android-app://') === 0) return true;
    return false;
  }

  function isInIframe() {
    try {
      return window.self !== window.top;
    } catch (_) {
      return true;
    }
  }

  function isIOSDevice() {
    var ua = window.navigator.userAgent || '';
    var isTouchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return (/iphone|ipad|ipod/i.test(ua) || isTouchMac) && !window.MSStream;
  }

  function injectStyles() {
    if (document.getElementById('dwPwaStyles')) return;
    var style = document.createElement('style');
    style.id = 'dwPwaStyles';
    style.textContent =
      '.dw-pwa-install-banner{' +
      'position:fixed;top:88px;right:20px;z-index:1005;overflow:hidden;' +
      'display:flex;flex-direction:column;gap:11px;' +
      'width:min(340px,calc(100vw - 24px));padding:14px 15px 16px;' +
      'border-radius:18px;border:1px solid rgba(135,59,19,.24);' +
      'background:rgba(255,253,250,.98);color:#26170f;' +
      'box-shadow:0 20px 48px rgba(38,23,15,.22),0 4px 14px rgba(38,23,15,.1);' +
      '-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);' +
      'font-family:"Ranade",sans-serif;' +
      'animation:dwPwaPopIn .3s cubic-bezier(.22,1,.36,1);' +
      'transition:opacity .26s ease,transform .26s ease;' +
      '}' +
      '.dw-pwa-install-banner.is-leaving{' +
      'opacity:0;transform:translateY(-10px) scale(.97);pointer-events:none;' +
      '}' +
      ':root[data-theme="dark"] .dw-pwa-install-banner{' +
      'background:rgba(43,27,18,.98);color:#fff5e8;' +
      'border-color:rgba(214,166,109,.34);box-shadow:0 22px 52px rgba(0,0,0,.58);' +
      '}' +
      'html.intro-active .dw-pwa-install-banner,' +
      'html.modal-open .dw-pwa-install-banner,' +
      'body.modal-open .dw-pwa-install-banner{display:none!important}' +
      '.dw-pwa-install-top{display:flex;align-items:flex-start;gap:12px}' +
      '.dw-pwa-install-icon{' +
      'width:44px;height:44px;flex:0 0 44px;border-radius:12px;overflow:hidden;' +
      'border:1px solid rgba(120,85,55,.22);background:#594200;' +
      'box-shadow:0 4px 10px rgba(38,23,15,.14);' +
      '}' +
      '.dw-pwa-install-icon img{width:100%;height:100%;display:block;object-fit:cover}' +
      '.dw-pwa-install-copy{min-width:0;flex:1}' +
      '.dw-pwa-install-title{margin:0;font-size:14px;font-weight:800;line-height:1.25}' +
      '.dw-pwa-install-sub{margin:3px 0 0;font-size:12px;line-height:1.35;color:#6f5f52}' +
      ':root[data-theme="dark"] .dw-pwa-install-sub{color:#cbb9a6}' +
      '.dw-pwa-install-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px}' +
      '.dw-pwa-install-btn{' +
      'flex:1;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;' +
      'border:0;border-radius:11px;padding:9px 14px;' +
      'background:#873b13;color:#fffaf2;font-family:"Ranade",sans-serif;' +
      'font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;' +
      'transition:background .16s ease,transform .16s ease;' +
      '}' +
      '.dw-pwa-install-btn:hover{background:#6e2f0e}' +
      '.dw-pwa-install-btn:active{transform:scale(.98)}' +
      ':root[data-theme="dark"] .dw-pwa-install-btn{background:#d6a66d;color:#1b100b}' +
      ':root[data-theme="dark"] .dw-pwa-install-btn:hover{background:#e4b984}' +
      '.dw-pwa-later-btn{' +
      'border:1px solid rgba(120,85,55,.24);border-radius:11px;padding:9px 12px;' +
      'background:transparent;color:inherit;font-family:"Ranade",sans-serif;' +
      'font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;' +
      '}' +
      '.dw-pwa-later-btn:hover{background:rgba(120,85,55,.08)}' +
      ':root[data-theme="dark"] .dw-pwa-later-btn{border-color:rgba(214,166,109,.28)}' +
      '.dw-pwa-install-close{' +
      'width:28px;height:28px;flex:0 0 28px;border:0;border-radius:50%;' +
      'background:transparent;color:inherit;opacity:.65;font-size:18px;line-height:1;' +
      'display:grid;place-items:center;cursor:pointer;margin:-2px -4px 0 0;' +
      '}' +
      '.dw-pwa-install-close:hover{opacity:1;background:rgba(120,85,55,.12)}' +
      '.dw-pwa-install-timer{' +
      'position:absolute;left:0;right:0;bottom:0;height:3px;' +
      'background:rgba(135,59,19,.14);overflow:hidden;' +
      '}' +
      '.dw-pwa-install-timer-fill{' +
      'height:100%;width:100%;background:#873b13;transform-origin:left center;' +
      'animation:dwPwaCountdown 5s linear forwards;' +
      '}' +
      ':root[data-theme="dark"] .dw-pwa-install-timer{background:rgba(214,166,109,.18)}' +
      ':root[data-theme="dark"] .dw-pwa-install-timer-fill{background:#d6a66d}' +
      '.dw-pwa-offline-banner{' +
      'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:100001;' +
      'display:flex;align-items:center;gap:8px;max-width:calc(100vw - 28px);' +
      'padding:9px 15px;border-radius:999px;' +
      'background:#26170f;color:#fff5e8;border:1px solid rgba(214,166,109,.35);' +
      'box-shadow:0 12px 28px rgba(0,0,0,.3);font-family:"Ranade",sans-serif;' +
      'font-size:12px;font-weight:700;white-space:nowrap;' +
      '}' +
      '.dw-pwa-offline-dot{width:8px;height:8px;border-radius:50%;background:#e6a972;flex:none}' +
      '.dw-pwa-offline-banner.is-online .dw-pwa-offline-dot{background:#52c987}' +
      '@keyframes dwPwaPopIn{from{opacity:0;transform:translateY(-12px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}' +
      '@keyframes dwPwaCountdown{from{transform:scaleX(1)}to{transform:scaleX(0)}}' +
      '@media(max-width:700px){' +
      '.dw-pwa-install-banner{top:76px;left:12px;right:12px;width:auto}' +
      '.dw-pwa-offline-banner{bottom:86px;white-space:normal;text-align:center;border-radius:14px}' +
      '}';
    document.head.appendChild(style);
  }

  function clearAutoHide() {
    if (autoHideTimer) {
      clearTimeout(autoHideTimer);
      autoHideTimer = null;
    }
  }

  function removeInstallBanner(immediate) {
    clearAutoHide();
    var el = installBannerEl;
    if (!el) return;
    installBannerEl = null;

    if (immediate || !el.parentNode) {
      if (el.parentNode) el.parentNode.removeChild(el);
      return;
    }

    el.classList.add('is-leaving');
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 280);
  }

  function dismissBanner() {
    dismissedThisLoad = true;
    removeInstallBanner(false);
  }

  function showToast(message, isOnline) {
    if (!document.body) return;
    injectStyles();
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'dw-pwa-offline-banner' + (isOnline ? ' is-online' : '');
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    } else {
      toastEl.className = 'dw-pwa-offline-banner' + (isOnline ? ' is-online' : '');
    }
    toastEl.innerHTML = '<span class="dw-pwa-offline-dot" aria-hidden="true"></span><span></span>';
    toastEl.lastChild.textContent = message;
    toastTimer = setTimeout(function () {
      if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
      toastEl = null;
    }, 3600);
  }

  function syncDeferredPrompt() {
    if (!deferredPrompt && window.__dwDeferredInstallPrompt) {
      deferredPrompt = window.__dwDeferredInstallPrompt;
    }
    return deferredPrompt;
  }

  function handleInstallClick(event) {
    var promptEvent = syncDeferredPrompt();
    if (promptEvent) {
      event.preventDefault();
      clearAutoHide();
      dismissedThisLoad = true;
      deferredPrompt = null;
      window.__dwDeferredInstallPrompt = null;
      removeInstallBanner(true);
      try {
        promptEvent.prompt();
      } catch (_) {}
      return;
    }

    clearAutoHide();
    dismissedThisLoad = true;

    // Inside an embedded preview iframe, allow the <a> link to open directly in a full browser tab
    if (isInIframe()) {
      removeInstallBanner(false);
      return;
    }

    event.preventDefault();
    removeInstallBanner(false);
    if (isIOSDevice()) {
      showToast('Tap Share, then Add to Home Screen to install', false);
    } else {
      showToast('Use the Install icon in your browser bar or menu (or exit Incognito / preview)', false);
    }
  }

  function renderInstallActionHtml() {
    syncDeferredPrompt();
    if (isInIframe() && !deferredPrompt) {
      var safeHref = String(window.location.href || '/').replace(/"/g, '&quot;');
      return '<a class="dw-pwa-install-btn" href="' + safeHref + '" target="_blank" rel="noopener">Install App</a>';
    }
    return '<button type="button" class="dw-pwa-install-btn">Install App</button>';
  }

  function upgradeActionButtonIfReady() {
    if (!installBannerEl) return;
    if (!syncDeferredPrompt()) return;
    var actions = installBannerEl.querySelector('.dw-pwa-install-actions');
    if (!actions) return;
    var existing = actions.querySelector('.dw-pwa-install-btn');
    if (existing && existing.tagName === 'A') {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dw-pwa-install-btn';
      btn.textContent = 'Install App';
      btn.addEventListener('click', handleInstallClick);
      existing.replaceWith(btn);
    }
  }

  function showInstallBanner() {
    if (window.__dwPreLaunchLocked || document.documentElement.classList.contains('dw-launch-locked')) return;
    if (isStandaloneMode() || dismissedThisLoad || wasInstallPromptShownRecently() || !document.body) return;
    if (installBannerEl) {
      upgradeActionButtonIfReady();
      return;
    }

    injectStyles();
    var banner = document.createElement('aside');
    banner.id = 'dwPwaInstallBanner';
    banner.className = 'dw-pwa-install-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Install Daily Word app');

    banner.innerHTML =
      '<div class="dw-pwa-install-top">' +
        '<div class="dw-pwa-install-icon">' +
          '<img src="/pwa-192x192.png" alt="Daily Word icon" width="44" height="44">' +
        '</div>' +
        '<div class="dw-pwa-install-copy">' +
          '<p class="dw-pwa-install-title">Install Daily Word App</p>' +
          '<p class="dw-pwa-install-sub">Install as a web app for one-tap access and offline reading.</p>' +
        '</div>' +
        '<button type="button" class="dw-pwa-install-close" aria-label="Close install notification">×</button>' +
      '</div>' +
      '<div class="dw-pwa-install-actions">' +
        '<button type="button" class="dw-pwa-later-btn">Not now</button>' +
        renderInstallActionHtml() +
      '</div>' +
      '<div class="dw-pwa-install-timer" aria-hidden="true"><div class="dw-pwa-install-timer-fill"></div></div>';

    banner.querySelector('.dw-pwa-install-btn').addEventListener('click', handleInstallClick);
    banner.querySelector('.dw-pwa-later-btn').addEventListener('click', dismissBanner);
    banner.querySelector('.dw-pwa-install-close').addEventListener('click', dismissBanner);

    document.body.appendChild(banner);
    installBannerEl = banner;
    recordInstallPromptShown();

    clearAutoHide();
    autoHideTimer = setTimeout(dismissBanner, AUTO_HIDE_MS);
  }

  function schedulePopupAfterIntro() {
    if (window.__dwPreLaunchLocked || document.documentElement.classList.contains('dw-launch-locked')) return;
    if (isStandaloneMode() || dismissedThisLoad) return;

    var reveal = function () {
      setTimeout(function () {
        if (!isStandaloneMode() && !dismissedThisLoad) {
          showInstallBanner();
        }
      }, 450);
    };

    var splash = document.getElementById('siteIntroSplash');
    if (splash && !window.__dwIntroFinished && document.documentElement.classList.contains('intro-active')) {
      window.addEventListener('dw:intro-finished', reveal, { once: true });
      setTimeout(reveal, 2000);
    } else {
      reveal();
    }
  }

  function syncOfflineBanner() {
    if (!document.body) return;
    var online = navigator.onLine !== false;
    if (!online) {
      injectStyles();
      if (!offlineBannerEl) {
        offlineBannerEl = document.createElement('div');
        offlineBannerEl.id = 'dwOfflineBanner';
        offlineBannerEl.className = 'dw-pwa-offline-banner';
        offlineBannerEl.setAttribute('role', 'status');
        offlineBannerEl.setAttribute('aria-live', 'polite');
        offlineBannerEl.innerHTML =
          '<span class="dw-pwa-offline-dot" aria-hidden="true"></span>' +
          '<span>You are offline — Saved pages and Bible remain available</span>';
        document.body.appendChild(offlineBannerEl);
      }
    } else if (offlineBannerEl && offlineBannerEl.parentNode) {
      offlineBannerEl.parentNode.removeChild(offlineBannerEl);
      offlineBannerEl = null;
    }
  }

  function registerServiceWorker() {
    try {
      if (!('serviceWorker' in navigator)) return;
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then(function (reg) {
          if (reg && typeof reg.update === 'function') {
            reg.update().catch(function () {});
          }
        })
        .catch(function () {});
    } catch (_) {}
  }

  window.addEventListener('dw:install-ready', function () {
    syncDeferredPrompt();
    upgradeActionButtonIfReady();
    if (!isStandaloneMode() && !dismissedThisLoad && !installBannerEl) {
      schedulePopupAfterIntro();
    }
  });

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    window.__dwDeferredInstallPrompt = event;
    upgradeActionButtonIfReady();
    if (!isStandaloneMode() && !dismissedThisLoad && !installBannerEl) {
      schedulePopupAfterIntro();
    }
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    window.__dwDeferredInstallPrompt = null;
    dismissedThisLoad = true;
    removeInstallBanner(true);
    showToast('Daily Word web app installed', true);
  });

  function init() {
    registerServiceWorker();
    syncOfflineBanner();
    syncDeferredPrompt();

    window.addEventListener('online', function () {
      syncOfflineBanner();
      showToast('Back online', true);
    });

    window.addEventListener('offline', function () {
      syncOfflineBanner();
    });

    if (isStandaloneMode()) {
      return;
    }

    schedulePopupAfterIntro();

    try {
      var mql = window.matchMedia('(display-mode: standalone)');
      if (mql && typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', function (e) {
          if (e.matches) {
            removeInstallBanner(true);
          }
        });
      }
    } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
