
/* =========================================================
   DAILY WORD — LOGIN MODULE
   File: js/auth/login.js
   ========================================================= */

import { getSupabase } from '../supabase.js';
import { friendlyAuthError } from '../helpers.js';


/* =========================================================
   CAPTCHA SETTINGS
   ========================================================= */

const CAPTCHA_LENGTH = 6;

const CAPTCHA_CHARACTERS =
  'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let captchaAnswer = '';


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
   GENERATE CAPTCHA
   ========================================================= */

function generateCaptcha() {

  let code = '';

  for (let i = 0; i < CAPTCHA_LENGTH; i++) {

    const randomIndex = Math.floor(
      Math.random() * CAPTCHA_CHARACTERS.length
    );

    code += CAPTCHA_CHARACTERS[randomIndex];

  }

  captchaAnswer = code;

  const display = document.getElementById('captchaDisplay');

  const input = document.getElementById('captchaInput');

  if (display) {
    display.textContent = code;
  }

  if (input) {
    input.value = '';
  }

}


/* =========================================================
   REFRESH CAPTCHA
   ========================================================= */

function refreshCaptcha() {

  generateCaptcha();

}


/* =========================================================
   PASSWORD VISIBILITY
   ========================================================= */

function togglePasswordVisibility() {

  const passwordInput =
    document.getElementById('authPassword');

  const toggleButton =
    document.getElementById('togglePassword');

  const eye =
    document.getElementById('passwordEye');

  if (!passwordInput || !toggleButton) return;


  const isHidden = passwordInput.type === 'password';

  passwordInput.type = isHidden
    ? 'text'
    : 'password';

  toggleButton.setAttribute(
    'aria-label',
    isHidden ? 'Hide password' : 'Show password'
  );

  toggleButton.setAttribute(
    'aria-pressed',
    String(isHidden)
  );

  if (eye) {
    eye.textContent = isHidden ? '◎' : '◉';
  }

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
   IDENTIFY EMAIL ADDRESS
   ========================================================= */

function isEmailAddress(value) {

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

}


/* =========================================================
   EMAIL LOGIN
   ========================================================= */

async function loginWithEmail(sb, email, password) {

  const { data, error } =
    await sb.auth.signInWithPassword({

      email,
      password

    });

  if (error) {
    throw error;
  }

  return data.session;

}


/* =========================================================
   USERNAME LOGIN
   Uses the username-login Supabase Edge Function.
   ========================================================= */

async function loginWithUsername(sb, username, password) {

  const { data, error } = await sb.functions.invoke(
    'username-login',
    {
      body: {
        username: username.trim().toLowerCase(),
        password
      }
    }
  );


  if (error) {
    throw error;
  }


  if (!data) {

    throw new Error(
      'Unable to complete username login. Please try again.'
    );

  }


  /*
    The Edge Function returns:
    access_token
    refresh_token
    expires_in
    expires_at
    token_type
  */

  const sessionData = data.session || data;


  if (
    !sessionData.access_token ||
    !sessionData.refresh_token
  ) {

    throw new Error(
      'The username login service returned an invalid session.'
    );

  }


  /* Establish the Supabase browser session */

  const { data: sessionResult, error: sessionError } =
    await sb.auth.setSession({

      access_token: sessionData.access_token,

      refresh_token: sessionData.refresh_token

    });


  if (sessionError) {
    throw sessionError;
  }


  return sessionResult.session;

}


/* =========================================================
   LOGIN SUBMISSION
   ========================================================= */

export async function handleLoginSubmit(event) {

  event.preventDefault();


  const form = event.currentTarget;

  const button =
    document.getElementById('authSubmit');

  const identifier =
    String(
      document.getElementById('authIdentifier')?.value || ''
    ).trim();

  const password =
    String(
      document.getElementById('authPassword')?.value || ''
    );

  const captchaInput =
    String(
      document.getElementById('captchaInput')?.value || ''
    ).trim().toUpperCase();


  /* Validate required fields */

  if (!identifier || !password || !captchaInput) {

    showLoginMessage(
      'Please complete all the required fields.'
    );

    return;

  }


  /* Validate CAPTCHA */

  if (captchaInput !== captchaAnswer) {

    showLoginMessage(
      'The security code is incorrect. Please try the new code.'
    );

    refreshCaptcha();

    return;

  }


  setButtonState(button, true);


  try {

    const sb = await getSupabase();

    let session = null;


    /* Choose the correct login method */

    if (isEmailAddress(identifier)) {

      session = await loginWithEmail(
        sb,
        identifier.toLowerCase(),
        password
      );

    } else {

      session = await loginWithUsername(
        sb,
        identifier,
        password
      );

    }


    /* Confirm successful authentication */

    if (!session) {

      throw new Error(
        'Login was successful, but no active session was created. Please try again.'
      );

    }


    /* Reset the three-hour inactivity period */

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

    console.error('Login error:', error);

    showLoginMessage(
      friendlyAuthError(error)
    );


    /* Give the user a fresh CAPTCHA after a failed attempt */

    refreshCaptcha();

    setButtonState(button, false);

  }

}


/* =========================================================
   INITIALISE LOGIN PAGE
   ========================================================= */

export function initLogin() {

  const form =
    document.getElementById('authForm');

  if (!form) return;


  /* Generate the first CAPTCHA */

  generateCaptcha();


  /* CAPTCHA refresh button */

  const refreshButton =
    document.getElementById('refreshCaptcha');

  if (refreshButton) {

    refreshButton.addEventListener(
      'click',
      refreshCaptcha
    );

  }


  /* Password visibility button */

  const passwordButton =
    document.getElementById('togglePassword');

  if (passwordButton) {

    passwordButton.addEventListener(
      'click',
      togglePasswordVisibility
    );

  }


  /* Login form submission */

  form.addEventListener(
    'submit',
    handleLoginSubmit
  );

}


/* =========================================================
   START LOGIN MODULE
   ========================================================= */

initLogin();
