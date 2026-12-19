/* ==========================================================================
   DAILY WORD — NOTIFICATION CONTROLLER (WEB PUSH + ANDROID CAPACITOR FCM)
   Connects browser PushManager + Service Worker (/sw.js) AND native Android
   Capacitor PushNotifications (Firebase FCM) with Supabase table
   `daily_word_push_subscriptions`, plus DailyWordAndroid settings bridge.
   ========================================================================== */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
  var AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';
  var VAPID_SETTING_KEY = 'web_push_vapid_public_key';
  var SUB_ENDPOINT_CACHE = 'dw-push-endpoint-v1';
  var FCM_TOKEN_CACHE = 'dw-fcm-token-v1';
  var ANDROID_CHANNEL_ID = 'daily_word_updates';

  var syncListeners = [];
  var nativeListenersBound = false;
  var pendingTokenResolvers = [];
  var lastRegistrationError = '';

  function getCapacitorPushPlugin() {
    try {
      if (
        typeof window !== 'undefined' &&
        window.Capacitor &&
        window.Capacitor.Plugins &&
        window.Capacitor.Plugins.PushNotifications
      ) {
        return window.Capacitor.Plugins.PushNotifications;
      }
    } catch (_) {}
    return null;
  }

  function hasCapacitorPush() {
    var plugin = getCapacitorPushPlugin();
    if (!plugin || typeof plugin.register !== 'function') return false;
    try {
      if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function') {
        return Boolean(window.Capacitor.isNativePlatform());
      }
      if (window.Capacitor && typeof window.Capacitor.getPlatform === 'function') {
        return window.Capacitor.getPlatform() !== 'web';
      }
    } catch (_) {}
    return true;
  }

  function hasAndroidBridge() {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.DailyWordAndroid) &&
      typeof window.DailyWordAndroid.areNotificationsEnabled === 'function'
    );
  }

  function isAndroidAppRuntime() {
    if (hasCapacitorPush() || hasAndroidBridge()) return true;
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

  async function upsertSubscriptionRow(rowPayload) {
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
          endpoint: rowPayload.endpoint,
          p256dh: rowPayload.p256dh,
          auth: rowPayload.auth,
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
  }

  async function saveSubscriptionToSupabase(subscription) {
    var p256dh = arrayBufferToBase64Url(subscription.getKey && subscription.getKey('p256dh'));
    var auth = arrayBufferToBase64Url(subscription.getKey && subscription.getKey('auth'));
    if (!p256dh || !auth) {
      throw new Error('Browser did not return push encryption keys.');
    }

    await upsertSubscriptionRow({
      endpoint: subscription.endpoint,
      p256dh: p256dh,
      auth: auth
    });

    try {
      localStorage.setItem(SUB_ENDPOINT_CACHE, subscription.endpoint);
    } catch (_) {}
  }

  async function saveFcmTokenToSupabase(token) {
    var cleanToken = String(token || '').trim();
    if (!cleanToken) return;
    var user = readSessionUser();
    var res = await fetch(
      SUPABASE_URL + '/rest/v1/daily_word_fcm_tokens?on_conflict=fcm_token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_KEY,
          Authorization: 'Bearer ' + ((user && user.token) || SUPABASE_KEY),
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({
          fcm_token: cleanToken,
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
      throw new Error(errText || 'Could not save Android notification token.');
    }
    try {
      localStorage.setItem(FCM_TOKEN_CACHE, cleanToken);
      localStorage.setItem(SUB_ENDPOINT_CACHE, 'fcm:' + cleanToken);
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
      if (endpointUrl.indexOf('fcm:') === 0) {
        localStorage.removeItem(FCM_TOKEN_CACHE);
      }
    } catch (_) {}
  }

  function resolveSafeAppUrl(rawUrl) {
    var fallback = '/index.html';
    if (!rawUrl || typeof rawUrl !== 'string') return fallback;
    try {
      var parsed = new URL(rawUrl, window.location.origin);
      if (parsed.origin !== window.location.origin) return fallback;
      return parsed.pathname + parsed.search + parsed.hash;
    } catch (_) {
      return fallback;
    }
  }

  function resolvePendingFcmWaiters(result) {
    while (pendingTokenResolvers.length) {
      var resolve = pendingTokenResolvers.shift();
      try { resolve(result); } catch (_) {}
    }
  }

  async function ensureNativeChannelAndListeners() {
    if (!hasCapacitorPush()) return;
    var PushNotifications = getCapacitorPushPlugin();
    if (!PushNotifications) return;

    if (typeof PushNotifications.createChannel === 'function') {
      try {
        await PushNotifications.createChannel({
          id: ANDROID_CHANNEL_ID,
          name: 'Daily Word Updates',
          description: 'Bible Verse of the Day, daily study reminders, and updates',
          importance: 4,
          visibility: 1,
          sound: 'default',
          vibration: true
        });
      } catch (_) {}
    }

    if (nativeListenersBound) return;
    nativeListenersBound = true;

    try {
      PushNotifications.addListener('registration', async function (tokenObj) {
        lastRegistrationError = '';
        var tokenValue = tokenObj && tokenObj.value ? String(tokenObj.value).trim() : '';
        if (!tokenValue) {
          resolvePendingFcmWaiters({ ok: false, error: 'Empty device token returned.' });
          return;
        }
        try {
          await saveFcmTokenToSupabase(tokenValue);
          resolvePendingFcmWaiters({ ok: true, token: tokenValue });
        } catch (err) {
          resolvePendingFcmWaiters({
            ok: false,
            error: (err && err.message) || 'Could not save device push token.'
          });
        } finally {
          notifyAllSync();
        }
      });

      PushNotifications.addListener('registrationError', function (err) {
        var msg = (err && (err.error || err.message)) || 'Push registration failed.';
        lastRegistrationError = String(msg);
        resolvePendingFcmWaiters({ ok: false, error: lastRegistrationError });
      });

      PushNotifications.addListener('pushNotificationReceived', function (notification) {
        var received = notification || {};
        var data = received.data || {};
        var title = String(received.title || data.title || '365 Daily Word').trim();
        var body = String(received.body || data.body || '').trim();
        var tag = String(received.id || data.tag || (title + '|' + body)).trim();
        var now = Date.now();
        var last = window.__dwLastForegroundPush || null;
        if (last && last.key === tag && now - last.at < 3000) {
          return;
        }
        window.__dwLastForegroundPush = { key: tag, at: now };

        // Do NOT call showPushToast here: incoming pushes should appear only as
        // system heads-up / notification bar alerts and stay until tapped or swiped.
        try {
          var bridge = window.DailyWordAndroid;
          if (
            bridge &&
            !(typeof bridge.usesNativePushService === 'function' && bridge.usesNativePushService()) &&
            typeof bridge.showForegroundPushNotification === 'function'
          ) {
            bridge.showForegroundPushNotification(title, body);
          }
        } catch (_) {}
      });

      PushNotifications.addListener('pushNotificationActionPerformed', function (action) {
        var notif = action && action.notification;
        var data = (notif && notif.data) || {};
        var target = data.url || (notif && notif.link) || '';
        if (target) {
          var safeTarget = resolveSafeAppUrl(String(target));
          if (safeTarget && window.location.pathname + window.location.search !== safeTarget) {
            window.location.href = safeTarget;
          }
        }
      });
    } catch (_) {
      nativeListenersBound = false;
    }
  }

  function registerCapacitorPushAndWait(timeoutMs) {
    var PushNotifications = getCapacitorPushPlugin();
    if (!PushNotifications) {
      return Promise.resolve({ ok: false, error: 'Native push plugin unavailable.' });
    }
    return new Promise(function (resolve) {
      var settled = false;
      var timer = window.setTimeout(function () {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: lastRegistrationError || 'Timed out waiting for Firebase push token.' });
      }, timeoutMs || 6000);

      pendingTokenResolvers.push(function (res) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(res);
      });

      Promise.resolve(PushNotifications.register()).catch(function (err) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve({ ok: false, error: (err && err.message) || 'Push register failed.' });
      });
    });
  }

  async function syncNativeAndroidTokenIfGranted() {
    if (!hasCapacitorPush()) return;
    await ensureNativeChannelAndListeners();

    var enabled = false;
    if (hasAndroidBridge()) {
      try {
        enabled = Boolean(window.DailyWordAndroid.areNotificationsEnabled());
      } catch (_) {}
    }

    var PushNotifications = getCapacitorPushPlugin();
    if (!enabled && PushNotifications && typeof PushNotifications.checkPermissions === 'function') {
      try {
        var perm = await PushNotifications.checkPermissions();
        enabled = Boolean(perm && perm.receive === 'granted');
      } catch (_) {}
    }

    if (!enabled) return;

    try {
      var cached = localStorage.getItem(FCM_TOKEN_CACHE);
      if (cached) {
        saveFcmTokenToSupabase(cached).catch(function () {});
      }
    } catch (_) {}

    if (PushNotifications) {
      try {
        await PushNotifications.register();
      } catch (_) {}
    }
  }

  async function getStatus() {
    if (isAndroidAppRuntime()) {
      var bridgeAvailable = hasAndroidBridge();
      var capPushAvailable = hasCapacitorPush();
      var enabled = false;

      if (bridgeAvailable) {
        try {
          enabled = Boolean(window.DailyWordAndroid.areNotificationsEnabled());
        } catch (_) {
          enabled = false;
        }
      } else if (capPushAvailable) {
        try {
          var perm = await getCapacitorPushPlugin().checkPermissions();
          enabled = Boolean(perm && perm.receive === 'granted');
        } catch (_) {
          enabled = false;
        }
      }

      return {
        supported: true,
        nativeAndroid: true,
        hasBridge: bridgeAvailable,
        hasCapacitorPush: capPushAvailable,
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
        hasCapacitorPush: false,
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
      hasCapacitorPush: false,
      iosNeedsInstall: iosNeedsInstall,
      permission: Notification.permission,
      subscribed: Boolean(existing && Notification.permission === 'granted'),
      vapidConfigured: Boolean(vapidKey)
    };
  }

  async function subscribe() {
    if (isAndroidAppRuntime()) {
      if (hasCapacitorPush()) {
        await ensureNativeChannelAndListeners();
        var PushNotifications = getCapacitorPushPlugin();
        var perm = await PushNotifications.checkPermissions();
        if (!perm || perm.receive !== 'granted') {
          perm = await PushNotifications.requestPermissions();
        }
        if (!perm || perm.receive !== 'granted') {
          if (hasAndroidBridge() && typeof window.DailyWordAndroid.openNotificationSettings === 'function') {
            window.DailyWordAndroid.openNotificationSettings();
            return true;
          }
          throw new Error('Allow notifications in Settings → Apps → Daily Word → Notifications.');
        }

        var regResult = await registerCapacitorPushAndWait(6000);
        if (!regResult.ok) {
          var errMsg = regResult.error || '';
          if (/firebase|default firebaseapp|google-services|sender|fcm/i.test(errMsg)) {
            throw new Error('Rebuild the APK with google-services.json in android/app/ to enable background Firebase push.');
          }
          throw new Error(errMsg || 'Could not register this phone for push notifications.');
        }
        return true;
      }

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
          showPushToast('Daily notifications enabled! Watch your notification bar for updates.');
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
        '<div class="dw-push-toggle-row">' +
          '<div class="dw-push-toggle-copy">' +
            '<b>Enable daily notifications</b>' +
            '<small data-dw-push-hint>Checking status…</small>' +
          '</div>' +
          '<label class="dw-push-switch" aria-label="Toggle daily notifications on or off">' +
            '<input type="checkbox" data-dw-push-toggle disabled>' +
            '<span class="dw-push-switch-track"></span>' +
          '</label>' +
        '</div>' +
        '<p class="profile-message" data-dw-push-msg role="status" aria-live="polite"></p>';

      var toggle = card.querySelector('[data-dw-push-toggle]');
      var hintEl = card.querySelector('[data-dw-push-hint]');
      var msgEl = card.querySelector('[data-dw-push-msg]');
      var busy = false;

      async function syncCard() {
        var st = await getStatus();
        if (!toggle) return;

        if (st.nativeAndroid) {
          toggle.disabled = false;
          toggle.checked = Boolean(st.subscribed);
          if (hintEl) {
            hintEl.textContent = st.subscribed
              ? 'On — receiving alerts on this device.'
              : 'Off — toggle on to enable alerts on this device.';
          }
          return;
        }

        if (st.iosNeedsInstall) {
          toggle.disabled = false;
          toggle.checked = false;
          if (hintEl) hintEl.textContent = 'Add to Home Screen on iPhone/iPad first to turn on alerts.';
          return;
        }

        if (!st.supported) {
          toggle.disabled = true;
          toggle.checked = false;
          if (hintEl) hintEl.textContent = 'Open Daily Word in Chrome or install the app to enable alerts.';
          return;
        }

        toggle.disabled = false;
        toggle.checked = Boolean(st.subscribed);
        if (hintEl) {
          if (st.subscribed) {
            hintEl.textContent = 'On — receiving Daily Word updates on this device.';
          } else if (st.permission === 'denied') {
            hintEl.textContent = 'Blocked in browser settings. Allow notifications for this site to turn on.';
          } else {
            hintEl.textContent = 'Off — toggle on to receive Daily Word updates.';
          }
        }
      }

      syncListeners.push(syncCard);

      if (toggle) {
        toggle.addEventListener('change', async function () {
          if (busy) return;
          var wantOn = Boolean(toggle.checked);
          var st = await getStatus();

          if (st.nativeAndroid) {
            busy = true;
            toggle.disabled = true;
            if (msgEl) {
              msgEl.className = 'profile-message';
              msgEl.textContent = '';
            }
            try {
              if (wantOn && !st.subscribed) {
                await subscribe();
                if (msgEl) {
                  msgEl.className = 'profile-message success';
                  msgEl.textContent = 'Daily notifications turned on.';
                }
              } else {
                openAndroidNotificationDialog(st, syncCard);
              }
            } catch (err) {
              if (msgEl) {
                msgEl.className = 'profile-message error';
                msgEl.textContent = err && err.message ? err.message : 'Unable to update notifications.';
              }
            } finally {
              busy = false;
              await syncCard();
              notifyAllSync();
            }
            return;
          }

          busy = true;
          toggle.disabled = true;
          if (msgEl) {
            msgEl.className = 'profile-message';
            msgEl.textContent = 'Saving...';
          }
          try {
            if (!wantOn) {
              await unsubscribe();
              if (msgEl) {
                msgEl.className = 'profile-message success';
                msgEl.textContent = 'Daily notifications turned off on this device.';
              }
            } else {
              await subscribe();
              if (msgEl) {
                msgEl.className = 'profile-message success';
                msgEl.textContent = 'Daily notifications turned on for this device.';
              }
            }
          } catch (err) {
            if (msgEl) {
              msgEl.className = 'profile-message error';
              msgEl.textContent = err && err.message ? err.message : 'Unable to update notifications.';
            }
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
    syncNativeAndroidTokenIfGranted();

    window.addEventListener('dw:android-notification-sync', function () {
      syncNativeAndroidTokenIfGranted();
      notifyAllSync();
    });

    window.addEventListener('focus', function () {
      if (isAndroidAppRuntime()) {
        syncNativeAndroidTokenIfGranted();
        notifyAllSync();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
