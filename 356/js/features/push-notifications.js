/* ==========================================================================
   DAILY WORD — WEB PUSH NOTIFICATION SUBSCRIPTION CONTROLLER
   Connects browser PushManager + Service Worker (/sw.js) with Supabase
   table `daily_word_push_subscriptions` and `daily_word_site_settings`.
   ========================================================================== */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
  var AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';
  var VAPID_SETTING_KEY = 'web_push_vapid_public_key';
  var SUB_ENDPOINT_CACHE = 'dw-push-endpoint-v1';

  function isNativeAndroid() {
    try {
      return Boolean(window.Capacitor && window.Capacitor.isNativePlatform &&
        window.Capacitor.isNativePlatform() && window.Capacitor.getPlatform() === 'android');
    } catch (_) { return false; }
  }

  function ensureNativePushLoaded() {
    return new Promise(function (resolve, reject) {
      if (window.DWNativePush) return resolve(window.DWNativePush);
      var existing = document.querySelector('script[data-dw-native-push]');
      if (existing) {
        existing.addEventListener('load', function () {
          window.DWNativePush ? resolve(window.DWNativePush) : reject(new Error('Native Firebase push module did not initialize.'));
        }, { once: true });
        existing.addEventListener('error', function () { reject(new Error('Could not load native Firebase push support.')); }, { once: true });
        return;
      }
      var script = document.createElement('script');
      script.src = '/js/native-fcm.js';
      script.async = true;
      script.setAttribute('data-dw-native-push', '1');
      script.onload = function () {
        window.DWNativePush ? resolve(window.DWNativePush) : reject(new Error('Native Firebase push module did not initialize.'));
      };
      script.onerror = function () { reject(new Error('Could not load native Firebase push support. Rebuild and reinstall the Android app.')); };
      document.head.appendChild(script);
    });
  }

  function isSupported() {
    if (isNativeAndroid()) return true;
    return (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  }

  function isIOSDevice() {
    var ua = window.navigator.userAgent || '';
    var isTouchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return (/iphone|ipad|ipod/i.test(ua) || isTouchMac) && !window.MSStream;
  }

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (_) {}
    return window.navigator.standalone === true;
  }

  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var rawData = window.atob(base64);
    var outputArray = new Uint8Array(rawData.length);
    for (var i = 0; i < rawData.length; i += 1) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function arrayBufferToBase64Url(buffer) {
    if (!buffer) return '';
    var bytes = new Uint8Array(buffer);
    var binary = '';
    for (var i = 0; i < bytes.byteLength; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window
      .btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function readSessionUser() {
    try {
      var raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var session = (parsed && (parsed.currentSession || parsed.session || parsed)) || null;
      if (!session || !session.access_token || !session.user) return null;
      return {
        token: session.access_token,
        id: session.user.id || null,
        email: session.user.email || null
      };
    } catch (_) {
      return null;
    }
  }

  async function ensureServiceWorkerRegistration() {
    if (!('serviceWorker' in navigator)) {
      throw new Error('Service workers are not supported in this browser.');
    }
    var reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) {
      reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    }
    if (!reg.active) {
      await navigator.serviceWorker.ready;
      reg = (await navigator.serviceWorker.getRegistration('/')) || reg;
    }
    return reg;
  }

  async function fetchVapidPublicKey() {
    var endpoint =
      SUPABASE_URL +
      '/rest/v1/daily_word_site_settings?select=setting_key,setting_value&setting_key=eq.' +
      VAPID_SETTING_KEY;
    var res = await fetch(endpoint, {
      cache: 'no-store',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + SUPABASE_KEY
      }
    });
    if (!res.ok) return '';
    var rows = await res.json();
    var row = Array.isArray(rows) ? rows[0] : null;
    return String((row && row.setting_value) || '').trim();
  }

  async function saveFcmTokenToSupabase(token) {
    if (!token) throw new Error('Firebase did not return a device token.');
    var user = readSessionUser();
    var res = await fetch(SUPABASE_URL + '/rest/v1/daily_word_fcm_tokens?on_conflict=fcm_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + ((user && user.token) || SUPABASE_KEY),
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify({
        fcm_token: token,
        user_id: user ? user.id : null,
        user_email: user ? user.email : null,
        user_agent: (navigator.userAgent || '').slice(0, 240),
        enabled: true,
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) {
      var errText = await res.text().catch(function () { return ''; });
      throw new Error(errText || 'Could not save this Firebase device token to Supabase. Run the FCM setup SQL first.');
    }
    try { localStorage.setItem('dw-android-fcm-token-v1', token); } catch (_) {}
  }

  async function disableFcmTokenInSupabase(token) {
    if (!token) return;
    var user = readSessionUser();
    await fetch(SUPABASE_URL + '/rest/v1/daily_word_fcm_tokens?fcm_token=eq.' + encodeURIComponent(token), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + ((user && user.token) || SUPABASE_KEY)
      },
      body: JSON.stringify({ enabled: false, updated_at: new Date().toISOString() })
    });
    try { localStorage.removeItem('dw-android-fcm-token-v1'); } catch (_) {}
  }

  async function saveSubscriptionToSupabase(subscription) {
    var p256dh = arrayBufferToBase64Url(subscription.getKey && subscription.getKey('p256dh'));
    var auth = arrayBufferToBase64Url(subscription.getKey && subscription.getKey('auth'));
    if (!p256dh || !auth) {
      throw new Error('Browser did not return push encryption keys.');
    }
    var user = readSessionUser();
    var headers = {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + ((user && user.token) || SUPABASE_KEY),
      Prefer: 'resolution=merge-duplicates,return=minimal'
    };

    var res = await fetch(
      SUPABASE_URL + '/rest/v1/daily_word_push_subscriptions?on_conflict=endpoint',
      {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          p256dh: p256dh,
          auth: auth,
          user_id: user ? user.id : null,
          user_email: user ? user.email : null,
          user_agent: (navigator.userAgent || '').slice(0, 240),
          enabled: true,
          updated_at: new Date().toISOString()
        })
      }
    );

    if (!res.ok) {
      var errText = await res.text().catch(function () { return ''; });
      throw new Error(errText || 'Could not save notification subscription to Supabase.');
    }

    try {
      localStorage.setItem(SUB_ENDPOINT_CACHE, subscription.endpoint);
    } catch (_) {}
  }

  async function removeSubscriptionFromSupabase(endpointUrl) {
    if (!endpointUrl) return;
    var user = readSessionUser();
    try {
      await fetch(
        SUPABASE_URL +
          '/rest/v1/daily_word_push_subscriptions?endpoint=eq.' +
          encodeURIComponent(endpointUrl),
        {
          method: 'DELETE',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: 'Bearer ' + ((user && user.token) || SUPABASE_KEY)
          }
        }
      );
    } catch (_) {}
    try {
      localStorage.removeItem(SUB_ENDPOINT_CACHE);
    } catch (_) {}
  }

  async function getStatus() {
    var iosNeedsInstall = isIOSDevice() && !isStandalone();
    if (isNativeAndroid()) {
      try {
        var nativePush = await ensureNativePushLoaded();
        var nativePermission = await nativePush.checkPermissions();
        var nativeToken = '';
        try { nativeToken = localStorage.getItem('dw-android-fcm-token-v1') || ''; } catch (_) {}
        return {
          supported: true,
          native: true,
          iosNeedsInstall: false,
          permission: nativePermission && nativePermission.receive ? nativePermission.receive : 'prompt',
          subscribed: Boolean(nativeToken && nativePermission && nativePermission.receive === 'granted'),
          vapidConfigured: true
        };
      } catch (_) {
        return { supported: true, native: true, iosNeedsInstall: false, permission: 'prompt', subscribed: false, vapidConfigured: false };
      }
    }
    if (!isSupported()) {
      return {
        supported: false,
        iosNeedsInstall: iosNeedsInstall,
        permission: 'unsupported',
        subscribed: false,
        vapidConfigured: false
      };
    }

    var vapidKey = '';
    try {
      vapidKey = await fetchVapidPublicKey();
    } catch (_) {}

    var existing = null;
    try {
      var reg = await navigator.serviceWorker.getRegistration('/');
      if (reg && reg.pushManager) {
        existing = await reg.pushManager.getSubscription();
      }
    } catch (_) {}

    return {
      supported: true,
      iosNeedsInstall: iosNeedsInstall,
      permission: Notification.permission,
      subscribed: Boolean(existing && Notification.permission === 'granted'),
      vapidConfigured: Boolean(vapidKey)
    };
  }

  async function subscribe() {
    if (isNativeAndroid()) {
      var nativePush = await ensureNativePushLoaded();
      var fcmToken = await nativePush.register();
      await saveFcmTokenToSupabase(fcmToken);
      return fcmToken;
    }
    if (isIOSDevice() && !isStandalone()) {
      throw new Error('On iPhone/iPad, tap Share → Add to Home Screen first, then open the installed app to enable notifications.');
    }
    if (!isSupported()) {
      throw new Error('Push notifications are not supported on this browser.');
    }

    var permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      throw new Error('Notification permission was not granted. Please allow notifications in browser settings.');
    }

    var vapidPublicKey = await fetchVapidPublicKey();
    if (!vapidPublicKey) {
      throw new Error('Notifications are not configured yet. Admin must add the VAPID Public Key in Push Notifications settings.');
    }

    var reg = await ensureServiceWorkerRegistration();
    var existing = await reg.pushManager.getSubscription();
    var subscription = existing;
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
      });
    }

    await saveSubscriptionToSupabase(subscription);
    return subscription;
  }

  async function unsubscribe() {
    if (isNativeAndroid()) {
      var token = '';
      try { token = localStorage.getItem('dw-android-fcm-token-v1') || ''; } catch (_) {}
      var nativePush = await ensureNativePushLoaded();
      try { await nativePush.unregister(); } catch (_) {}
      await disableFcmTokenInSupabase(token);
      return;
    }
    if (!isSupported()) return;
    var reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg || !reg.pushManager) return;
    var existing = await reg.pushManager.getSubscription();
    if (existing) {
      var endpointUrl = existing.endpoint;
      try {
        await existing.unsubscribe();
      } catch (_) {}
      await removeSubscriptionFromSupabase(endpointUrl);
    }
  }

  function renderProfileCards() {
    var containers = document.querySelectorAll('[data-dw-push-card]');
    if (!containers.length) return;

    containers.forEach(function (card) {
      card.innerHTML =
        '<div class="section-heading"><h2>Daily notifications</h2></div>' +
        '<p class="profile-account-note" data-dw-push-desc>Receive alerts in your notification bar when the Bible Verse of the Day, daily study, or updates are available.</p>' +
        '<div class="profile-form-actions dw-push-actions">' +
          '<button class="primary-btn" type="button" data-dw-push-btn>Checking status…</button>' +
          '<span class="profile-message" data-dw-push-msg role="status" aria-live="polite"></span>' +
        '</div>';

      var btn = card.querySelector('[data-dw-push-btn]');
      var msgEl = card.querySelector('[data-dw-push-msg]');
      var busy = false;

      async function syncCard() {
        var st = await getStatus();
        if (!btn) return;
        btn.disabled = false;
        if (st.iosNeedsInstall) {
          btn.textContent = 'Add to Home Screen to Enable';
          if (msgEl) msgEl.textContent = 'On iPhone/iPad, install to your Home Screen first so lock-screen alerts work.';
        } else if (!st.supported) {
          btn.disabled = true;
          btn.textContent = 'Unsupported Browser';
          if (msgEl) msgEl.textContent = 'This browser does not support background Web Push notifications.';
        } else if (st.subscribed) {
          btn.className = 'secondary-btn';
          btn.textContent = 'Turn Off Notifications';
          if (msgEl) msgEl.textContent = 'Enabled on this device.';
        } else {
          btn.className = 'primary-btn';
          btn.textContent = 'Enable Notifications';
          if (msgEl) {
            msgEl.textContent = st.permission === 'denied'
              ? 'Blocked in browser settings. Allow notifications for this site to enable.'
              : '';
          }
        }
      }

      if (btn) {
        btn.addEventListener('click', async function () {
          if (busy) return;
          busy = true;
          btn.disabled = true;
          if (msgEl) msgEl.textContent = '';
          try {
            var st = await getStatus();
            if (st.subscribed) {
              await unsubscribe();
              if (msgEl) msgEl.textContent = 'Notifications turned off on this device.';
            } else {
              await subscribe();
              if (msgEl) msgEl.textContent = 'Notifications enabled! You will receive Daily Word updates.';
            }
          } catch (err) {
            if (msgEl) msgEl.textContent = err && err.message ? err.message : 'Unable to update notifications.';
          } finally {
            busy = false;
            await syncCard();
          }
        });
      }

      syncCard();
    });
  }

  function ensureHeaderBellButtons() {
    var containers = [
      document.getElementById('publicAuthActions'),
      document.querySelector('.topbar .top-actions')
    ];
    containers.forEach(function (wrap) {
      if (!wrap || wrap.querySelector('[data-dw-push-bell]')) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dw-push-bell';
      btn.setAttribute('data-dw-push-bell', '1');
      btn.setAttribute('aria-label', 'Enable daily notifications');
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true">' +
          '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>' +
          '<path d="M13.73 21a2 2 0 0 1-3.46 0"></path>' +
        '</svg>';
      var themeBtn = wrap.querySelector('#themeToggle, .theme-toggle');
      if (themeBtn && themeBtn.nextSibling) {
        wrap.insertBefore(btn, themeBtn.nextSibling);
      } else {
        wrap.prepend(btn);
      }
    });
  }

  function wireBellButtons() {
    ensureHeaderBellButtons();
    var bells = document.querySelectorAll('[data-dw-push-bell]');
    if (!bells.length) return;

    bells.forEach(function (bell) {
      if (bell.dataset.dwBound === '1') return;
      bell.dataset.dwBound = '1';

      async function refreshBell() {
        var st = await getStatus();
        bell.classList.toggle('is-subscribed', Boolean(st.subscribed));
        bell.setAttribute(
          'aria-label',
          st.subscribed ? 'Daily notifications enabled (click to turn off)' : 'Enable daily notifications'
        );
        bell.title = st.subscribed
          ? 'Daily notifications enabled — tap to manage'
          : 'Enable notifications for Verse of the Day & updates';
      }

      bell.addEventListener('click', async function () {
        bell.disabled = true;
        try {
          var st = await getStatus();
          if (st.subscribed) {
            await unsubscribe();
            showPushToast('Daily notifications turned off on this device.');
          } else {
            await subscribe();
            showPushToast('Daily notifications enabled! Watch your notification bar for updates.');
          }
        } catch (err) {
          showPushToast((err && err.message) || 'Unable to enable notifications.');
        } finally {
          bell.disabled = false;
          await refreshBell();
        }
      });

      refreshBell();
    });
  }

  function showPushToast(message) {
    if (!document.body) return;
    var existing = document.getElementById('dwPushToast');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    var el = document.createElement('div');
    el.id = 'dwPushToast';
    el.className = 'dw-push-toast';
    el.setAttribute('role', 'status');
    el.textContent = message;
    document.body.appendChild(el);
    window.setTimeout(function () {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }, 3600);
  }

  // Automatically invite visitors and signed-in users who have not subscribed.
  // The native browser permission dialog is requested only after an explicit click.
  var INVITE_DISMISS_KEY = 'dw-push-invite-dismissed-until-v1';
  var INVITE_DELAY_MS = 5000;
  var INVITE_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

  function removePushInvite() {
    var old = document.getElementById('dwPushInvite');
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }

  function showPushInvite() {
    if (document.getElementById('dwPushInvite') || !document.body) return;
    var overlay = document.createElement('div');
    overlay.id = 'dwPushInvite';
    overlay.className = 'dw-push-invite-overlay';
    overlay.innerHTML =
      '<section class="dw-push-invite" role="dialog" aria-modal="true" aria-labelledby="dwPushInviteTitle">' +
        '<button type="button" class="dw-push-invite-close" data-dw-invite-close aria-label="Close">&times;</button>' +
        '<div class="dw-push-invite-icon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>' +
        '</div>' +
        '<p class="dw-push-invite-eyebrow">STAY CONNECTED</p>' +
        '<h2 id="dwPushInviteTitle">Never miss a Daily Word</h2>' +
        '<p class="dw-push-invite-copy">Get notified when your daily Bible reading, verse, and important updates are ready.</p>' +
        '<p class="dw-push-invite-message" data-dw-invite-message role="status" aria-live="polite"></p>' +
        '<button type="button" class="dw-push-invite-allow" data-dw-invite-allow>Allow Notifications</button>' +
        '<button type="button" class="dw-push-invite-later" data-dw-invite-later>Not Now</button>' +
      '</section>';
    document.body.appendChild(overlay);

    var allow = overlay.querySelector('[data-dw-invite-allow]');
    var later = overlay.querySelector('[data-dw-invite-later]');
    var close = overlay.querySelector('[data-dw-invite-close]');
    var message = overlay.querySelector('[data-dw-invite-message]');
    function dismiss(snooze) {
      if (snooze) {
        try { localStorage.setItem(INVITE_DISMISS_KEY, String(Date.now() + INVITE_SNOOZE_MS)); } catch (_) {}
      }
      removePushInvite();
    }
    later.addEventListener('click', function () { dismiss(true); });
    close.addEventListener('click', function () { dismiss(true); });
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) dismiss(true);
    });
    allow.addEventListener('click', async function () {
      if (allow.disabled) return;
      allow.disabled = true;
      allow.textContent = 'Enabling…';
      if (message) message.textContent = '';
      try {
        await subscribe();
        dismiss(false);
        showPushToast('Daily Word notifications enabled on this device.');
        wireBellButtons();
      } catch (err) {
        if (message) message.textContent = (err && err.message) || 'Unable to enable notifications.';
        allow.disabled = false;
        allow.textContent = 'Try Again';
      }
    });
  }

  async function maybeShowPushInvite() {
    if (isNativeAndroid()) return;
    if (!isSupported() || Notification.permission !== 'default') return;
    try {
      var dismissedUntil = Number(localStorage.getItem(INVITE_DISMISS_KEY) || 0);
      if (dismissedUntil > Date.now()) return;
    } catch (_) {}
    var status = await getStatus();
    if (!status.supported || status.subscribed || status.permission !== 'default') return;
    window.setTimeout(function () {
      if (document.visibilityState === 'hidden') return;
      if (Notification.permission === 'default') showPushInvite();
    }, INVITE_DELAY_MS);
  }

  window.DWPush = {
    isSupported: isSupported,
    getStatus: getStatus,
    subscribe: subscribe,
    unsubscribe: unsubscribe,
    refresh: wireBellButtons
  };

  function init() {
    if (isNativeAndroid()) {
      window.addEventListener('dw:android-fcm-token', function (event) {
        var token = event && event.detail && event.detail.token;
        if (token) saveFcmTokenToSupabase(token).then(function () {
          wireBellButtons();
        }).catch(function (err) {
          console.error('[Daily Word] Could not save refreshed Firebase token:', err);
        });
      });
      window.addEventListener('dw:android-push-action', function (event) {
        var detail = event && event.detail || {};
        var notification = detail.notification || {};
        var data = notification.data || {};
        var target = String(data.url || '').trim();
        if (target && target !== 'none') {
          try {
            var parsed = new URL(target, window.location.origin);
            if (parsed.origin === window.location.origin) window.location.assign(parsed.href);
          } catch (_) {}
        }
      });
      ensureNativePushLoaded().catch(function (err) {
        console.error('[Daily Word] Native Firebase push could not initialize:', err);
      });
    }
    renderProfileCards();
    wireBellButtons();
    maybeShowPushInvite();

    var publicActions = document.getElementById('publicAuthActions');
    if (publicActions && typeof MutationObserver === 'function') {
      var obs = new MutationObserver(function () {
        wireBellButtons();
      });
      obs.observe(publicActions, { childList: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
