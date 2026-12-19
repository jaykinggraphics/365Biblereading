/* =========================================================
   DAILY WORD — LIGHTWEIGHT WEBSITE VISITOR TRACKER
   File: js/features/visitor-tracker.js
   Tracks unique daily visitors and page views (Africa/Lagos)
   via Supabase RPC record_site_visit.
   • Always skips /admin/* pages.
   • Before 2027-01-01: ONLY tracks the test account
     (joshuaiyanu249@gmail.com).
   • From 2027-01-01 onward: tracks all website & app visitors.
   ========================================================= */
(function () {
  var SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
  var LAUNCH_DATE_ISO = '2027-01-01';
  var TEST_ACCOUNT_EMAIL = 'joshuaiyanu249@gmail.com';
  var VISITOR_KEY = 'dw-visitor-id';
  var SESSION_PREFIX = 'dw-visited:';

  function shouldSkip() {
    try {
      var pathname = String(window.location.pathname || '/');
      if (pathname === '/admin' || pathname.indexOf('/admin/') === 0) return true;
      var proto = String(window.location.protocol || '');
      if (proto === 'file:') return true;
      if (navigator.webdriver) return true;
      var ua = String(navigator.userAgent || '');
      if (/bot|crawler|spider|slurp|lighthouse|headless|pingdom|uptime/i.test(ua)) return true;
      return false;
    } catch (_) {
      return true;
    }
  }

  function getLagosDateISO() {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Lagos',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date());
    } catch (_) {
      var d = new Date();
      var utcPlusOne = new Date(d.getTime() + 3600000);
      return utcPlusOne.toISOString().slice(0, 10);
    }
  }

  function generateVisitorId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return 'dw-' + window.crypto.randomUUID();
      }
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        var bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        var hex = '';
        for (var i = 0; i < bytes.length; i++) {
          hex += ('0' + bytes[i].toString(16)).slice(-2);
        }
        return 'dw-' + hex;
      }
    } catch (_) {}
    return 'dw-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function getVisitorId() {
    try {
      var existing = localStorage.getItem(VISITOR_KEY);
      if (existing && existing.length >= 6 && existing.length <= 128) return existing;
      var created = generateVisitorId();
      localStorage.setItem(VISITOR_KEY, created);
      return created;
    } catch (_) {
      return generateVisitorId();
    }
  }

  function detectDeviceType() {
    try {
      if (
        (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ||
        (window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'android') ||
        /DailyWordAndroid|; wv\)/i.test(String(navigator.userAgent || ''))
      ) {
        return 'android_app';
      }
      var ua = String(navigator.userAgent || '');
      if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return 'tablet';
      if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua)) return 'mobile';
      return 'desktop';
    } catch (_) {
      return 'desktop';
    }
  }

  function normalizePagePath() {
    try {
      var p = String(window.location.pathname || '/').trim();
      if (!p || p === '/index.html') return '/';
      p = p.replace(/\/+$/, '') || '/';
      return p.slice(0, 180);
    } catch (_) {
      return '/';
    }
  }

  function getAuthSession() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key || key.indexOf('auth-token') === -1 || key.indexOf('admin') !== -1) continue;
        var raw = localStorage.getItem(key);
        if (!raw) continue;
        var parsed = JSON.parse(raw);
        var session = parsed && parsed.access_token ? parsed : (parsed && parsed.currentSession ? parsed.currentSession : null);
        if (session && typeof session.access_token === 'string' && session.access_token.length > 20) {
          var email = session.user && session.user.email ? String(session.user.email).trim().toLowerCase() : '';
          return { token: session.access_token, email: email };
        }
      }
    } catch (_) {}
    return { token: '', email: '' };
  }

  function sendVisit() {
    if (shouldSkip()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    var dayISO = getLagosDateISO();
    var session = getAuthSession();

    // Before launch date, ONLY track the signed-in test account.
    if (dayISO < LAUNCH_DATE_ISO && session.email !== TEST_ACCOUNT_EMAIL) {
      return;
    }

    var page = normalizePagePath();
    var sessionKey = SESSION_PREFIX + dayISO + ':' + page + ':' + (session.email === TEST_ACCOUNT_EMAIL ? 'test' : 'all');

    try {
      if (sessionStorage.getItem(sessionKey) === '1') return;
      sessionStorage.setItem(sessionKey, '1');
    } catch (_) {}

    var payload = {
      p_visitor_id: getVisitorId(),
      p_page: page,
      p_device_type: detectDeviceType()
    };

    var headers = {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + (session.token || SUPABASE_KEY)
    };

    fetch(SUPABASE_URL + '/rest/v1/rpc/record_site_visit', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload),
      keepalive: true,
      credentials: 'omit'
    }).catch(function () {
      try {
        sessionStorage.removeItem(sessionKey);
      } catch (_) {}
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      window.setTimeout(sendVisit, 250);
    }, { once: true });
  } else {
    window.setTimeout(sendVisit, 250);
  }
})();
