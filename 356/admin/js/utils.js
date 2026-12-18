(function (global) {
  const DW = (global.DW = global.DW || {});

  DW.DEFAULT_HERO_IMAGE = 'assets/images/default_homepage_hero_1797261462694.jpg';

  DW.escapeHtml = function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, function (char) {
      const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };
      return map[char] || char;
    });
  };

  DW.icon = function icon(name, className) {
    return `<i data-lucide="${DW.escapeHtml(name)}" class="${DW.escapeHtml(className || 'h-4 w-4')}" aria-hidden="true"></i>`;
  };

  DW.renderIcons = function renderIcons() {
    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons();
    }
  };

  DW.formatShortDate = function formatShortDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  DW.formatAttemptTime = function formatAttemptTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  DW.downloadCsv = function downloadCsv(filename, headers, rows) {
    function escapeCell(value) {
      const str = String(value ?? '').replace(/\r?\n/g, ' ');
      if (/[",]/.test(str)) {
        return '"' + str.replace(/"/g, '""') + '"';
      }
      return str;
    }

    const lines = [];
    if (Array.isArray(headers) && headers.length > 0) {
      lines.push(headers.map(escapeCell).join(','));
    }
    (Array.isArray(rows) ? rows : []).forEach(function (row) {
      lines.push((Array.isArray(row) ? row : []).map(escapeCell).join(','));
    });

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const safeFilename = filename || 'daily-word-export.csv';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    if (DW.Android && typeof DW.Android.saveFile === 'function') {
      if (DW.Android.saveFile(safeFilename, 'text/csv;charset=utf-8', blob)) {
        return;
      }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = safeFilename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(function () {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);
  };

  DW.friendlyError = function friendlyError(err, fallback) {
    const safeFallback = fallback || 'Something went wrong. Please try again.';
    if (!err) return safeFallback;
    const raw = typeof err === 'string' ? err : String(err.message || '');
    const code = typeof err === 'object' && err !== null ? String(err.code || '') : '';
    const combined = `${code} ${raw}`.toLowerCase();
    if (/42501|permission denied|row-level security|rls/.test(combined)) {
      return 'You do not have database permission for this action.';
    }
    if (/23505|duplicate key|already exists/.test(combined)) {
      return 'A record with these details already exists.';
    }
    if (/failed to fetch|network|fetcherror|load failed|timeout|timed out/.test(combined)) {
      return 'Unable to reach the server right now. Check your connection and try again.';
    }
    if (/jwt|token|session|unauthorized|not authenticated/.test(combined)) {
      return 'Your session expired. Please sign in again.';
    }
    if (/bucket|storage|object not found|payload too large|413/.test(combined)) {
      return 'The image could not be uploaded right now. Please try a smaller JPG, PNG, or WEBP file.';
    }
    return safeFallback;
  };

  (function setupOverlayScrollLock() {
    let locked = false;
    let savedScrollY = 0;
    let lastTouchY = 0;
    let observerStarted = false;

    function isElementVisible(el) {
      if (!el || !el.isConnected) return false;
      const style = global.getComputedStyle ? global.getComputedStyle(el) : null;
      if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
      return true;
    }

    function hasActiveOverlay() {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      for (let i = 0; i < dialogs.length; i++) {
        if (isElementVisible(dialogs[i])) return true;
      }
      const sidebarBackdrop = document.getElementById('dw-sidebar-backdrop');
      if (sidebarBackdrop && isElementVisible(sidebarBackdrop)) return true;
      return false;
    }

    function findScrollableWithinOverlay(startTarget) {
      if (!startTarget || typeof startTarget.closest !== 'function') return null;
      const boundary = startTarget.closest('[role="dialog"], aside') || null;
      if (!boundary) return null;
      let el = startTarget;
      while (el && el !== document.body && el !== document.documentElement) {
        const style = global.getComputedStyle ? global.getComputedStyle(el) : null;
        if (style) {
          const overflowY = style.overflowY;
          if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
            return el;
          }
        }
        if (el === boundary) break;
        el = el.parentElement;
      }
      return null;
    }

    function onLockedTouchStart(e) {
      if (!locked || !e.touches || e.touches.length !== 1) return;
      lastTouchY = e.touches[0].clientY;
    }

    function onLockedTouchMove(e) {
      if (!locked || !e.touches || e.touches.length !== 1) return;
      const target = e.target;
      if (target && typeof target.closest === 'function') {
        if (target.closest('input[type="range"], #dw-pe-stage')) return;
      }
      const currentY = e.touches[0].clientY;
      const deltaY = currentY - lastTouchY;
      lastTouchY = currentY;

      const scrollable = findScrollableWithinOverlay(target);
      if (!scrollable) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      const atTop = scrollable.scrollTop <= 0;
      const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
      if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
        if (e.cancelable) e.preventDefault();
      }
    }

    let usedFixedBodyLock = false;

    function shouldUseFixedBodyLock() {
      if (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) {
        return true;
      }
      return global.innerWidth < 1024;
    }

    function applyLock() {
      if (locked) return;
      locked = true;
      savedScrollY = global.scrollY || global.pageYOffset || document.documentElement.scrollTop || 0;
      const scrollbarWidth = Math.max(0, global.innerWidth - document.documentElement.clientWidth);
      usedFixedBodyLock = shouldUseFixedBodyLock();

      document.documentElement.classList.add('dw-scroll-locked');
      document.body.classList.add('dw-scroll-locked');
      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = `${scrollbarWidth}px`;
      }
      if (usedFixedBodyLock) {
        document.body.style.position = 'fixed';
        document.body.style.top = `-${savedScrollY}px`;
        document.body.style.left = '0';
        document.body.style.right = '0';
        document.body.style.width = '100%';
        const topbarSlot = document.getElementById('dw-topbar-slot');
        if (topbarSlot && savedScrollY > 0) {
          topbarSlot.style.transform = `translateY(${savedScrollY}px)`;
        }
      }

      document.addEventListener('touchstart', onLockedTouchStart, { passive: true, capture: true });
      document.addEventListener('touchmove', onLockedTouchMove, { passive: false, capture: true });
    }

    function releaseLock() {
      if (!locked) return;
      const wasFixed = usedFixedBodyLock;
      locked = false;
      usedFixedBodyLock = false;

      document.removeEventListener('touchstart', onLockedTouchStart, true);
      document.removeEventListener('touchmove', onLockedTouchMove, true);

      document.documentElement.classList.remove('dw-scroll-locked');
      document.body.classList.remove('dw-scroll-locked');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      document.body.style.width = '';
      document.body.style.paddingRight = '';
      const topbarSlot = document.getElementById('dw-topbar-slot');
      if (topbarSlot) {
        topbarSlot.style.transform = '';
      }

      if (wasFixed) {
        global.scrollTo(0, savedScrollY);
      }
    }

    function syncOverlayScrollLock() {
      if (!document.body) return;
      if (hasActiveOverlay()) {
        applyLock();
      } else {
        releaseLock();
      }
    }

    function startObserver() {
      if (observerStarted || !document.body || typeof MutationObserver !== 'function') return;
      observerStarted = true;
      const observer = new MutationObserver(function () {
        syncOverlayScrollLock();
      });
      observer.observe(document.body, { childList: true, subtree: true });
      global.addEventListener('resize', syncOverlayScrollLock, { passive: true });
      syncOverlayScrollLock();
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startObserver);
    } else {
      startObserver();
    }

    DW.syncOverlayScrollLock = syncOverlayScrollLock;
  })();
})(window);
