
/* =========================================================
   DAILY WORD — LOGIN MODULE
   File: js/auth/login.js
   ========================================================= */

import { getSupabase } from '../supabase.js';
import { friendlyAuthError } from '../helpers.js';


/* =========================================================
   LOGIN FORM
   Preserves the original Daily Word login design.
   ========================================================= */

export function loginForm(url, base) {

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

        <h1>Log in to your account</h1>

        <p>Continue your Bible study journey.</p>

        <form id="authForm">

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
            autocomplete="current-password"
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
            Log in
          </button>

        </form>

        <div class="auth-switch">
          New to the study?

          <a href="${url('register')}">
            Create an account
          </a>
        </div>

      </section>

    </main>
  `;

}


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
   LOGIN SUBMISSION
   Preserves the original Supabase email login process.
   ========================================================= */

export async function handleLoginSubmit(event, url) {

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


  if (!email || !password) {

    showLoginMessage(
      'Please enter your email address and password.'
    );

    return;

  }


  button.disabled = true;
  button.textContent = 'Logging in...';


  try {

    const sb = await getSupabase();

    const { data, error } = await sb.auth.signInWithPassword({
      email,
      password
    });


    if (error) {
      throw error;
    }


    if (!data.session) {

      throw new Error(
        'Login was successful, but no active session was created. Please try again.'
      );

    }


    showLoginMessage(
      'Login successful. Redirecting to your dashboard...',
      false
    );


    setTimeout(() => {
      location.href = url('dashboard');
    }, 500);


  } catch (error) {

    showLoginMessage(
      friendlyAuthError(error)
    );

    button.disabled = false;
    button.textContent = 'Log in';

  }

}
