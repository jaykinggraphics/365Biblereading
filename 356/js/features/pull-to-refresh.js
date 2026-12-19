/* =========================================================
   DAILY WORD — UNIVERSAL PULL-TO-REFRESH
   File: js/features/pull-to-refresh.js
   Enables smooth swipe-down-to-reload on every page across
   Android WebView (Capacitor), PWAs, and mobile browsers.
   Properly ignores hidden modals (checks full ancestor chain),
   handles inner-scroll pages like Bible Reader, and respects
   active drawers, inputs, and scrolled lists.
   ========================================================= */
(function () {
  if (window.__DW_PTR_INIT__) return;
  window.__DW_PTR_INIT__ = true;

  var THRESHOLD = 68;
  var MAX_PULL = 110;
  var ACTIVATION_DY = 10;

  var startY = 0;
  var startX = 0;
  var tracking = false;
  var pulling = false;
  var refreshing = false;
  var currentPull = 0;
  var hapticFired = false;

  var indicator = null;
  var spinnerEl = null;
  var labelEl = null;

  function injectStyles() {
    if (document.getElementById('dw-ptr-styles')) return;
    var style = document.createElement('style');
    style.id = 'dw-ptr-styles';
    style.textContent = [
      '#dw-ptr-indicator{',
      '  position:fixed;top:0;left:50%;z-index:2147483000;',
      '  display:flex;align-items:center;gap:8px;',
      '  padding:8px 14px 8px 10px;',
      '  border-radius:9999px;',
      '  background:#ffffff;color:#542407;',
      '  border:1px solid #e7dcd4;',
      '  box-shadow:0 10px 28px rgba(35,21,14,0.16);',
      '  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;',
      '  font-size:12px;font-weight:700;line-height:1;',
      '  pointer-events:none;',
      '  opacity:0;',
      '  transform:translate(-50%,-76px);',
      '  transition:transform 0.2s ease,opacity 0.18s ease,border-color 0.15s ease,color 0.15s ease;',
      '  will-change:transform,opacity;',
      '}',
      '#dw-ptr-indicator.is-dragging{transition:none;}',
      '#dw-ptr-indicator.is-ready,#dw-ptr-indicator.is-refreshing{border-color:#e86324;color:#8b3a0e;}',
      'html.dark #dw-ptr-indicator,html[data-theme="dark"] #dw-ptr-indicator,html[data-admin-theme="dark"] #dw-ptr-indicator{',
      '  background:#1c1f26;color:#f4f5f7;border-color:#2f333e;',
      '  box-shadow:0 12px 30px rgba(0,0,0,0.45);',
      '}',
      'html.dark #dw-ptr-indicator.is-ready,html[data-theme="dark"] #dw-ptr-indicator.is-ready,html[data-admin-theme="dark"] #dw-ptr-indicator.is-ready,',
      'html.dark #dw-ptr-indicator.is-refreshing,html[data-theme="dark"] #dw-ptr-indicator.is-refreshing,html[data-admin-theme="dark"] #dw-ptr-indicator.is-refreshing{',
      '  border-color:#fb923c;color:#fb923c;',
      '}',
      '#dw-ptr-icon-wrap{',
      '  display:flex;align-items:center;justify-content:center;',
      '  width:22px;height:22px;border-radius:9999px;',
      '  background:#fdf0e7;color:#8b3a0e;',
      '  transition:transform 0.08s linear,background-color 0.15s ease,color 0.15s ease;',
      '}',
      '#dw-ptr-indicator.is-ready #dw-ptr-icon-wrap,#dw-ptr-indicator.is-refreshing #dw-ptr-icon-wrap{',
      '  background:#e86324;color:#ffffff;',
      '}',
      'html.dark #dw-ptr-icon-wrap,html[data-theme="dark"] #dw-ptr-icon-wrap,html[data-admin-theme="dark"] #dw-ptr-icon-wrap{',
      '  background:rgba(234,106,44,0.2);color:#fb923c;',
      '}',
      'html.dark #dw-ptr-indicator.is-ready #dw-ptr-icon-wrap,html[data-theme="dark"] #dw-ptr-indicator.is-ready #dw-ptr-icon-wrap,html[data-admin-theme="dark"] #dw-ptr-indicator.is-ready #dw-ptr-icon-wrap,',
      'html.dark #dw-ptr-indicator.is-refreshing #dw-ptr-icon-wrap,html[data-theme="dark"] #dw-ptr-indicator.is-refreshing #dw-ptr-icon-wrap,html[data-admin-theme="dark"] #dw-ptr-indicator.is-refreshing #dw-ptr-icon-wrap{',
      '  background:#ea6a2c;color:#ffffff;',
      '}',
      '#dw-ptr-indicator.is-refreshing #dw-ptr-icon-wrap svg{',
      '  animation:dwPtrSpin 0.75s linear infinite;',
      '}',
      '@keyframes dwPtrSpin{from{transform:rotate(0deg);}to{transform:rotate(360deg);}}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureIndicator() {
    if (indicator && indicator.isConnected) return;
    injectStyles();
    indicator = document.createElement('div');
    indicator.id = 'dw-ptr-indicator';
    indicator.setAttribute('role', 'status');
    indicator.setAttribute('aria-live', 'polite');
    indicator.innerHTML =
      '<span id="dw-ptr-icon-wrap" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M21 12a9 9 0 1 1-2.64-6.36"/>' +
          '<path d="M21 3v6h-6"/>' +
        '</svg>' +
      '</span>' +
      '<span id="dw-ptr-label">Pull to refresh</span>';
    document.body.appendChild(indicator);
    spinnerEl = indicator.querySelector('#dw-ptr-icon-wrap');
    labelEl = indicator.querySelector('#dw-ptr-label');
  }

  function getDocScrollTop() {
    var se = document.scrollingElement;
    return Math.max(
      window.scrollY || 0,
      window.pageYOffset || 0,
      se ? se.scrollTop || 0 : 0,
      (document.documentElement && document.documentElement.scrollTop) || 0,
      (document.body && document.body.scrollTop) || 0
    );
  }

  function isElementActuallyVisible(el) {
    if (!el || !el.isConnected) return false;
    try {
      var rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
    } catch (_) {
      return false;
    }
    var cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hidden || cur.getAttribute('aria-hidden') === 'true') return false;
      try {
        var st = window.getComputedStyle(cur);
        if (
          st.display === 'none' ||
          st.visibility === 'hidden' ||
          parseFloat(st.opacity || '1') <= 0.01
        ) {
          return false;
        }
      } catch (_) {}
      cur = cur.parentElement;
    }
    return true;
  }

  function hasBlockingOverlay() {
    var html = document.documentElement;
    var body = document.body;
    if (
      (html && html.classList.contains('dw-scroll-locked')) ||
      (body && (
        body.classList.contains('dw-scroll-locked') ||
        body.classList.contains('photo-modal-open') ||
        body.classList.contains('profile-notice-open') ||
        body.classList.contains('community-auth-required')
      ))
    ) {
      return true;
    }

    var overlays = document.querySelectorAll(
      '[role="dialog"], .photo-modal, .recovery-modal, .daily-poster-modal.show, #dw-sidebar-backdrop, #communityReflectionModal.open, #communityReflectionModal.is-open, #communityReflectionModal.show, .bible-modal.show, .bible-modal.open'
    );
    for (var i = 0; i < overlays.length; i++) {
      if (isElementActuallyVisible(overlays[i])) {
        return true;
      }
    }
    return false;
  }

  function isBlockedTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    if (
      target.closest(
        'input, textarea, select, [contenteditable="true"], #dw-pe-stage, .photo-crop-window, #floatingBibleDrawer, .daily-emoji-tray, [data-no-ptr], .gjs-editor, .gjs-cv-canvas'
      )
    ) {
      return true;
    }

    // Ignore touches inside a visible scrollable element that is NOT at the very top
    var el = target;
    while (el && el !== document.body && el !== document.documentElement) {
      try {
        var st = window.getComputedStyle(el);
        var oy = st.overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
          if (el.scrollTop > 2) return true;
        }
      } catch (_) {}
      el = el.parentElement;
    }
    return false;
  }

  function updateVisual(pull) {
    if (!indicator) return;
    var ready = pull >= THRESHOLD;
    var progress = Math.min(1, pull / THRESHOLD);
    var topOffset = Math.max(-76, Math.min(MAX_PULL - 42, pull - 48));

    indicator.classList.add('is-dragging');
    indicator.classList.toggle('is-ready', ready);
    indicator.style.opacity = String(Math.min(1, progress * 1.15));
    indicator.style.transform = 'translate(-50%, ' + topOffset + 'px)';

    if (spinnerEl) {
      spinnerEl.style.transform = 'rotate(' + Math.round(progress * 270) + 'deg)';
    }
    if (labelEl) {
      labelEl.textContent = ready ? 'Release to refresh' : 'Pull to refresh';
    }

    if (ready && !hapticFired) {
      hapticFired = true;
      try {
        if (navigator.vibrate) navigator.vibrate(12);
      } catch (_) {}
    } else if (!ready) {
      hapticFired = false;
    }
  }

  function resetVisual() {
    if (!indicator) return;
    indicator.classList.remove('is-dragging', 'is-ready', 'is-refreshing');
    indicator.style.opacity = '0';
    indicator.style.transform = 'translate(-50%, -76px)';
    if (spinnerEl) spinnerEl.style.transform = '';
    if (labelEl) labelEl.textContent = 'Pull to refresh';
    currentPull = 0;
    hapticFired = false;
  }

  function triggerRefresh() {
    refreshing = true;
    ensureIndicator();
    indicator.classList.remove('is-dragging', 'is-ready');
    indicator.classList.add('is-refreshing');
    indicator.style.opacity = '1';
    indicator.style.transform = 'translate(-50%, 18px)';
    if (spinnerEl) spinnerEl.style.transform = '';
    if (labelEl) labelEl.textContent = 'Refreshing…';

    window.setTimeout(function () {
      try {
        window.location.reload();
      } catch (_) {
        window.location.href = window.location.href;
      }
    }, 200);

    window.setTimeout(function () {
      refreshing = false;
      resetVisual();
    }, 4500);
  }

  function onTouchStart(e) {
    if (refreshing) return;
    if (!e.touches || e.touches.length !== 1) {
      tracking = false;
      return;
    }
    if (getDocScrollTop() > 2) {
      tracking = false;
      return;
    }
    if (hasBlockingOverlay() || isBlockedTarget(e.target)) {
      tracking = false;
      return;
    }
    startY = e.touches[0].clientY;
    startX = e.touches[0].clientX;
    tracking = true;
    pulling = false;
    currentPull = 0;
    hapticFired = false;
  }

  function onTouchMove(e) {
    if (!tracking || refreshing) return;
    if (!e.touches || e.touches.length !== 1) {
      tracking = false;
      pulling = false;
      resetVisual();
      return;
    }
    if (getDocScrollTop() > 2 && !pulling) {
      tracking = false;
      return;
    }

    var dy = e.touches[0].clientY - startY;
    var dx = e.touches[0].clientX - startX;

    if (!pulling) {
      if (dy < -4 || (Math.abs(dx) > 14 && Math.abs(dx) > dy)) {
        tracking = false;
        return;
      }
      if (dy > ACTIVATION_DY && dy > Math.abs(dx) * 1.3) {
        pulling = true;
        ensureIndicator();
      } else {
        return;
      }
    }

    if (dy <= 0) {
      pulling = false;
      resetVisual();
      return;
    }

    if (e.cancelable) {
      e.preventDefault();
    }
    currentPull = Math.min(MAX_PULL, Math.pow(dy, 0.85) * 1.5);
    updateVisual(currentPull);
  }

  function onTouchEnd() {
    if (!tracking && !pulling) return;
    var shouldRefresh = pulling && currentPull >= THRESHOLD;
    tracking = false;
    pulling = false;

    if (shouldRefresh) {
      triggerRefresh();
    } else {
      resetVisual();
    }
  }

  // Use capture phase so nested swipe handlers never swallow pull-to-refresh
  document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
  document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
  document.addEventListener('touchcancel', onTouchEnd, { passive: true, capture: true });

  window.addEventListener('pageshow', function (event) {
    if (event.persisted) {
      refreshing = false;
      tracking = false;
      pulling = false;
      resetVisual();
    }
  });
})();
