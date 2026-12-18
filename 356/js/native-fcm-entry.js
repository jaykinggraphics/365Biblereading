import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
  let listenersPromise = null;
  let pendingResolve = null;
  let pendingReject = null;

  function ensureListeners() {
    if (!listenersPromise) {
      listenersPromise = (async function () {
    await PushNotifications.addListener('registration', (token) => {
      const value = String(token && token.value || '');
      if (value) {
        try { localStorage.setItem('dw-android-fcm-token-v1', value); } catch (_) {}
        window.dispatchEvent(new CustomEvent('dw:android-fcm-token', { detail: { token: value } }));
        if (pendingResolve) {
          pendingResolve(value);
          pendingResolve = null;
          pendingReject = null;
        }
      }
    });
    await PushNotifications.addListener('registrationError', (error) => {
      window.dispatchEvent(new CustomEvent('dw:android-fcm-error', { detail: { message: String(error && (error.error || error.message) || 'Firebase registration failed') } }));
      if (pendingReject) {
        pendingReject(new Error(String(error && (error.error || error.message) || 'Firebase registration failed')));
        pendingResolve = null;
        pendingReject = null;
      }
    });
    await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      const received = notification || {};
      const data = received.data || {};
      const title = String(received.title || data.title || '365 Daily Word').trim();
      const body = String(received.body || data.body || '').trim();
      const pushKey = String(received.id || data.tag || (title + '|' + body)).trim();
      const now = Date.now();
      const last = window.__dwLastForegroundPush || null;
      const alreadyHandled = Boolean(last && last.key === pushKey && now - last.at < 3000);
      if (!alreadyHandled) {
        window.__dwLastForegroundPush = { key: pushKey, at: now };
        try {
          const bridge = window.DailyWordAndroid;
          if (
            bridge &&
            !(typeof bridge.usesNativePushService === 'function' && bridge.usesNativePushService()) &&
            typeof bridge.showForegroundPushNotification === 'function'
          ) {
            bridge.showForegroundPushNotification(title, body);
          }
        } catch (error) {
          window.dispatchEvent(new CustomEvent('dw:android-fcm-error', {
            detail: { message: String(error && error.message || error) }
          }));
        }
      }
      // Keep the event for non-visual app integrations; never render an in-app popup.
      window.dispatchEvent(new CustomEvent('dw:android-push-received', { detail: received }));
    });
    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      window.dispatchEvent(new CustomEvent('dw:android-push-action', { detail: action || {} }));
    });
      })();
    }
    return listenersPromise;
  }

  window.DWNativePush = {
    checkPermissions: async function () {
      await ensureListeners();
      return PushNotifications.checkPermissions();
    },
    register: async function () {
      await ensureListeners();
      const permission = await PushNotifications.requestPermissions();
      if (!permission || permission.receive !== 'granted') {
        throw new Error('Notification permission was not granted.');
      }
      const tokenPromise = new Promise((resolve, reject) => {
        pendingResolve = resolve;
        pendingReject = reject;
        window.setTimeout(() => {
          if (pendingResolve === resolve) {
            pendingResolve = null;
            pendingReject = null;
            reject(new Error('Timed out while registering this device with Firebase. Please try again.'));
          }
        }, 20000);
      });
      await PushNotifications.register();
      return tokenPromise;
    },
    unregister: async function () {
      await ensureListeners();
      await PushNotifications.unregister();
    }
  };

  ensureListeners().then(async () => {
    try {
      const permission = await PushNotifications.checkPermissions();
      if (permission && permission.receive === 'granted') {
        await PushNotifications.register();
      }
    } catch (error) {
      window.dispatchEvent(new CustomEvent('dw:android-fcm-error', { detail: { message: String(error && error.message || error) } }));
    }
  }).catch((error) => {
    window.dispatchEvent(new CustomEvent('dw:android-fcm-error', { detail: { message: String(error && error.message || error) } }));
  });
}
