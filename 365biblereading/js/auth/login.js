
/* =========================================================
   DAILY WORD — LOGIN MODULE
   File: js/auth/login.js
   ========================================================= */

import { getSupabase } from '../supabase.js';
import { friendlyAuthError } from '../helpers.js';


/* =========================================================
   LOGIN MESSAGE
   ========================================================= */

function showLoginMessage(message, isError = true) {

  const box = document.getElementById('authMessage');

  if (!box) return;

  box.hidden = false;
  box.textContent = message;

  box.classList.toggle('error', isError);
  box.classList.toggle('success', !isError);

}


/* =========================================================
   BUTTON STATE
   ========================================================= */

function setButtonState(button, loading) {

  if (!button) return;

  button.disabled = loading;

  button.textContent = loading
    ? 'Logging in...'
    : 'Log in';

}


/* =========================================================
   LOGIN SUBMISSION
   ========================================================= */

export async function handleLoginSubmit(event) {

  event.preventDefault();

  const form = event.currentTarget;

  const button = document.getElementById('authSubmit');

  const formData = new FormData(form);

  const email = String(
    formData.get('email') || ''
  ).trim().toLowerCase();

  const password = String(
    formData.get('password') || ''
  );


  /* Validate required fields */

  if (!email || !password) {

    showLoginMessage(
      'Please enter your email address and password.'
    );

    return;

  }


  setButtonState(button, true);


  try {

    const sb = await getSupabase();

    const { data, error } = await sb.auth.signInWithPassword({

      email,

      password

    });


    if (error) {
      throw error;
    }


    /* Confirm that an active session exists */

    if (!data.session) {

      throw new Error(
        'Login was successful, but no active session was created. Please try again.'
      );

    }


    /* Start a fresh three-hour inactivity period */

    localStorage.setItem(
      'dw-last-activity',
      String(Date.now())
    );


    showLoginMessage(
      'Login successful. Redirecting to your dashboard...',
      false
    );


    window.location.replace(
      '../pages/dashboard.html'
    );


  } catch (error) {

    showLoginMessage(
      friendlyAuthError(error)
    );

    setButtonState(button, false);

  }

}


/* =========================================================
   INITIALISE LOGIN PAGE
   ========================================================= */

export function initLogin() {

  const form = document.getElementById('authForm');

  if (!form) return;

  form.addEventListener(
    'submit',
    handleLoginSubmit
  );

}


/* =========================================================
   START LOGIN MODULE
   ========================================================= */

initLogin();
