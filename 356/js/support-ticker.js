/* ==========================================================================
   DAILY WORD — TOP-EDGE SCROLLING SUPPORT TICKER INTERACTION
   Copies the OPay account number cleanly when tapped or clicked.
   ========================================================================== */
(function () {
  'use strict';

  var ACCOUNT_NUMBER = '8100685644';

  function copyFallback(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch (_) {
      return false;
    }
  }

  function initTicker() {
    var ticker = document.getElementById('dwSupportTicker');
    var toast = document.getElementById('dwSupportToast');
    if (!ticker) return;

    var hideTimer = null;

    function showCopiedToast() {
      if (!toast) return;
      toast.hidden = false;
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(function () {
        toast.hidden = true;
      }, 2200);
    }

    function handleCopy() {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard
          .writeText(ACCOUNT_NUMBER)
          .then(showCopiedToast)
          .catch(function () {
            if (copyFallback(ACCOUNT_NUMBER)) showCopiedToast();
          });
      } else if (copyFallback(ACCOUNT_NUMBER)) {
        showCopiedToast();
      }
    }

    ticker.addEventListener('click', handleCopy);
    ticker.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleCopy();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTicker, { once: true });
  } else {
    initTicker();
  }
})();
