(function (global) {
  'use strict';

  const DW = (global.DW = global.DW || {});

  function getNativeBridge() {
    return global.DailyWordAdminAndroid || null;
  }

  function isAndroidWebView() {
    if (getNativeBridge()) return true;
    if (global.Capacitor && typeof global.Capacitor.isNativePlatform === 'function') {
      try {
        if (global.Capacitor.isNativePlatform()) return true;
      } catch {
        // ignore
      }
    }
    const ua = String((global.navigator && global.navigator.userAgent) || '');
    return /Android/i.test(ua) && /;\s*wv\)/i.test(ua);
  }

  function isVisibleElement(el) {
    if (!el || !el.isConnected) return false;
    const style = global.getComputedStyle ? global.getComputedStyle(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) {
      return false;
    }
    const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return !rect || (rect.width > 0 && rect.height > 0);
  }

  function clickIfVisible(selector) {
    const el = document.querySelector(selector);
    if (el && isVisibleElement(el)) {
      el.click();
      return true;
    }
    return false;
  }

  function handleBackPress() {
    const closeSelectors = [
      '#dw-set-photo-preview-close',
      '#dw-set-admin-close',
      '#dw-confirm-close',
      '#dw-study-preview-close',
      '#dw-quiz-preview-close',
      '#dw-policy-close',
      '#dw-attempt-detail-close',
      '#dw-pe-modal-close',
      '#dw-pe-fullscreen-close',
      '#dw-sidebar-close-mobile',
    ];

    for (let i = 0; i < closeSelectors.length; i++) {
      if (clickIfVisible(closeSelectors[i])) {
        return 'closed';
      }
    }

    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && modalRoot.children.length > 0) {
      const genericClose = modalRoot.querySelector('button[aria-label*="Close" i], button[data-close-modal]');
      if (genericClose && isVisibleElement(genericClose)) {
        genericClose.click();
        return 'closed';
      }
    }

    const searchDropdown = document.getElementById('dw-topbar-search-dropdown');
    if (searchDropdown && !searchDropdown.classList.contains('hidden')) {
      searchDropdown.classList.add('hidden');
      return 'closed';
    }

    if (DW.App && typeof DW.App.goBack === 'function' && DW.App.goBack()) {
      return 'navigated';
    }

    return 'none';
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = function () {
        reject(new Error('Could not read file contents for download.'));
      };
      reader.readAsDataURL(blob);
    });
  }

  function saveFile(filename, mimeType, blobOrDataUrl) {
    const bridge = getNativeBridge();
    if (!bridge || typeof bridge.saveBase64File !== 'function') {
      return false;
    }

    const safeName = String(filename || 'daily-word-export').replace(/[^a-zA-Z0-9._-]+/g, '_');
    const safeMime = String(mimeType || 'application/octet-stream');

    if (typeof blobOrDataUrl === 'string') {
      const commaIdx = blobOrDataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? blobOrDataUrl.slice(commaIdx + 1) : blobOrDataUrl;
      Promise.resolve()
        .then(function () {
          const saved = bridge.saveBase64File(safeName, safeMime, base64);
          if (saved && DW.App && typeof DW.App.showNotice === 'function') {
            DW.App.showNotice('Saved "' + safeName + '" to your Downloads folder.');
          }
        })
        .catch(function () {
          if (DW.App && typeof DW.App.showNotice === 'function') {
            DW.App.showNotice('Unable to save file on this device.', true);
          }
        });
      return true;
    }

    if (blobOrDataUrl instanceof Blob) {
      blobToBase64(blobOrDataUrl)
        .then(function (base64) {
          const saved = bridge.saveBase64File(safeName, safeMime, base64);
          if (saved && DW.App && typeof DW.App.showNotice === 'function') {
            DW.App.showNotice('Saved "' + safeName + '" to your Downloads folder.');
          }
        })
        .catch(function () {
          if (DW.App && typeof DW.App.showNotice === 'function') {
            DW.App.showNotice('Unable to save file on this device.', true);
          }
        });
      return true;
    }

    return false;
  }

  function openExternalUrl(url) {
    const targetUrl = String(url || '').trim();
    if (!targetUrl) return false;
    const bridge = getNativeBridge();
    if (bridge && typeof bridge.openExternalUrl === 'function') {
      try {
        bridge.openExternalUrl(targetUrl);
        return true;
      } catch {
        // fallback below
      }
    }
    return false;
  }

  const biometric = {
    isAvailable: function () {
      const bridge = getNativeBridge();
      try {
        return Boolean(bridge && typeof bridge.isBiometricAvailable === 'function' && bridge.isBiometricAvailable());
      } catch {
        return false;
      }
    },
    hasSavedLogin: function () {
      const bridge = getNativeBridge();
      try {
        return Boolean(bridge && typeof bridge.hasBiometricLogin === 'function' && bridge.hasBiometricLogin());
      } catch {
        return false;
      }
    },
    enable: function (refreshToken) {
      const bridge = getNativeBridge();
      if (!bridge || typeof bridge.enableBiometricLogin !== 'function' || !refreshToken) return false;
      try {
        return Boolean(bridge.enableBiometricLogin(String(refreshToken)));
      } catch {
        return false;
      }
    },
    authenticate: function () {
      const bridge = getNativeBridge();
      if (!bridge || typeof bridge.authenticateBiometricLogin !== 'function') return false;
      try {
        return Boolean(bridge.authenticateBiometricLogin());
      } catch {
        return false;
      }
    },
    updateToken: function (refreshToken) {
      const bridge = getNativeBridge();
      if (!bridge || typeof bridge.updateBiometricRefreshToken !== 'function' || !refreshToken) return;
      try {
        bridge.updateBiometricRefreshToken(String(refreshToken));
      } catch {
        // ignore
      }
    },
    clear: function () {
      const bridge = getNativeBridge();
      if (!bridge || typeof bridge.clearBiometricLogin !== 'function') return;
      try {
        bridge.clearBiometricLogin();
      } catch {
        // ignore
      }
    },
  };

  function bindGlobalListeners() {
    if (isAndroidWebView()) {
      document.documentElement.classList.add('dw-android-webview');
    }

    document.addEventListener('click', function (e) {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      const publicLink = target.closest('a.dw-open-public-site');
      if (publicLink && getNativeBridge()) {
        const href = publicLink.href || 'https://365biblereading.pages.dev/';
        if (openExternalUrl(href)) {
          e.preventDefault();
          return;
        }
      }

      const downloadAnchor = target.closest('a[download]');
      if (downloadAnchor && getNativeBridge()) {
        const href = String(downloadAnchor.getAttribute('href') || '');
        const filename = downloadAnchor.getAttribute('download') || 'daily-word-file';
        if (href.startsWith('data:')) {
          e.preventDefault();
          const mimeMatch = href.match(/^data:([^;]+);/i);
          saveFile(filename, mimeMatch ? mimeMatch[1] : 'application/octet-stream', href);
        } else if (href.startsWith('blob:')) {
          e.preventDefault();
          fetch(href)
            .then(function (r) { return r.blob(); })
            .then(function (blob) {
              saveFile(filename, blob.type || 'application/octet-stream', blob);
            })
            .catch(function () {});
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindGlobalListeners, { once: true });
  } else {
    bindGlobalListeners();
  }

  DW.Android = {
    isAndroidApp: isAndroidWebView,
    hasBridge: function () { return Boolean(getNativeBridge()); },
    handleBackPress: handleBackPress,
    saveFile: saveFile,
    openExternalUrl: openExternalUrl,
    biometric: biometric,
  };
})(window);
