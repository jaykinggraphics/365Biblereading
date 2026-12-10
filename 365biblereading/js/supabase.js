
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

let inactivityGuardStarted = false;
function startInactivityGuard(client) {
  if (inactivityGuardStarted) return;
  inactivityGuardStarted = true;
  const storageKey = 'dailyword_last_activity_v1';
  const idleLimit = 3 * 60 * 60 * 1000;
  let timeoutId = null;
  const isMemberPage = location.pathname.includes('/pages/');
  const signOutForIdle = async () => {
    const last = Number(localStorage.getItem(storageKey) || Date.now());
    const remaining = idleLimit - (Date.now() - last);
    if (remaining > 0) { schedule(); return; }
    await client.auth.signOut({ scope: 'local' });
    if (isMemberPage) location.replace('/auth/login.html');
  };
  const schedule = () => {
    clearTimeout(timeoutId);
    const last = Number(localStorage.getItem(storageKey) || Date.now());
    timeoutId = setTimeout(signOutForIdle, Math.max(0, idleLimit - (Date.now() - last)));
  };
  const markActivity = () => {
    localStorage.setItem(storageKey, String(Date.now()));
    schedule();
  };
  ['pointerdown','pointermove','keydown','scroll','touchstart','click','input','change'].forEach(type =>
    document.addEventListener(type, markActivity, { passive: true })
  );
  window.addEventListener('storage', event => {
    if (event.key === storageKey) schedule();
  });
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' && session?.user) markActivity();
    if (event === 'SIGNED_OUT') clearTimeout(timeoutId);
  });
  (async () => {
    const { data } = await client.auth.getSession();
    if (!data.session) return;
    const storedLast = Number(localStorage.getItem(storageKey) || 0);
    const signedInAt = Date.parse(data.session.user?.last_sign_in_at || '') || 0;
    if (signedInAt > storedLast) localStorage.setItem(storageKey, String(signedInAt));
    else if (!storedLast) localStorage.setItem(storageKey, String(Date.now()));
    await signOutForIdle();
  })();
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

  // Make sure the Supabase library is available.
  await loadSupabase();

  // Create the client only once.
  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );
  startInactivityGuard(supabaseClient);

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
