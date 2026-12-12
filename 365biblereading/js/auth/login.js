
import { getSupabase } from '../supabase.js';
import { friendlyAuthError } from '../helpers.js';

const IDLE_KEY = 'dw-last-activity';

const CAPTCHA_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CAPTCHA_LENGTH = 6;

let captchaCode = '';

function generateCaptcha() {
  captchaCode = '';

  for (let i = 0; i < CAPTCHA_LENGTH; i++) {
    const randomIndex = Math.floor(
      Math.random() * CAPTCHA_CHARACTERS.length
    );

    captchaCode += CAPTCHA_CHARACTERS[randomIndex];
  }

  const display = document.getElementById('captchaDisplay');

  if (display) {
    display.textContent = captchaCode;
  }

  const input = document.getElementById('captchaInput');

  if (input) {
    input.value = '';
  }
}

function showMessage(message, type = 'error') {
  const messageElement = document.getElementById('authMessage');

  if (!messageElement) return;

  messageElement.textContent = message;
  messageElement.className = `auth-message ${type}`;
}


function showLoginErrorPopup(message) {
  const modal = document.getElementById('loginErrorModal');
  const messageElement = document.getElementById('loginErrorText');

  if (messageElement && message) {
    messageElement.textContent = message;
  }

  if (modal) {
    modal.hidden = false;
    modal.style.display = 'flex';
  }
}

function closeLoginErrorPopup() {
  const modal = document.getElementById('loginErrorModal');
  if (modal) {
    modal.hidden = true;
    modal.style.display = 'none';
  }
}

function clearMessage() {
  const messageElement = document.getElementById('authMessage');

  if (!messageElement) return;

  messageElement.textContent = '';
  messageElement.className = 'auth-message';
}

function initializePasswordToggle() {
  const toggleButton = document.getElementById('togglePassword');
  const passwordInput = document.getElementById('authPassword');
  const eyeIcon = document.getElementById('passwordEye');

  if (!toggleButton || !passwordInput) return;

  toggleButton.addEventListener('click', () => {
    const isPassword = passwordInput.type === 'password';

    passwordInput.type = isPassword ? 'text' : 'password';

    // Match the simple eye symbol used on the registration page.
    if (eyeIcon) {
      eyeIcon.textContent = '◉';
    }

    toggleButton.setAttribute(
      'aria-label',
      isPassword ? 'Hide password' : 'Show password'
    );

    toggleButton.setAttribute('aria-pressed', String(isPassword));
  });
}

function initializeCaptcha() {
  const refreshButton = document.getElementById('refreshCaptcha');

  generateCaptcha();

  if (refreshButton) {
    refreshButton.addEventListener('click', () => {
      generateCaptcha();
      clearMessage();
    });
  }
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function authenticateUser(identifier, password, sb) {
  // EMAIL LOGIN
  if (isEmail(identifier)) {
    const { data, error } = await sb.auth.signInWithPassword({
      email: identifier,
      password
    });

    if (error) throw error;

    if (!data.session) {
      throw new Error('Unable to establish your login session.');
    }

    return data.session;
  }

  // USERNAME LOGIN
  // IMPORTANT: Preserve the exact capitalization entered.
  const { data, error } = await sb.functions.invoke('username-login', {
    body: {
      username: identifier.trim(),
      password
    }
  });

  if (error) {
    throw error;
  }

  if (!data?.access_token || !data?.refresh_token) {
    throw new Error(
      data?.error || 'Invalid username or password.'
    );
  }

  // Establish a normal Supabase Auth session.
  const { data: sessionData, error: sessionError } =
    await sb.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token
    });

  if (sessionError) throw sessionError;

  if (!sessionData.session) {
    throw new Error('Unable to establish your login session.');
  }

  return sessionData.session;
}

async function handleLoginSubmit(event) {
  event.preventDefault();

  clearMessage();

  const form = event.currentTarget;

  const identifierInput = document.getElementById('authIdentifier');
  const passwordInput = document.getElementById('authPassword');
  const captchaInput = document.getElementById('captchaInput');
  const submitButton = document.getElementById('authSubmit');

  if (
    !identifierInput ||
    !passwordInput ||
    !captchaInput ||
    !submitButton
  ) {
    return;
  }

  const identifier = identifierInput.value.trim();
  const password = passwordInput.value;
  const enteredCaptcha = captchaInput.value.trim().toUpperCase();

  if (!identifier || !password) {
    showMessage('Please enter your username or email and password.');
    return;
  }

  // CAPTCHA VALIDATION
  if (enteredCaptcha !== captchaCode) {
    generateCaptcha();

    showMessage(
      'Incorrect verification code. Please try again with the new code.'
    );

    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Logging in...';

  try {
    const sb = await getSupabase();

    const session = await authenticateUser(
      identifier,
      password,
      sb
    );

    if (!session?.user) {
      throw new Error('Login could not be completed. Please try again.');
    }

    // Reset idle timeout after successful login.
    localStorage.setItem(IDLE_KEY, String(Date.now()));

    // Show a brief branded success notification before entering the dashboard.
    const successModal = document.getElementById('loginSuccessModal');
    if (successModal) {
      successModal.hidden = false;
      successModal.style.display = 'flex';
    }

    submitButton.textContent = 'Success!';
    window.setTimeout(() => {
      window.location.replace('../pages/dashboard.html');
    }, 2000);

  } catch (error) {
    console.error('Login error:', error);

    const message =
      error?.message === 'Invalid username or password.'
        ? 'The email address/username or password is incorrect.'
        : friendlyAuthError(error);

    clearMessage();
    showLoginErrorPopup(message);

    // Generate a fresh CAPTCHA after an unsuccessful login.
    generateCaptcha();

    submitButton.disabled = false;
    submitButton.textContent = 'Log In';
  }
}


function applyLoginTheme() {
  const theme = localStorage.getItem('dw-theme') || 'light';
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('[data-theme-logo]').forEach(img => {
    img.src = theme === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
  });
}

function initializeLoginTheme() {
  applyLoginTheme();
  document.getElementById('themeToggle')?.addEventListener('click', () => {
    const current = localStorage.getItem('dw-theme') || 'light';
    localStorage.setItem('dw-theme', current === 'dark' ? 'light' : 'dark');
    applyLoginTheme();
  });
}

function initializeLogin() {
  const loginForm = document.getElementById('authForm');

  if (!loginForm) {
    console.error('Login form not found.');
    return;
  }

  initializeLoginTheme();
  initializePasswordToggle();
  initializeCaptcha();

  document.getElementById('loginErrorOk')?.addEventListener('click', closeLoginErrorPopup);
  document.getElementById('loginErrorClose')?.addEventListener('click', closeLoginErrorPopup);
  document.querySelector('#loginErrorModal [data-close-login-error]')?.addEventListener('click', closeLoginErrorPopup);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeLoginErrorPopup();
  });

  loginForm.addEventListener('submit', handleLoginSubmit);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeLogin);
} else {
  initializeLogin();
}
