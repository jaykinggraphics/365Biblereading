
/* =========================================================
   DAILY WORD — SUPABASE CONNECTION
   File: js/supabase.js
   ========================================================= */

import {
  SUPABASE_URL,
  SUPABASE_KEY
} from './config.js';


/* =========================================================
   SUPABASE CLIENT
   ========================================================= */

let supabaseClient = null;
let supabaseLoadingPromise = null;

const IDLE_LIMIT_MS = 2 * 60 * 60 * 1000;
const AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';
const IDLE_STORAGE_KEY = 'dw-last-activity';
const LEGACY_IDLE_STORAGE_KEY = 'dailyword_last_activity_v1';

let inactivityGuardPromise = null;

function readUnifiedLastActivity(fallbackSession = null) {
  const stored = Math.max(
    Number(localStorage.getItem(IDLE_STORAGE_KEY) || 0),
    Number(localStorage.getItem(LEGACY_IDLE_STORAGE_KEY) || 0)
  );
  if (Number.isFinite(stored) && stored > 0) return stored;
  const signedInAt = Date.parse(fallbackSession?.user?.last_sign_in_at || '') || 0;
  return Number.isFinite(signedInAt) && signedInAt > 0 ? signedInAt : 0;
}

function writeUnifiedLastActivity(timestamp = Date.now()) {
  const value = String(timestamp);
  localStorage.setItem(IDLE_STORAGE_KEY, value);
  localStorage.setItem(LEGACY_IDLE_STORAGE_KEY, value);
}

function clearUnifiedAuthStorage() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem(IDLE_STORAGE_KEY);
  localStorage.removeItem(LEGACY_IDLE_STORAGE_KEY);
}

function expireStaleCachedSessionIfIdle() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    const session = parsed?.currentSession || parsed?.session || parsed;
    if (!session?.user?.id || !session?.access_token) return false;
    const last = readUnifiedLastActivity(session);
    if (!last || Date.now() - last >= IDLE_LIMIT_MS) {
      clearUnifiedAuthStorage();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function clearSupabaseSessionStorage() {
  clearUnifiedAuthStorage();
  try {
    localStorage.removeItem(`${AUTH_STORAGE_KEY}-user`);
    localStorage.removeItem(`${AUTH_STORAGE_KEY}-code-verifier`);
  } catch {}
}

function hasActiveAndroidBiometricLogin() {
  try {
    const bridge = typeof window !== 'undefined' ? window.DailyWordAndroid : null;
    return Boolean(
      bridge &&
      typeof bridge.hasBiometricLogin === 'function' &&
      bridge.hasBiometricLogin()
    );
  } catch {
    return false;
  }
}

export async function signOutMember(client = null) {
  const activeClient = client || await getSupabase();
  if (hasActiveAndroidBiometricLogin()) {
    try {
      const { data } = await activeClient.auth.getSession();
      if (
        data?.session?.refresh_token &&
        typeof window.DailyWordAndroid?.updateBiometricRefreshToken === 'function'
      ) {
        window.DailyWordAndroid.updateBiometricRefreshToken(data.session.refresh_token);
      }
    } catch {}
    try {
      if (typeof activeClient.auth.stopAutoRefresh === 'function') {
        await activeClient.auth.stopAutoRefresh();
      }
    } catch {}
    clearSupabaseSessionStorage();
    return { error: null };
  }
  return activeClient.auth.signOut();
}

function startInactivityGuard(client) {
  if (inactivityGuardPromise) return inactivityGuardPromise;

  inactivityGuardPromise = (async () => {
    const isMemberPage = location.pathname.includes('/pages/');
    let timeoutId = null;
    let activeSession = false;

    const getLastActivity = () => readUnifiedLastActivity();

    const signOutForIdle = async () => {
      const last = getLastActivity();
      if (last && Date.now() - last < IDLE_LIMIT_MS) {
        schedule();
        return;
      }
      activeSession = false;
      clearTimeout(timeoutId);
      if (hasActiveAndroidBiometricLogin()) {
        try {
          if (typeof client.auth.stopAutoRefresh === 'function') {
            await client.auth.stopAutoRefresh();
          }
        } catch {}
        clearSupabaseSessionStorage();
      } else {
        clearSupabaseSessionStorage();
        try {
          await client.auth.signOut({ scope: 'local' });
        } catch {}
      }
      if (isMemberPage) location.replace('../auth/login.html');
    };

    const schedule = () => {
      clearTimeout(timeoutId);
      if (!activeSession) return;
      const last = getLastActivity() || Date.now();
      const remaining = IDLE_LIMIT_MS - (Date.now() - last);
      if (remaining <= 0) {
        signOutForIdle();
        return;
      }
      timeoutId = setTimeout(signOutForIdle, remaining);
    };

    const markActivity = () => {
      if (!activeSession) return;
      const last = getLastActivity();
      if (last && Date.now() - last >= IDLE_LIMIT_MS) {
        signOutForIdle();
        return;
      }
      writeUnifiedLastActivity(Date.now());
      schedule();
    };

    const checkOnWake = () => {
      if (!activeSession) return;
      const last = getLastActivity();
      if (!last || Date.now() - last >= IDLE_LIMIT_MS) {
        signOutForIdle();
      } else {
        schedule();
      }
    };

    client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        activeSession = true;
        writeUnifiedLastActivity(Date.now());
        if (session.refresh_token && hasActiveAndroidBiometricLogin()) {
          try {
            window.DailyWordAndroid?.updateBiometricRefreshToken?.(session.refresh_token);
          } catch {}
        }
        schedule();
      } else if (event === 'TOKEN_REFRESHED' && session?.refresh_token) {
        if (hasActiveAndroidBiometricLogin()) {
          try {
            window.DailyWordAndroid?.updateBiometricRefreshToken?.(session.refresh_token);
          } catch {}
        }
      } else if (event === 'SIGNED_OUT') {
        activeSession = false;
        clearTimeout(timeoutId);
        clearSupabaseSessionStorage();
      }
    });

    // Clear stale local sessions before restoring Supabase session.
    expireStaleCachedSessionIfIdle();

    const { data, error } = await client.auth.getSession();
    if (error) {
      console.warn('Unable to inspect session for inactivity timeout:', error);
      return;
    }
    if (data.session?.user) {
      const lastActivity = readUnifiedLastActivity(data.session);
      if (!lastActivity || Date.now() - lastActivity >= IDLE_LIMIT_MS) {
        await signOutForIdle();
      } else {
        activeSession = true;
        writeUnifiedLastActivity(lastActivity);
        schedule();
      }
    }

    ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart', 'click', 'input', 'change'].forEach(type =>
      document.addEventListener(type, markActivity, { passive: true })
    );
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkOnWake();
    });
    window.addEventListener('focus', checkOnWake);
    window.addEventListener('storage', event => {
      if (event.key === IDLE_STORAGE_KEY || event.key === LEGACY_IDLE_STORAGE_KEY) {
        checkOnWake();
      }
    });
  })().catch(error => {
    console.warn('Inactivity guard could not initialise:', error);
  });

  return inactivityGuardPromise;
}

/* =========================================================
   LOAD SUPABASE LIBRARY
   ========================================================= */

async function loadSupabase() {

  // Check whether Supabase is already available.
  if (window.supabase?.createClient) {
    return;
  }

  // Prevent multiple simultaneous library downloads.
  if (supabaseLoadingPromise) {
    return supabaseLoadingPromise;
  }

  supabaseLoadingPromise = new Promise((resolve, reject) => {

    const existingScript = document.querySelector(
      'script[data-supabase-library]'
    );

    if (existingScript) {
      if (window.supabase?.createClient) {
        resolve();
        return;
      }

      if (existingScript.dataset.supabaseState === 'loaded') {
        if (window.supabase?.createClient) resolve();
        else reject(new Error('Supabase library failed to initialise.'));
        return;
      }

      if (existingScript.dataset.supabaseState !== 'error') {
        existingScript.addEventListener('load', () => {
          if (window.supabase?.createClient) {
            resolve();
          } else {
            reject(
              new Error('Supabase library failed to initialise.')
            );
          }
        }, { once: true });

        existingScript.addEventListener('error', () => {
          reject(
            new Error('Unable to load Supabase library.')
          );
        }, { once: true });

        return;
      }
    }

    const script = document.createElement('script');

    script.src =
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';

    script.dataset.supabaseLibrary = 'true';

    script.onload = () => {

      if (window.supabase?.createClient) {
        resolve();
      } else {
        reject(
          new Error('Supabase library failed to initialise.')
        );
      }

    };

    script.onerror = () => {
      reject(
        new Error(
          'Unable to load Supabase. Check your internet connection.'
        )
      );
    };

    document.head.appendChild(script);

  });

  try {
    await supabaseLoadingPromise;
  } catch (error) {
    supabaseLoadingPromise = null;
    throw error;
  }
}


/* =========================================================
   GET SUPABASE CLIENT
   ========================================================= */

export async function getSupabase() {

  // Reuse the existing client if already created.
  if (supabaseClient) {
    return supabaseClient;
  }

  // Expire any stale session before creating the Supabase client.
  expireStaleCachedSessionIfIdle();

  // Make sure the Supabase library is available.
  await loadSupabase();

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );
  const lastActivity = readUnifiedLastActivity();
  if (lastActivity && Date.now() - lastActivity < IDLE_LIMIT_MS) {
    // Active recent session: run inactivity check in background so page data loads immediately.
    startInactivityGuard(supabaseClient);
  } else {
    await startInactivityGuard(supabaseClient);
  }

  return supabaseClient;
}


/* =========================================================
   CHECK SUPABASE CONNECTION
   ========================================================= */

export async function checkSupabaseConnection() {

  try {

    const client = await getSupabase();

    const { error } = await client.auth.getSession();

    if (error) {
      throw error;
    }

    return {
      success: true,
      message: 'Supabase connection is ready.'
    };

  } catch (error) {

    console.error(
      'Supabase connection error:',
      error
    );

    return {
      success: false,
      message:
        error.message || 'Unable to connect to Supabase.'
    };

  }

}

export function readCachedAuthSession() {
  try {
    if (expireStaleCachedSessionIfIdle()) return null;
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const session = parsed?.currentSession || parsed?.session || parsed;
    if (!session?.user?.id || !session?.access_token) return null;
    return session;
  } catch {
    return null;
  }
}

export async function supabaseRestFetch(path, { token = null, maybeSingle = false } = {}) {
  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${token || SUPABASE_KEY}`,
    Accept: maybeSingle ? 'application/vnd.pgrst.object+json' : 'application/json'
  };
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    cache: 'no-store',
    headers
  });
  if (maybeSingle && response.status === 406) {
    return null;
  }
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(text || `Supabase REST error (${response.status})`);
  }
  return response.json();
}

