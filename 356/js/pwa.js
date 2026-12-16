/* =========================================================
   DAILY WORD — PUBLIC PWA INSTALL & OFFLINE CONTROLLER
   File: js/pwa.js
   Registers /sw.js, shows a polished pop-up install notification
   (native one-tap via beforeinstallprompt + device-aware guide
   fallback), and displays offline status on public pages only.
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
  var guideModalEl = null;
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

  function isAndroidDevice() {
    return /android/i.test(window.navigator.userAgent || '');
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
      'position:fixed;top:88px;right:20px;z-index:1005;' +
      'display:flex;flex-direction:column;gap:11px;' +
      'width:min(350px,calc(100vw - 24px));padding:14px 15px;' +
      'border-radius:18px;border:1px solid rgba(135,59,19,.24);' +
      'background:rgba(255,253,250,.98);color:#26170f;' +
      'box-shadow:0 20px 48px rgba(38,23,15,.22),0 4px 14px rgba(38,23,15,.1);' +
      '-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);' +
      'font-family:"Ranade",sans-serif;animation:dwPwaPopIn .34s cubic-bezier(.22,1,.36,1);' +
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
      'width:46px;height:46px;flex:0 0 46px;border-radius:12px;overflow:hidden;' +
      'border:1px solid rgba(120,85,55,.22);background:#594200;' +
      'box-shadow:0 4px 10px rgba(38,23,15,.14);' +
      '}' +
      '.dw-pwa-install-icon img{width:100%;height:100%;display:block;object-fit:cover}' +
      '.dw-pwa-install-copy{min-width:0;flex:1}' +
      '.dw-pwa-install-title{margin:0;font-size:14px;font-weight:800;line-height:1.25}' +
      '.dw-pwa-install-sub{margin:3px 0 0;font-size:12px;line-height:1.38;color:#6f5f52}' +
      ':root[data-theme="dark"] .dw-pwa-install-sub{color:#cbb9a6}' +
      '.dw-pwa-install-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px}' +
      '.dw-pwa-install-btn{' +
      'flex:1;border:0;border-radius:11px;padding:9px 14px;' +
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
      '.dw-pwa-guide-backdrop{' +
      'position:fixed;inset:0;z-index:100005;display:grid;place-items:center;padding:18px;' +
      'background:rgba(20,10,5,.64);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);' +
      '}' +
      '.dw-pwa-guide-sheet{' +
      'width:min(410px,100%);padding:22px;border-radius:20px;' +
      'background:#fffdfa;color:#26170f;border:1px solid #e8ddd0;' +
      'box-shadow:0 24px 54px rgba(0,0,0,.3);font-family:"Ranade",sans-serif;' +
      '}' +
      ':root[data-theme="dark"] .dw-pwa-guide-sheet{background:#2b1b12;color:#fff5e8;border-color:#4a3425}' +
      '.dw-pwa-guide-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}' +
      '.dw-pwa-guide-head h3{margin:0;font-size:17px;font-weight:800}' +
      '.dw-pwa-guide-note{margin:0 0 14px;font-size:12.5px;line-height:1.45;color:#6f5f52}' +
      ':root[data-theme="dark"] .dw-pwa-guide-note{color:#cbb9a6}' +
      '.dw-pwa-guide-steps{margin:0;padding:0;list-style:none;display:grid;gap:10px;font-size:13.5px;line-height:1.45}' +
      '.dw-pwa-guide-steps li{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:12px;background:#f2e6d6}' +
      ':root[data-theme="dark"] .dw-pwa-guide-steps li{background:#3b2619}' +
      '.dw-pwa-guide-num{width:22px;height:22px;flex:0 0 22px;border-radius:50%;display:grid;place-items:center;background:#873b13;color:#fffaf2;font-size:12px;font-weight:800}' +
      ':root[data-theme="dark"] .dw-pwa-guide-num{background:#d6a66d;color:#1b100b}' +
      '.dw-pwa-guide-done{margin-top:14px;width:100%;border:0;border-radius:11px;padding:10px 14px;background:#873b13;color:#fffaf2;font-family:"Ranade",sans-serif;font-size:13px;font-weight:800;cursor:pointer}' +
      ':root[data-theme="dark"] .dw-pwa-guide-done{background:#d6a66d;color:#1b100b}' +
      '@keyframes dwPwaPopIn{from{opacity:0;transform:translateY(-12px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}' +
      '@media(max-width:700px){' +
      '.dw-pwa-install-banner{top:76px;left:12px;right:12px;width:auto}' +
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

  function closeInstallGuide() {
    if (guideModalEl && guideModalEl.parentNode) {
      guideModalEl.parentNode.removeChild(guideModalEl);
    }
    guideModalEl = null;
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

  function openInstallGuide() {
    if (!document.body) return;
    injectStyles();
    closeInstallGuide();

    var stepsHtml = '';
    var noteText = 'Install Daily Word on your device for instant opening and offline Scripture access.';

    if (isIOSDevice()) {
      stepsHtml =
        '<li><span class="dw-pwa-guide-num">1</span><span>Tap the <strong>Share</strong> icon in Safari\'s toolbar.</span></li>' +
        '<li><span class="dw-pwa-guide-num">2</span><span>Scroll down and tap <strong>Add to Home Screen</strong>.</span></li>' +
        '<li><span class="dw-pwa-guide-num">3</span><span>Tap <strong>Add</strong> to install Daily Word as an app.</span></li>';
    } else if (isAndroidDevice()) {
      stepsHtml =
        '<li><span class="dw-pwa-guide-num">1</span><span>Tap the browser <strong>⋮ Menu</strong> button at the top right.</span></li>' +
        '<li><span class="dw-pwa-guide-num">2</span><span>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</span></li>' +
        '<li><span class="dw-pwa-guide-num">3</span><span>Tap <strong>Install</strong> to place Daily Word on your home screen.</span></li>';
    } else {
      stepsHtml =
        '<li><span class="dw-pwa-guide-num">1</span><span>Open this site directly in Chrome or Edge (not inside an embedded preview frame).</span></li>' +
        '<li><span class="dw-pwa-guide-num">2</span><span>Click the <strong>Install icon</strong> in the address bar or open <strong>⋮ Menu → Cast, save, and share → Install Daily Word</strong>.</span></li>' +
        '<li><span class="dw-pwa-guide-num">3</span><span>Click <strong>Install</strong> to launch it in its own app window.</span></li>';
    }

    if (isInIframe()) {
      noteText = 'You are viewing inside an embedded preview window. Open the website directly in a full browser tab to trigger one-tap installation.';
    }

    var backdrop = document.createElement('div');
    backdrop.className = 'dw-pwa-guide-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'dwPwaGuideTitle');
    backdrop.innerHTML =
      '<div class="dw-pwa-guide-sheet">' +
        '<div class="dw-pwa-guide-head">' +
          '<h3 id="dwPwaGuideTitle">Install Daily Word App</h3>' +
          '<button type="button" class="dw-pwa-install-close" aria-label="Close">×</button>' +
        '</div>' +
        '<p class="dw-pwa-guide-note">' + noteText + '</p>' +
        '<ol class="dw-pwa-guide-steps">' + stepsHtml + '</ol>' +
        '<button type="button" class="dw-pwa-guide-done">Got it</button>' +
      '</div>';

    backdrop.addEventListener('click', function (e) {
      if (
        e.target === backdrop ||
        e.target.closest('.dw-pwa-install-close') ||
        e.target.closest('.dw-pwa-guide-done')
      ) {
        closeInstallGuide();
      }
    });
    document.body.appendChild(backdrop);
    guideModalEl = backdrop;
  }

  function handleInstallClick() {
    if (deferredPrompt) {
      var promptEvent = deferredPrompt;
      deferredPrompt = null;
      promptEvent.prompt();
      promptEvent.userChoice
        .then(function (choice) {
          if (choice && choice.outcome === 'accepted') {
            removeInstallBanner();
          }
        })
        .catch(function () {});
      return;
    }

    openInstallGuide();
  }

  function showInstallBanner() {
    if (isStandaloneMode() || wasDismissedRecently() || !document.body) return;
    if (installBannerEl) return;

    injectStyles();
    var banner = document.createElement('aside');
    banner.id = 'dwPwaInstallBanner';
    banner.className = 'dw-pwa-install-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Install Daily Word app');

    banner.innerHTML =
      '<div class="dw-pwa-install-top">' +
        '<div class="dw-pwa-install-icon">' +
          '<img src="/pwa-192x192.png" alt="Daily Word icon" width="46" height="46">' +
        '</div>' +
        '<div class="dw-pwa-install-copy">' +
          '<p class="dw-pwa-install-title">Install Daily Word App</p>' +
          '<p class="dw-pwa-install-sub">Add to your home screen for quick, offline Bible access.</p>' +
        '</div>' +
        '<button type="button" class="dw-pwa-install-close" aria-label="Close install notification">×</button>' +
      '</div>' +
      '<div class="dw-pwa-install-actions">' +
        '<button type="button" class="dw-pwa-later-btn">Not now</button>' +
        '<button type="button" class="dw-pwa-install-btn">Install App</button>' +
      '</div>';

    banner.querySelector('.dw-pwa-install-btn').addEventListener('click', handleInstallClick);
    banner.querySelector('.dw-pwa-later-btn').addEventListener('click', function () {
      markDismissed();
      removeInstallBanner();
    });
    banner.querySelector('.dw-pwa-install-close').addEventListener('click', function () {
      markDismissed();
      removeInstallBanner();
    });

    document.body.appendChild(banner);
    installBannerEl = banner;
  }

  function schedulePopupAfterIntro() {
    if (isStandaloneMode() || wasDismissedRecently()) return;

    var reveal = function () {
      setTimeout(function () {
        if (!isStandaloneMode() && !wasDismissedRecently()) {
          showInstallBanner();
        }
      }, 650);
    };

    var splash = document.getElementById('siteIntroSplash');
    if (splash && !window.__dwIntroFinished && document.documentElement.classList.contains('intro-active')) {
      window.addEventListener('dw:intro-finished', reveal, { once: true });
      setTimeout(reveal, 2200);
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
      showInstallBanner();
    });

    window.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      removeInstallBanner();
      closeInstallGuide();
      showToast('Daily Word app installed', true);
    });

    schedulePopupAfterIntro();

    try {
      var mql = window.matchMedia('(display-mode: standalone)');
      if (mql && typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', function (e) {
          if (e.matches) {
            removeInstallBanner();
            closeInstallGuide();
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
