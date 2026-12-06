
/* =========================================================
   DAILY WORD — REGISTRATION MODULE
   File: js/auth/register.js
   ========================================================= */

import { getSupabase } from '../supabase.js';
import { friendlyAuthError } from '../helpers.js';


/* =========================================================
   USERNAME VALIDATION
   ========================================================= */

export function validateUsername(value) {

  const username = String(value || '').trim();

  if (username.length < 3) {
    return {
      valid: false,
      message: 'Your username must contain at least 3 characters.'
    };
  }

  if (username.length > 30) {
    return {
      valid: false,
      message: 'Your username cannot exceed 30 characters.'
    };
  }

  if (!/^[A-Za-z0-9._@-]+$/.test(username)) {
    return {
      valid: false,
      message:
        'Your username can contain letters, numbers, periods, underscores, @ signs and hyphens only.'
    };
  }

  return {
    valid: true,
    username: username.toLowerCase()
  };

}


/* =========================================================
   REGISTRATION MESSAGE
   ========================================================= */

function showRegisterMessage(message, isError = true) {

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
    ? 'Creating account...'
    : 'Create account';

}


/* =========================================================
   REGISTRATION SUBMISSION
   ========================================================= */

export async function handleRegisterSubmit(event) {

  event.preventDefault();

  const form = event.currentTarget;

  const button = document.getElementById('authSubmit');

  const formData = new FormData(form);

  const fullName = String(
    formData.get('full_name') || ''
  ).trim();

  const rawUsername = String(
    formData.get('username') || ''
  ).trim();

  const email = String(
    formData.get('email') || ''
  ).trim().toLowerCase();

  const password = String(
    formData.get('password') || ''
  );


  /* Validate required information */

  if (!fullName || !rawUsername || !email || !password) {

    showRegisterMessage(
      'Please complete all the required fields.'
    );

    return;

  }


  /* Validate username */

  const usernameResult = validateUsername(rawUsername);

  if (!usernameResult.valid) {

    showRegisterMessage(usernameResult.message);

    return;

  }

  const username = usernameResult.username;


  /* Validate password */

  if (password.length < 6) {

    showRegisterMessage(
      'Your password must contain at least 6 characters.'
    );

    return;

  }


  setButtonState(button, true);


  try {

    const sb = await getSupabase();

    const { data, error } = await sb.auth.signUp({

      email,

      password,

      options: {
        data: {
          full_name: fullName,
          username
        }
      }

    });


    if (error) {
      throw error;
    }


    /* Handle successful registration with a session */

    if (data.session) {

      showRegisterMessage(
        'Your account has been created successfully. Redirecting...',
        false
      );

      window.location.href = '../pages/dashboard.html';

      return;

    }


    /* Handle email verification */

    sessionStorage.setItem(
      'dw-pending-email',
      email
    );

    window.location.href =
      `verify.html?email=${encodeURIComponent(email)}`;


  } catch (error) {

    showRegisterMessage(
      friendlyAuthError(error)
    );

    setButtonState(button, false);

  }

}


/* =========================================================
   INITIALISE REGISTRATION PAGE
   ========================================================= */

export function initRegister() {

  const form = document.getElementById('authForm');

  if (!form) return;

  form.addEventListener(
    'submit',
    handleRegisterSubmit
  );


  /* Keep username input consistent with validation rules */

  const usernameInput = document.getElementById('authUsername');

  if (usernameInput) {

    usernameInput.addEventListener('input', () => {

      usernameInput.setCustomValidity('');

      const result = validateUsername(usernameInput.value);

      if (usernameInput.value.trim() && !result.valid) {
        usernameInput.setCustomValidity(result.message);
      }

    });

  }

}


/* =========================================================
   START REGISTRATION MODULE
   ========================================================= */

initRegister();
