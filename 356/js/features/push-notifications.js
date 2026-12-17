/* ==========================================================================
   DAILY WORD — NOTIFICATION CONTROLLER (WEB PUSH + ANDROID NATIVE APK BRIDGE)
   Connects browser PushManager + Service Worker (/sw.js) with Supabase
   table `daily_word_push_subscriptions` AND bridges to DailyWordAndroid inside
   the Android APK for Android 13+ notification permissions & App Settings.
   ========================================================================== */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
  var AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';
  var VAPID_SETTING_KEY = 'web_push_vapid_public_key';
  var SUB_ENDPOINT_CACHE = 'dw-push-endpoint-v1';

  var syncListeners = [];

  function hasAndroidBridge() {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.DailyWordAndroid) &&
      typeof window.DailyWordAndroid.areNotificationsEnabled === 'function'
    );
  }

  function isAndroidAppRuntime() {
    if (hasAndroidBridge()) return true;
    try {
      if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
        return true;
      }
      if (window.Capacitor && typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() !== 'web') {
        return true;
      }
    } catch (_) {}
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    return /;\s*wv\)/i.test(ua);
  }

  function isWebPushSupported() {
    return (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  }

  function isSupported() {
    return isAndroidAppRuntime() || isWebPushSupported();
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
    if (isAndroidAppRuntime()) {
      var bridgeAvailable = hasAndroidBridge();
      var enabled = false;
      if (bridgeAvailable) {
        try {
          enabled = Boolean(window.DailyWordAndroid.areNotificationsEnabled());
        } catch (_) {
          enabled = false;
        }
      }
      return {
        supported: true,
        nativeAndroid: true,
        hasBridge: bridgeAvailable,
        iosNeedsInstall: false,
        permission: enabled ? 'granted' : 'default',
        subscribed: enabled,
        vapidConfigured: true
      };
    }

    var iosNeedsInstall = isIOSDevice() && !isStandalone();
    if (!isWebPushSupported()) {
      return {
        supported: false,
        nativeAndroid: false,
        hasBridge: false,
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
      nativeAndroid: false,
      hasBridge: false,
      iosNeedsInstall: iosNeedsInstall,
      permission: Notification.permission,
      subscribed: Boolean(existing && Notification.permission === 'granted'),
      vapidConfigured: Boolean(vapidKey)
    };
  }

  async function subscribe() {
    if (isAndroidAppRuntime()) {
      if (hasAndroidBridge()) {
        try {
          if (typeof window.DailyWordAndroid.requestOrOpenNotifications === 'function') {
            window.DailyWordAndroid.requestOrOpenNotifications();
          } else if (typeof window.DailyWordAndroid.openNotificationSettings === 'function') {
            window.DailyWordAndroid.openNotificationSettings();
          }
          return true;
        } catch (_) {
          throw new Error('Open your device Settings → Apps → Daily Word → Notifications to manage alerts.');
        }
      }
      throw new Error('Install the latest Daily Word APK update or open Settings → Apps → Daily Word → Notifications.');
    }

    if (isIOSDevice() && !isStandalone()) {
      throw new Error('On iPhone/iPad, tap Share → Add to Home Screen first, then open the installed app to enable notifications.');
    }
    if (!isWebPushSupported()) {
      throw new Error('Background notifications are unavailable in this browser. Try opening Daily Word in Chrome or installing the app.');
    }

    var vapidPublicKey = await fetchVapidPublicKey();
    if (!vapidPublicKey) {
      throw new Error('Notifications are not configured yet. Admin must add the VAPID Public Key in Push Notifications settings.');
    }

    var permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      throw new Error('Notification permission was not granted. Please allow notifications in browser settings.');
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
    if (isAndroidAppRuntime()) {
      if (hasAndroidBridge() && typeof window.DailyWordAndroid.openNotificationSettings === 'function') {
        window.DailyWordAndroid.openNotificationSettings();
      } else {
        showPushToast('Open device Settings → Apps → Daily Word → Notifications to turn off alerts.');
      }
      return;
    }

    if (!isWebPushSupported()) return;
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

  function closeNotificationModal() {
    var existing = document.getElementById('dwPushPromptModal');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }

  function openAndroidNotificationDialog(status, onDone) {
    if (!document.body) return;
    closeNotificationModal();

    var isEnabled = Boolean(status && status.subscribed);
    var modal = document.createElement('div');
    modal.id = 'dwPushPromptModal';
    modal.className = 'dw-push-modal';

    var title = isEnabled ? 'Notifications are enabled' : 'Allow Daily Word notifications?';
    var copy = isEnabled
      ? 'You can manage your daily verse and study reminder alerts anytime in your phone’s App Notification Settings.'
      : 'Get notified in your notification bar when the Bible Verse of the Day, daily study, and updates are ready.';
    var primaryLabel = isEnabled ? 'Open App Settings' : 'Accept';
    var secondaryLabel = isEnabled ? 'Close' : 'Reject';

    modal.innerHTML =
      '<div class="dw-push-modal-backdrop" data-dw-push-close></div>' +
      '<section class="dw-push-modal-card" role="dialog" aria-modal="true" aria-labelledby="dwPushModalTitle">' +
        '<div class="dw-push-modal-icon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24">' +
            '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>' +
            '<path d="M13.73 21a2 2 0 0 1-3.46 0"></path>' +
          '</svg>' +
        '</div>' +
        '<h2 id="dwPushModalTitle"></h2>' +
        '<p id="dwPushModalCopy"></p>' +
        '<div class="dw-push-modal-actions">' +
          '<button type="button" class="dw-push-modal-btn-secondary" data-dw-push-reject></button>' +
          '<button type="button" class="dw-push-modal-btn-primary" data-dw-push-accept></button>' +
        '</div>' +
      '</section>';

    modal.querySelector('#dwPushModalTitle').textContent = title;
    modal.querySelector('#dwPushModalCopy').textContent = copy;
    modal.querySelector('[data-dw-push-reject]').textContent = secondaryLabel;
    modal.querySelector('[data-dw-push-accept]').textContent = primaryLabel;

    function finish() {
      closeNotificationModal();
      if (typeof onDone === 'function') onDone();
    }

    modal.querySelector('[data-dw-push-close]').addEventListener('click', finish);
    modal.querySelector('[data-dw-push-reject]').addEventListener('click', function () {
      finish();
      if (!isEnabled) {
        showPushToast('You can enable notifications anytime from the bell icon or your Profile.');
      }
    });
    modal.querySelector('[data-dw-push-accept]').addEventListener('click', async function () {
      closeNotificationModal();
      try {
        if (isEnabled) {
          await unsubscribe();
        } else {
          await subscribe();
        }
      } catch (err) {
        showPushToast((err && err.message) || 'Open Settings → Apps → Daily Word → Notifications.');
      } finally {
        notifyAllSync();
        if (typeof onDone === 'function') onDone();
      }
    });

    document.body.appendChild(modal);
  }

  function notifyAllSync() {
    syncListeners.forEach(function (fn) {
      try { fn(); } catch (_) {}
    });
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
        if (st.nativeAndroid) {
          if (st.subscribed) {
            btn.className = 'secondary-btn';
            btn.textContent = 'Manage App Notification Settings';
            if (msgEl) msgEl.textContent = 'Notifications are enabled for the Daily Word app.';
          } else {
            btn.className = 'primary-btn';
            btn.textContent = 'Allow Notifications';
            if (msgEl) {
              msgEl.textContent = st.hasBridge
                ? 'Tap Allow Notifications to enable alerts or open App Notification Settings.'
                : 'Enable alerts in your device Settings → Apps → Daily Word → Notifications.';
            }
          }
          return;
        }

        if (st.iosNeedsInstall) {
          btn.textContent = 'Add to Home Screen to Enable';
          if (msgEl) msgEl.textContent = 'On iPhone/iPad, install to your Home Screen first so lock-screen alerts work.';
        } else if (!st.supported) {
          btn.disabled = true;
          btn.textContent = 'Unavailable Here';
          if (msgEl) msgEl.textContent = 'Open Daily Word in Chrome or install the app to receive notifications.';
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

      syncListeners.push(syncCard);

      if (btn) {
        btn.addEventListener('click', async function () {
          if (busy) return;
          var st = await getStatus();
          if (st.nativeAndroid) {
            openAndroidNotificationDialog(st, syncCard);
            return;
          }

          busy = true;
          btn.disabled = true;
          if (msgEl) msgEl.textContent = '';
          try {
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
            notifyAllSync();
          }
        });
      }

      syncCard();
    });
  }

  function ensureHeaderBellButtons() {
    var containers = [
      document.getElementById('publicAuthActions'),
      document.getElementById('bibleHeaderActions'),
      document.querySelector('.guide-topbar-actions'),
      document.querySelector('.topbar .top-actions')
    ];
    containers.forEach(function (wrap) {
      if (!wrap || wrap.querySelector('[data-dw-push-bell]')) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dw-push-bell';
      btn.setAttribute('data-dw-push-bell', '1');
      btn.setAttribute('aria-label', 'Daily notifications');
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true">' +
          '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>' +
          '<path d="M13.73 21a2 2 0 0 1-3.46 0"></path>' +
        '</svg>';
      var themeBtn = wrap.querySelector('#themeToggle, #guideThemeToggle, .theme-toggle, .guide-theme-toggle');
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
          st.subscribed ? 'Daily notifications enabled (tap to manage)' : 'Enable daily notifications'
        );
        bell.title = st.subscribed
          ? 'Daily notifications enabled — tap to manage'
          : 'Enable notifications for Verse of the Day & updates';
      }

      syncListeners.push(refreshBell);

      bell.addEventListener('click', async function () {
        var st = await getStatus();
        if (st.nativeAndroid) {
          openAndroidNotificationDialog(st, refreshBell);
          return;
        }

        bell.disabled = true;
        try {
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
          notifyAllSync();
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
    }, 3800);
  }

  window.DWPush = {
    isSupported: isSupported,
    getStatus: getStatus,
    subscribe: subscribe,
    unsubscribe: unsubscribe,
    refresh: wireBellButtons
  };

  function init() {
    renderProfileCards();
    wireBellButtons();

    window.addEventListener('dw:android-notification-sync', function () {
      notifyAllSync();
    });

    window.addEventListener('focus', function () {
      if (isAndroidAppRuntime()) notifyAllSync();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
