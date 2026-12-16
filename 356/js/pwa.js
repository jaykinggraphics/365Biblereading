/* =========================================================
   DAILY WORD — PUBLIC PWA INSTALL & OFFLINE CONTROLLER
   File: js/pwa.js
   Registers /sw.js, handles beforeinstallprompt + iOS Safari
   guided install, and shows non-intrusive offline status.
   Strictly disabled on /admin/*.
   ========================================================= */
(function () {
  'use strict';

  var pathname = String(window.location.pathname || '');
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return;
  }

  var DISMISS_KEY = 'dw-pwa-install-dismissed';
  var deferredPrompt = null;
  var installBannerEl = null;
  var iosModalEl = null;
  var offlineBannerEl = null;
  var toastEl = null;
  var toastTimer = null;

  function isStandaloneMode() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
        return true;
      }
    } catch (_) {}
    if (window.navigator.standalone === true) return true;
    if (document.referrer && document.referrer.indexOf('android-app://') === 0) return true;
    return false;
  }

  function isIOSDevice() {
    var ua = window.navigator.userAgent || '';
    var isTouchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return (/iphone|ipad|ipod/i.test(ua) || isTouchMac) && !window.MSStream;
  }

  function isIOSSafari() {
    if (!isIOSDevice()) return false;
    var ua = window.navigator.userAgent || '';
    return /safari/i.test(ua) && !/crios|fxios|opios|edgios|duckduckgo/i.test(ua);
  }

  function wasDismissedRecently() {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function markDismissed() {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch (_) {}
  }

  function injectStyles() {
    if (document.getElementById('dwPwaStyles')) return;
    var style = document.createElement('style');
    style.id = 'dwPwaStyles';
    style.textContent =
      '.dw-pwa-install-banner{' +
      'position:fixed;top:86px;right:18px;z-index:998;' +
      'display:flex;align-items:center;gap:12px;' +
      'max-width:min(360px,calc(100vw - 24px));padding:10px 12px;' +
      'border-radius:16px;border:1px solid rgba(120,85,55,.22);' +
      'background:rgba(255,253,250,.96);color:#26170f;' +
      'box-shadow:0 16px 38px rgba(38,23,15,.18);' +
      '-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);' +
      'font-family:"Ranade",sans-serif;animation:dwPwaSlideIn .28s cubic-bezier(.22,1,.36,1);' +
      '}' +
      ':root[data-theme="dark"] .dw-pwa-install-banner{' +
      'background:rgba(43,27,18,.96);color:#fff5e8;' +
      'border-color:rgba(214,166,109,.28);box-shadow:0 16px 40px rgba(0,0,0,.48);' +
      '}' +
      'html.intro-active .dw-pwa-install-banner,' +
      'html.modal-open .dw-pwa-install-banner,' +
      'body.modal-open .dw-pwa-install-banner{display:none!important}' +
      '.dw-pwa-install-icon{' +
      'width:40px;height:40px;flex:0 0 40px;border-radius:11px;overflow:hidden;' +
      'border:1px solid rgba(120,85,55,.18);background:#594200;' +
      '}' +
      '.dw-pwa-install-icon img{width:100%;height:100%;display:block;object-fit:cover}' +
      '.dw-pwa-install-copy{min-width:0;flex:1}' +
      '.dw-pwa-install-title{margin:0;font-size:13px;font-weight:800;line-height:1.25}' +
      '.dw-pwa-install-sub{margin:2px 0 0;font-size:11.5px;line-height:1.3;color:#74675b}' +
      ':root[data-theme="dark"] .dw-pwa-install-sub{color:#c7b7a5}' +
      '.dw-pwa-install-actions{display:flex;align-items:center;gap:6px;flex:none}' +
      '.dw-pwa-install-btn{' +
      'border:0;border-radius:10px;padding:8px 12px;' +
      'background:#873b13;color:#fffaf2;font-family:"Ranade",sans-serif;' +
      'font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;' +
      '}' +
      '.dw-pwa-install-btn:hover{background:#6e2f0e}' +
      ':root[data-theme="dark"] .dw-pwa-install-btn{background:#d6a66d;color:#1b100b}' +
      '.dw-pwa-install-close{' +
      'width:28px;height:28px;border:0;border-radius:50%;' +
      'background:transparent;color:inherit;opacity:.65;font-size:18px;line-height:1;' +
      'display:grid;place-items:center;cursor:pointer;' +
      '}' +
      '.dw-pwa-install-close:hover{opacity:1;background:rgba(120,85,55,.12)}' +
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
      '.dw-pwa-ios-backdrop{' +
      'position:fixed;inset:0;z-index:100005;display:grid;place-items:center;padding:18px;' +
      'background:rgba(20,10,5,.64);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);' +
      '}' +
      '.dw-pwa-ios-sheet{' +
      'width:min(390px,100%);padding:22px;border-radius:20px;' +
      'background:#fffdfa;color:#26170f;border:1px solid #e8ddd0;' +
      'box-shadow:0 24px 54px rgba(0,0,0,.3);font-family:"Ranade",sans-serif;' +
      '}' +
      ':root[data-theme="dark"] .dw-pwa-ios-sheet{background:#2b1b12;color:#fff5e8;border-color:#4a3425}' +
      '.dw-pwa-ios-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}' +
      '.dw-pwa-ios-head h3{margin:0;font-size:17px;font-weight:800}' +
      '.dw-pwa-ios-steps{margin:0;padding:0;list-style:none;display:grid;gap:10px;font-size:13.5px;line-height:1.45}' +
      '.dw-pwa-ios-steps li{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:12px;background:#f2e6d6}' +
      ':root[data-theme="dark"] .dw-pwa-ios-steps li{background:#3b2619}' +
      '.dw-pwa-ios-num{width:22px;height:22px;flex:0 0 22px;border-radius:50%;display:grid;place-items:center;background:#873b13;color:#fffaf2;font-size:12px;font-weight:800}' +
      ':root[data-theme="dark"] .dw-pwa-ios-num{background:#d6a66d;color:#1b100b}' +
      '@keyframes dwPwaSlideIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}' +
      '@media(max-width:700px){' +
      '.dw-pwa-install-banner{top:74px;left:12px;right:12px;max-width:none}' +
      '.dw-pwa-offline-banner{bottom:86px;white-space:normal;text-align:center;border-radius:14px}' +
      '}';
    document.head.appendChild(style);
  }

  function removeInstallBanner() {
    if (installBannerEl && installBannerEl.parentNode) {
      installBannerEl.parentNode.removeChild(installBannerEl);
    }
    installBannerEl = null;
  }

  function closeIosGuide() {
    if (iosModalEl && iosModalEl.parentNode) {
      iosModalEl.parentNode.removeChild(iosModalEl);
    }
    iosModalEl = null;
  }

  function showToast(message, isOnline) {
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

  function openIosGuide() {
    injectStyles();
    closeIosGuide();
    var backdrop = document.createElement('div');
    backdrop.className = 'dw-pwa-ios-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'dwPwaIosTitle');
    backdrop.innerHTML =
      '<div class="dw-pwa-ios-sheet">' +
        '<div class="dw-pwa-ios-head">' +
          '<h3 id="dwPwaIosTitle">Install Daily Word</h3>' +
          '<button type="button" class="dw-pwa-install-close" aria-label="Close">×</button>' +
        '</div>' +
        '<ol class="dw-pwa-ios-steps">' +
          '<li><span class="dw-pwa-ios-num">1</span><span>Tap the <strong>Share</strong> button in your browser bar.</span></li>' +
          '<li><span class="dw-pwa-ios-num">2</span><span>Scroll down and tap <strong>Add to Home Screen</strong>.</span></li>' +
          '<li><span class="dw-pwa-ios-num">3</span><span>Tap <strong>Add</strong> to use Daily Word like an app.</span></li>' +
        '</ol>' +
      '</div>';

    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop || e.target.closest('.dw-pwa-install-close')) {
        closeIosGuide();
      }
    });
    document.body.appendChild(backdrop);
    iosModalEl = backdrop;
  }

  function handleInstallClick() {
    if (deferredPrompt) {
      var promptEvent = deferredPrompt;
      deferredPrompt = null;
      promptEvent.prompt();
      promptEvent.userChoice.then(function (choice) {
        if (choice && choice.outcome === 'accepted') {
          removeInstallBanner();
        }
      }).catch(function () {});
      return;
    }

    if (isIOSDevice()) {
      openIosGuide();
    }
  }

  function showInstallBanner(mode) {
    if (isStandaloneMode() || wasDismissedRecently() || !document.body) return;
    if (installBannerEl) return;

    injectStyles();
    var banner = document.createElement('aside');
    banner.id = 'dwPwaInstallBanner';
    banner.className = 'dw-pwa-install-banner';
    banner.setAttribute('aria-label', 'Install Daily Word app');

    var subText = mode === 'ios'
      ? 'Add to your Home Screen for quick reading'
      : 'Install for quick offline Bible access';

    banner.innerHTML =
      '<div class="dw-pwa-install-icon">' +
        '<img src="/pwa-192x192.png" alt="Daily Word icon" width="40" height="40">' +
      '</div>' +
      '<div class="dw-pwa-install-copy">' +
        '<p class="dw-pwa-install-title">Install Daily Word</p>' +
        '<p class="dw-pwa-install-sub">' + subText + '</p>' +
      '</div>' +
      '<div class="dw-pwa-install-actions">' +
        '<button type="button" class="dw-pwa-install-btn">Install</button>' +
        '<button type="button" class="dw-pwa-install-close" aria-label="Dismiss install prompt">×</button>' +
      '</div>';

    banner.querySelector('.dw-pwa-install-btn').addEventListener('click', handleInstallClick);
    banner.querySelector('.dw-pwa-install-close').addEventListener('click', function () {
      markDismissed();
      removeInstallBanner();
    });

    document.body.appendChild(banner);
    installBannerEl = banner;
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
      var register = function () {
        try {
          navigator.serviceWorker
            .register('/sw.js', { scope: '/', updateViaCache: 'none' })
            .then(function (reg) {
              if (reg && typeof reg.update === 'function') {
                reg.update().catch(function () {});
              }
            })
            .catch(function () {});
        } catch (_) {}
      };
      if (document.readyState === 'complete') {
        register();
      } else {
        window.addEventListener('load', register, { once: true });
      }
    } catch (_) {}
  }

  function init() {
    registerServiceWorker();
    syncOfflineBanner();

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

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredPrompt = event;
      showInstallBanner('native');
    });

    window.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      removeInstallBanner();
      closeIosGuide();
      showToast('Daily Word app installed', true);
    });

    if (isIOSSafari() && !wasDismissedRecently()) {
      // Wait briefly so intro splash or initial paint settles cleanly
      setTimeout(function () {
        if (!deferredPrompt && !isStandaloneMode()) {
          showInstallBanner('ios');
        }
      }, 1600);
    }

    try {
      var mql = window.matchMedia('(display-mode: standalone)');
      if (mql && typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', function (e) {
          if (e.matches) {
            removeInstallBanner();
            closeIosGuide();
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
