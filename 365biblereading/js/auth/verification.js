
/* =========================================================
   DAILY WORD — EMAIL VERIFICATION MODULE
   File: js/auth/verification.js
   ========================================================= */

import { getSupabase } from '../supabase.js';

import {
  escapeAttribute,
  friendlyAuthError
} from '../helpers.js';


/* =========================================================
   VERIFICATION PAGE
   SIX-DIGIT OTP SETTINGS PRESERVED
   ========================================================= */

export function verificationPage(url, base) {

  const email =
    new URLSearchParams(location.search).get('email') ||
    sessionStorage.getItem('dw-pending-email') ||
    '';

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

        <div class="feature-icon" style="margin-bottom:18px">
          ✉
        </div>

        <h1>Verify your email</h1>

        <p>
          We've sent a six-digit verification code to your email
          address. Enter the code below to activate your account.
        </p>

        <form id="verifyForm">

          <label class="form-label">Email address</label>

          <input
            class="field"
            id="verifyEmail"
            type="email"
            value="${escapeAttribute(email)}"
            required
            autocomplete="email"
            placeholder="you@example.com"
          >

          <label class="form-label">Verification code</label>

          <input
            class="field"
            id="otpCode"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            minlength="6"
            pattern="[0-9]{6}"
            required
            placeholder="Enter 6-digit code"
          >

          <p
            id="verifyMessage"
            class="auth-message"
            role="alert"
            hidden
          ></p>

          <button
            class="primary-btn full-btn"
            id="verifySubmit"
            type="submit"
          >
            Verify email
          </button>

        </form>

        <div class="auth-switch">
          Didn't receive the code?

          <button
            type="button"
            class="secondary-btn"
            id="resendCode"
          >
            Resend code
          </button>
        </div>

        <div class="auth-switch">
          <a href="${url('login')}">Back to login</a>
        </div>

      </section>

    </main>
  `;

}


/* =========================================================
   VERIFICATION MESSAGE
   ========================================================= */

function showVerifyMessage(message, isError = true) {

  const box = document.getElementById('verifyMessage');

  if (!box) return;

  box.hidden = false;
  box.textContent = message;

  box.classList.toggle('error', isError);
  box.classList.toggle('success', !isError);

}


/* =========================================================
   VERIFY SIX-DIGIT EMAIL OTP
   Original verification process preserved.
   ========================================================= */

export async function handleOtpVerification(event, url) {

  event.preventDefault();

  const button = document.getElementById('verifySubmit');

  const email =
    document.getElementById('verifyEmail')
      ?.value.trim().toLowerCase() || '';

  const token =
    document.getElementById('otpCode')
      ?.value.trim() || '';


  if (!email) {

    showVerifyMessage(
      'Please enter the email address you registered with.'
    );

    return;

  }


  if (!/^[0-9]{6}$/.test(token)) {

    showVerifyMessage(
      'Enter the six-digit verification code.'
    );

    return;

  }


  button.disabled = true;
  button.textContent = 'Verifying...';


  try {

    const sb = await getSupabase();

    const { data, error } = await sb.auth.verifyOtp({

      email,
      token,
      type: 'signup'

    });


    if (error) {
      throw error;
    }


    if (!data.session) {

      throw new Error(
        'Verification was successful, but no login session was created. Please log in.'
      );

    }


    sessionStorage.removeItem('dw-pending-email');


    showVerifyMessage(
      'Your email has been verified successfully. Redirecting to your dashboard...',
      false
    );


    setTimeout(() => {
      location.replace(url('dashboard'));
    }, 900);


  } catch (error) {

    showVerifyMessage(
      friendlyAuthError(error)
    );

    button.disabled = false;
    button.textContent = 'Verify email';

  }

}


/* =========================================================
   RESEND EMAIL VERIFICATION CODE
   ========================================================= */

export async function handleResendCode() {

  const button = document.getElementById('resendCode');

  const email =
    document.getElementById('verifyEmail')
      ?.value.trim().toLowerCase() || '';


  if (!email) {

    showVerifyMessage(
      'Enter your email address first.'
    );

    return;

  }


  button.disabled = true;
  button.textContent = 'Sending...';


  try {

    const sb = await getSupabase();

    const { error } = await sb.auth.resend({

      type: 'signup',
      email

    });


    if (error) {
      throw error;
    }


    sessionStorage.setItem(
      'dw-pending-email',
      email
    );


    showVerifyMessage(
      'A new verification code has been sent. Check your inbox.',
      false
    );


  } catch (error) {

    showVerifyMessage(
      friendlyAuthError(error)
    );

  } finally {

    button.disabled = false;
    button.textContent = 'Resend code';

  }

}
