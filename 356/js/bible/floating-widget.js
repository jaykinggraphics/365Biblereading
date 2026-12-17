/* =========================================================
   DAILY WORD — DRAGGABLE FLOATING "READ BIBLE" WIDGET
   File: js/bible/floating-widget.js
   Renders a prominent draggable floating Bible button with
   a circular Bible icon badge & "Read Bible" label on every page.
   Includes light/dark mode styling & switch transition effect.
   Dragging moves it anywhere on screen; tapping opens /bible.html.
   ========================================================= */
(function () {
  if (window.__dwPreLaunchLocked || document.documentElement.classList.contains('dw-launch-locked')) {
    return;
  }
  if (document.body?.dataset?.page === 'bible' || location.pathname === '/bible.html') {
    return;
  }
  if (document.getElementById('dwFloatingBibleBtn')) {
    return;
  }

  var POS_STORAGE_KEY = 'dw-floating-bible-pos';
  var RETURN_TO_KEY = 'dw-bible-return-to';
  var MARGIN = 12;

  function injectStyles() {
    if (document.getElementById('dwFloatingBibleStyles')) return;
    var style = document.createElement('style');
    style.id = 'dwFloatingBibleStyles';
    style.textContent =
      '.dw-floating-bible{' +
      'position:fixed;z-index:999;display:inline-flex;align-items:center;gap:10px;' +
      'min-height:52px;padding:6px 18px 6px 6px;border-radius:999px;' +
      'border:1.5px solid rgba(255,250,242,.52);' +
      'background:linear-gradient(135deg,#9b4517 0%,#5c2508 100%);' +
      'color:#fffaf2;' +
      'font-family:"Ranade",sans-serif;font-size:14px;font-weight:800;letter-spacing:.01em;line-height:1;' +
      'white-space:nowrap;' +
      'box-shadow:0 0 0 3px rgba(135,59,19,.16),0 14px 34px rgba(38,23,15,.28),0 4px 12px rgba(38,23,15,.18);' +
      'cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none;' +
      '-webkit-tap-highlight-color:transparent;' +
      'transition:background .34s ease,color .34s ease,border-color .34s ease,box-shadow .34s ease,transform .28s cubic-bezier(.22,1,.36,1),opacity .2s ease;' +
      '}' +
      '.dw-floating-bible:hover{' +
      'box-shadow:0 0 0 5px rgba(135,59,19,.24),0 18px 40px rgba(38,23,15,.34),0 6px 16px rgba(38,23,15,.22);' +
      'transform:translateY(-2px) scale(1.03);' +
      '}' +
      '.dw-floating-bible:focus-visible{' +
      'outline:2px solid #873b13;outline-offset:4px;' +
      '}' +
      '.dw-floating-bible.is-dragging{' +
      'cursor:grabbing;transform:scale(1.05);opacity:.95;' +
      'box-shadow:0 22px 46px rgba(24,12,5,.42);transition:none;' +
      '}' +
      '.dw-floating-bible.is-theme-switching{' +
      'transform:scale(1.07);' +
      '}' +
      '.dw-floating-bible-circle{' +
      'width:40px;height:40px;flex:0 0 40px;border-radius:50%;' +
      'display:grid;place-items:center;' +
      'background:linear-gradient(145deg,#fffaf2 0%,#f2e0c8 100%);' +
      'color:#6c2d0b;' +
      'box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 2px 8px rgba(28,12,5,.24);' +
      'transition:background .34s ease,color .34s ease,transform .36s cubic-bezier(.22,1,.36,1),box-shadow .34s ease;' +
      '}' +
      '.dw-floating-bible.is-theme-switching .dw-floating-bible-circle{' +
      'transform:scale(1.12) rotate(18deg);' +
      '}' +
      '.dw-floating-bible svg{' +
      'width:20px;height:20px;display:block;fill:none;stroke:currentColor;' +
      'stroke-width:2.05;stroke-linecap:round;stroke-linejoin:round;' +
      '}' +
      '.dw-floating-bible-text{' +
      'display:inline-block;font-family:"Ranade",sans-serif;font-weight:800;letter-spacing:.01em;' +
      '}' +
      ':root[data-theme="dark"] .dw-floating-bible{' +
      'background:linear-gradient(135deg,#3d2416 0%,#1d1009 100%);' +
      'border-color:rgba(230,169,114,.68);color:#fff5e8;' +
      'box-shadow:0 0 0 3px rgba(230,169,114,.18),0 16px 38px rgba(0,0,0,.58);' +
      '}' +
      ':root[data-theme="dark"] .dw-floating-bible-circle{' +
      'background:linear-gradient(145deg,#f2c896 0%,#d18f52 100%);' +
      'color:#1f1109;' +
      'box-shadow:inset 0 1px 0 rgba(255,248,236,.6),0 2px 10px rgba(0,0,0,.38);' +
      '}' +
      ':root[data-theme="dark"] .dw-floating-bible:hover{' +
      'border-color:rgba(245,213,172,.86);' +
      'box-shadow:0 0 0 5px rgba(230,169,114,.26),0 20px 44px rgba(0,0,0,.66);' +
      '}' +
      ':root[data-theme="dark"] .dw-floating-bible:focus-visible{' +
      'outline-color:#e6a972;' +
      '}' +
      'html.intro-active .dw-floating-bible,' +
      'html.modal-open .dw-floating-bible,' +
      'body.modal-open .dw-floating-bible,' +
      'body.quick-actions-open .dw-floating-bible,' +
      'body.photo-modal-open .dw-floating-bible,' +
      'body.register-photo-modal-open .dw-floating-bible{opacity:0;pointer-events:none}' +
      '@media(max-width:700px){' +
      '.dw-floating-bible{min-height:54px;padding:6px 19px 6px 6px;gap:10px;font-size:14.5px;border-width:2px}' +
      '.dw-floating-bible-circle{width:42px;height:42px;flex-basis:42px}' +
      '.dw-floating-bible svg{width:21px;height:21px}' +
      '}';
    document.head.appendChild(style);
  }

  function clampPosition(left, top, el) {
    var rect = el.getBoundingClientRect();
    var w = rect.width || 156;
    var h = rect.height || 54;
    var maxLeft = Math.max(MARGIN, window.innerWidth - w - MARGIN);
    var maxTop = Math.max(MARGIN, window.innerHeight - h - MARGIN);
    return {
      left: Math.min(Math.max(MARGIN, left), maxLeft),
      top: Math.min(Math.max(MARGIN, top), maxTop)
    };
  }

  function applyDefaultPosition(el) {
    var rect = el.getBoundingClientRect();
    var w = rect.width || 156;
    var h = rect.height || 54;
    var hasBottomNav = Boolean(document.querySelector('.bottom-nav'));
    var bottomOffset = hasBottomNav && window.innerWidth <= 900 ? 94 : 20;
    var rightOffset = window.innerWidth <= 700 ? 14 : 22;
    var pos = clampPosition(
      window.innerWidth - w - rightOffset,
      window.innerHeight - h - bottomOffset,
      el
    );
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
  }

  function restoreOrDefaultPosition(el) {
    try {
      var raw = localStorage.getItem(POS_STORAGE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved.rx === 'number' && typeof saved.ry === 'number') {
          var rect = el.getBoundingClientRect();
          var w = rect.width || 156;
          var h = rect.height || 54;
          var maxLeft = Math.max(MARGIN, window.innerWidth - w - MARGIN);
          var maxTop = Math.max(MARGIN, window.innerHeight - h - MARGIN);
          var pos = clampPosition(saved.rx * maxLeft, saved.ry * maxTop, el);
          el.style.left = pos.left + 'px';
          el.style.top = pos.top + 'px';
          return;
        }
      }
    } catch (_) {}
    applyDefaultPosition(el);
  }

  function savePosition(left, top, el) {
    try {
      var rect = el.getBoundingClientRect();
      var w = rect.width || 156;
      var h = rect.height || 54;
      var maxLeft = Math.max(1, window.innerWidth - w - MARGIN);
      var maxTop = Math.max(1, window.innerHeight - h - MARGIN);
      localStorage.setItem(
        POS_STORAGE_KEY,
        JSON.stringify({
          rx: Math.min(1, Math.max(0, left / maxLeft)),
          ry: Math.min(1, Math.max(0, top / maxTop))
        })
      );
    } catch (_) {}
  }

  function openStandaloneBible() {
    try {
      sessionStorage.setItem(
        RETURN_TO_KEY,
        location.pathname + (location.search || '') + (location.hash || '')
      );
    } catch (_) {}
    location.href = '/bible.html';
  }

  function watchThemeSwitchEffect(btn) {
    var lastTheme = document.documentElement.dataset.theme || 'light';
    var timer = null;

    function triggerEffect() {
      var nextTheme = document.documentElement.dataset.theme || 'light';
      if (nextTheme === lastTheme) return;
      lastTheme = nextTheme;
      btn.classList.add('is-theme-switching');
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        btn.classList.remove('is-theme-switching');
      }, 380);
    }

    if (typeof MutationObserver === 'function') {
      var observer = new MutationObserver(triggerEffect);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme']
      });
    }
  }

  function mountWidget() {
    if (!document.body || document.getElementById('dwFloatingBibleBtn')) return;
    injectStyles();

    var btn = document.createElement('button');
    btn.id = 'dwFloatingBibleBtn';
    btn.type = 'button';
    btn.className = 'dw-floating-bible';
    btn.setAttribute('aria-label', 'Read Bible (drag to move)');
    btn.title = 'Read Bible (drag to move)';
    btn.innerHTML =
      '<span class="dw-floating-bible-circle" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24">' +
      '<path d="M12 6.5v14"/>' +
      '<path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H10a2 2 0 0 1 2 2v15.5a2.5 2.5 0 0 0-2.5-2H4.5A1.5 1.5 0 0 1 3 17V5.5Z"/>' +
      '<path d="M21 5.5A2.5 2.5 0 0 0 18.5 3H14a2 2 0 0 0-2 2v15.5a2.5 2.5 0 0 1 2.5-2h5a1.5 1.5 0 0 0 1.5-1.5V5.5Z"/>' +
      '</svg>' +
      '</span>' +
      '<span class="dw-floating-bible-text">Read Bible</span>';

    document.body.appendChild(btn);
    restoreOrDefaultPosition(btn);
    watchThemeSwitchEffect(btn);

    var dragState = null;
    var suppressClickUntil = 0;

    btn.addEventListener('pointerdown', function (event) {
      if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
        return;
      }
      var rect = btn.getBoundingClientRect();
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startLeft: rect.left,
        startTop: rect.top,
        moved: false
      };
      try {
        btn.setPointerCapture(event.pointerId);
      } catch (_) {}
    });

    btn.addEventListener('pointermove', function (event) {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      var dx = event.clientX - dragState.startX;
      var dy = event.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) >= 6) {
        dragState.moved = true;
        btn.classList.add('is-dragging');
      }
      if (dragState.moved) {
        var pos = clampPosition(dragState.startLeft + dx, dragState.startTop + dy, btn);
        btn.style.left = pos.left + 'px';
        btn.style.top = pos.top + 'px';
      }
    });

    function finishDrag(event, cancelled) {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      var wasMoved = dragState.moved;
      dragState = null;
      btn.classList.remove('is-dragging');
      try {
        if (btn.hasPointerCapture(event.pointerId)) {
          btn.releasePointerCapture(event.pointerId);
        }
      } catch (_) {}

      if (wasMoved) {
        suppressClickUntil = Date.now() + 260;
        var rect = btn.getBoundingClientRect();
        savePosition(rect.left, rect.top, btn);
      } else if (!cancelled) {
        suppressClickUntil = Date.now() + 260;
        openStandaloneBible();
      }
    }

    btn.addEventListener('pointerup', function (event) {
      finishDrag(event, false);
    });

    btn.addEventListener('pointercancel', function (event) {
      finishDrag(event, true);
    });

    btn.addEventListener('click', function (event) {
      if (Date.now() < suppressClickUntil) {
        event.preventDefault();
        return;
      }
      openStandaloneBible();
    });

    function syncBounds() {
      var rect = btn.getBoundingClientRect();
      var pos = clampPosition(rect.left, rect.top, btn);
      btn.style.left = pos.left + 'px';
      btn.style.top = pos.top + 'px';
    }

    window.addEventListener('resize', syncBounds);
    window.addEventListener('pageshow', function () {
      restoreOrDefaultPosition(btn);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountWidget, { once: true });
  } else {
    mountWidget();
  }
})();
