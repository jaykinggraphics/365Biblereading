
/* =========================================================
   DAILY WORD — SESSION MODULE
   File: js/auth/session.js
   ========================================================= */

import { getSupabase } from '../supabase.js';
import { friendlyAuthError, toast } from '../helpers.js';


/* =========================================================
   SHARED AUTHENTICATED USER
   ========================================================= */

let currentUser = null;

export function getCurrentUser() {
  return currentUser;
}

export function setCurrentUser(user) {
  currentUser = user || null;
}


/* =========================================================
   SESSION SETTINGS
   Preserve the original three-hour inactivity limit.
   ========================================================= */

const IDLE_LIMIT_MS = 3 * 60 * 60 * 1000;
const IDLE_KEY = 'dw-last-activity';

let idleTimer = null;
let idleListenersStarted = false;


/* =========================================================
   INACTIVITY SESSION TIMEOUT
   ========================================================= */

export function startIdleTimeout(sb, url) {

  const now = Date.now();

  const last = Number(
    localStorage.getItem(IDLE_KEY) || now
  );


  /* Expire an already inactive session */

  if (now - last >= IDLE_LIMIT_MS) {

    sb.auth.signOut().finally(() => {

      localStorage.removeItem(IDLE_KEY);

      location.replace(url('login'));

    });

    return;

  }


  /* Update the last activity time */

  const markActivity = () => {

    localStorage.setItem(
      IDLE_KEY,
      String(Date.now())
    );

    resetTimer();

  };


  /* Reset the remaining session time */

  const resetTimer = () => {

    clearTimeout(idleTimer);

    const elapsed =
      Date.now() -
      Number(localStorage.getItem(IDLE_KEY) || Date.now());

    idleTimer = setTimeout(async () => {

      await sb.auth.signOut();

      localStorage.removeItem(IDLE_KEY);

      location.replace(url('login'));

    }, Math.max(0, IDLE_LIMIT_MS - elapsed));

  };


  /* Avoid registering duplicate event listeners */

  if (!idleListenersStarted) {

    [
      'click',
      'keydown',
      'mousemove',
      'scroll',
      'touchstart'
    ].forEach(type => {

      document.addEventListener(
        type,
        markActivity,
        { passive: true }
      );

    });


    window.addEventListener('storage', event => {

      if (event.key === IDLE_KEY) {
        resetTimer();
      }

    });

    idleListenersStarted = true;

  }


  resetTimer();

}


/* =========================================================
   LOG OUT
   ========================================================= */

export async function performLogout(url) {

  try {

    const sb = await getSupabase();

    const { error } = await sb.auth.signOut();

    if (error) {
      throw error;
    }

    clearTimeout(idleTimer);

    localStorage.removeItem(IDLE_KEY);

    currentUser = null;

    location.replace(url('home'));

  } catch (error) {

    console.error('Logout error:', error);

    toast(friendlyAuthError(error));

  }

}


/* =========================================================
   SESSION CHECK AND PAGE PROTECTION
   ========================================================= */

/*
  Options:
  - page: current page name
  - url: application's URL helper
  - onPublicSession: callback for public pages
  - onAuthenticated: callback for authenticated pages
*/

export async function checkAuthentication({

  page,

  url,

  onPublicSession,

  onAuthenticated

}) {

  const isPublic =
    page === 'landing' ||
    page === 'community';

  const isAuthPage =
    ['login', 'register', 'verify'].includes(page);


  /* =======================================================
     PUBLIC PAGES
     ======================================================= */

  if (isPublic) {

    try {

      const sb = await getSupabase();

      const { data, error } = await sb.auth.getSession();

      if (error) {
        throw error;
      }

      const session = data.session;

      currentUser = session?.user || null;


      if (session) {
        startIdleTimeout(sb, url);
      }


      if (typeof onPublicSession === 'function') {

        await onPublicSession({
          sb,
          session,
          user: currentUser
        });

      }

    } catch (error) {

      console.error(
        'Public session check failed:',
        error
      );

      const list = document.getElementById('communityList');

      if (list) {
        list.textContent = friendlyAuthError(error);
      }

    }

    return;

  }


  /* =======================================================
     PROTECTED AND AUTHENTICATION PAGES
     ======================================================= */

  const app = document.getElementById('app');

  if (app) {
    app.style.visibility = 'hidden';
  }


  try {

    const sb = await getSupabase();

    const { data, error } = await sb.auth.getSession();

    if (error) {
      throw error;
    }

    const session = data.session;


    /* No session: protect private pages */

    if (!session && !isAuthPage) {

      currentUser = null;

      location.replace(url('login'));

      return;

    }


    /* Existing session: leave login/register/verify */

    if (session && isAuthPage) {

      currentUser = session.user;

      location.replace(url('dashboard'));

      return;

    }


    /* Authenticated user */

    if (session) {

      currentUser = session.user;

      startIdleTimeout(sb, url);


      if (typeof onAuthenticated === 'function') {

        await onAuthenticated({
          sb,
          session,
          user: currentUser
        });

      }

    }


    if (app) {
      app.style.visibility = 'visible';
    }


  } catch (error) {

    console.error(
      'Authentication check failed:',
      error
    );

    if (app) {
      app.style.visibility = 'visible';
    }

    if (!isAuthPage) {

      toast(
        'Unable to verify your session. Please log in again.'
      );

      setTimeout(() => {
        location.replace(url('login'));
      }, 1200);

    }

  }

}
