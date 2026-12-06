
/* =========================================================
   DAILY WORD — EMAIL VERIFICATION MODULE
   File: js/auth/verification.js
   ========================================================= */

import { getSupabase } from '../supabase.js';

import {
  friendlyAuthError
} from '../helpers.js';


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
   VERIFY BUTTON STATE
   ========================================================= */

function setVerifyButtonState(button, loading) {

  if (!button) return;

  button.disabled = loading;

  button.textContent = loading
    ? 'Verifying...'
    : 'Verify email';

}


/* =========================================================
   VERIFY SIX-DIGIT EMAIL OTP
   ========================================================= */

export async function handleOtpVerification(event) {

  event.preventDefault();

  const button = document.getElementById('verifySubmit');

  const email = String(
    document.getElementById('verifyEmail')?.value || ''
  ).trim().toLowerCase();

  const token = String(
    document.getElementById('otpCode')?.value || ''
  ).trim();


  /* Validate email */

  if (!email) {

    showVerifyMessage(
      'Please enter the email address you registered with.'
    );

    return;

  }


  /* Validate six-digit OTP */

  if (!/^[0-9]{6}$/.test(token)) {

    showVerifyMessage(
      'Enter the six-digit verification code.'
    );

    return;

  }


  setVerifyButtonState(button, true);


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

      window.location.replace(
        '../pages/dashboard.html'
      );

    }, 900);


  } catch (error) {

    showVerifyMessage(
      friendlyAuthError(error)
    );

    setVerifyButtonState(button, false);

  }

}


/* =========================================================
   RESEND EMAIL VERIFICATION CODE
   ========================================================= */

export async function handleResendCode() {

  const button = document.getElementById('resendCode');

  const email = String(
    document.getElementById('verifyEmail')?.value || ''
  ).trim().toLowerCase();


  if (!email) {

    showVerifyMessage(
      'Enter your email address first.'
    );

    return;

  }


  if (button) {

    button.disabled = true;
    button.textContent = 'Sending...';

  }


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

    if (button) {

      button.disabled = false;
      button.textContent = 'Resend code';

    }

  }

}


/* =========================================================
   INITIALISE VERIFICATION PAGE
   ========================================================= */

export function initVerification() {

  const form = document.getElementById('verifyForm');

  const resendButton = document.getElementById('resendCode');

  const emailInput = document.getElementById('verifyEmail');

  const otpInput = document.getElementById('otpCode');


  if (!form) return;


  /* Restore the email address */

  const params = new URLSearchParams(window.location.search);

  const emailFromUrl = params.get('email') || '';

  const pendingEmail = sessionStorage.getItem(
    'dw-pending-email'
  ) || '';

  if (emailInput) {

    emailInput.value =
      emailFromUrl || pendingEmail;

  }


  /* Submit verification form */

  form.addEventListener(
    'submit',
    handleOtpVerification
  );


  /* Resend verification code */

  if (resendButton) {

    resendButton.addEventListener(
      'click',
      handleResendCode
    );

  }


  /* Allow numbers only in the OTP field */

  if (otpInput) {

    otpInput.addEventListener('input', () => {

      otpInput.value = otpInput.value
        .replace(/\D/g, '')
        .slice(0, 6);

    });

  }

}


/* =========================================================
   START VERIFICATION MODULE
   ========================================================= */

initVerification();
