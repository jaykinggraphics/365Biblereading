
/* =========================================================
   DAILY WORD — REGISTRATION MODULE
   File: js/auth/register.js
   ========================================================= */

import { getSupabase } from '../supabase.js';
import { friendlyAuthError } from '../helpers.js';


/* =========================================================
   REGISTRATION FORM
   ========================================================= */

export function registerForm(url, base) {

  return `
    <main class="auth-wrap">

      <a class="brand" href="${url('home')}">
        <img
          data-theme-logo
          src="${base}assets/logo2.png"
          alt="365 Bible Reading"
        >
      </a>

      <button
        class="theme-toggle auth-theme-toggle"
        id="themeToggle"
        type="button"
        aria-label="Switch colour theme"
      >
        <span class="sun">☼</span>
        <span class="moon">☾</span>
      </button>

      <section class="auth-card">

        <h1>Create your account</h1>

        <p>
          Create an account to access daily studies, notes,
          attendance and the community.
        </p>

        <form id="authForm">

          <label class="form-label">Full name</label>

          <input
            class="field"
            name="full_name"
            id="authFullName"
            type="text"
            required
            autocomplete="name"
            placeholder="Your full name"
          >

          <label class="form-label">Username</label>

          <input
            class="field"
            name="username"
            id="authUsername"
            type="text"
            required
            autocomplete="username"
            minlength="3"
            maxlength="30"
            placeholder="Choose a username"
          >

          <label class="form-label">Email address</label>

          <input
            class="field"
            name="email"
            type="email"
            required
            autocomplete="email"
            placeholder="you@example.com"
          >

          <label class="form-label">Password</label>

          <input
            class="field"
            name="password"
            type="password"
            required
            autocomplete="new-password"
            minlength="6"
            placeholder="Enter your password"
          >

          <p
            id="authMessage"
            class="auth-message"
            role="alert"
            hidden
          ></p>

          <button
            class="primary-btn full-btn"
            id="authSubmit"
            type="submit"
          >
            Create account
          </button>

        </form>

        <div class="auth-switch">
          Already have an account?

          <a href="${url('login')}">
            Log in
          </a>
        </div>

      </section>

    </main>
  `;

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

  if (!/^[a-zA-Z0-9._@-]+$/.test(username)) {

    return {
      valid: false,
      message:
        'Your username can contain letters, numbers, full stops, underscores, hyphens and @ signs.'
    };

  }

  return {
    valid: true,
    username: username.toLowerCase()
  };

}


/* =========================================================
   REGISTRATION SUBMISSION
   ========================================================= */

export async function handleRegisterSubmit(event, url) {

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


  /* Check required information */

  if (!fullName || !rawUsername || !email || !password) {

    showRegisterMessage(
      'Please complete all the required fields.'
    );

    return;

  }


  /* Validate username */

  const usernameResult = validateUsername(rawUsername);

  if (!usernameResult.valid) {

    showRegisterMessage(
      usernameResult.message
    );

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


  button.disabled = true;
  button.textContent = 'Creating account...';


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


    /* Handle immediate session creation */

    if (data.session) {

      showRegisterMessage(
        'Your account has been created successfully. Redirecting...',
        false
      );

      setTimeout(() => {
        location.href = url('dashboard');
      }, 700);

    } else {

      /* Preserve email for the verification page */

      sessionStorage.setItem(
        'dw-pending-email',
        email
      );

      location.href =
        url('verify') +
        '?email=' +
        encodeURIComponent(email);

    }


  } catch (error) {

    showRegisterMessage(
      friendlyAuthError(error)
    );

    button.disabled = false;
    button.textContent = 'Create account';

  }

}
