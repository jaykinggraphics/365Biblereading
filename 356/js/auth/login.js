
import { getSupabase } from '../supabase.js';
import { friendlyAuthError } from '../helpers.js';

const IDLE_KEY = 'dw-last-activity';
const REMEMBERED_ACCOUNTS_KEY = 'dw_remembered_accounts_v1';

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
    if (eyeIcon) eyeIcon.innerHTML = isPassword ? "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m3 3 18 18\"/><path d=\"M10.6 10.6a2 2 0 0 0 2.8 2.8\"/><path d=\"M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a14.7 14.7 0 0 1-3.1 3.9\"/><path d=\"M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10.8 10.8 0 0 0 4.1-.8\"/></svg>" : "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>";toggleButton.setAttribute(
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

    if (!session?.user || !session.access_token || !session.refresh_token) {
      throw new Error('Login could not be completed. Please try again.');
    }

    const LAUNCH_TIMESTAMP_MS = Date.parse('2027-01-01T00:00:00+01:00');
    const TEST_ACCESS_EMAIL = 'joshuaiyanu249@gmail.com';
    const signedInEmail = String(session.user.email || '').trim().toLowerCase();
    if (Date.now() < LAUNCH_TIMESTAMP_MS && signedInEmail !== TEST_ACCESS_EMAIL) {
      try {
        await sb.auth.signOut({ scope: 'local' });
      } catch (_) {}
      localStorage.removeItem(IDLE_KEY);
      localStorage.removeItem('dailyword_last_activity_v1');
      throw new Error('Daily Word launches on January 1, 2027 at 12:00 AM. Only the testing account can sign in before launch.');
    }

    // Confirm the newly authenticated session is persisted before navigating.
    let { data: persistedSession, error: persistedSessionError } =
      await sb.auth.getSession();

    if (persistedSessionError) throw persistedSessionError;

    if (persistedSession?.session?.user?.id !== session.user.id) {
      const { error: restoreError } = await sb.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token
      });

      if (restoreError) throw restoreError;

      const confirmation = await sb.auth.getSession();
      if (confirmation.error) throw confirmation.error;
      persistedSession = confirmation.data;
    }

    if (persistedSession?.session?.user?.id !== session.user.id) {
      throw new Error('Your login session could not be saved. Please try logging in again.');
    }

    // Save remembered email/username for quick suggestion next visit and ask OS/browser to save password.
    saveRememberedAccount(identifier, session.user.email);
    const displayName =
      session.user.user_metadata?.first_name ||
      session.user.email ||
      identifier;
    await storeCredentialForAutofill(
      isEmail(identifier) ? identifier : (session.user.email || identifier),
      password,
      displayName
    );

    // Reset idle timeout after successful login.
    const now = String(Date.now());
    localStorage.setItem(IDLE_KEY, now);
    localStorage.setItem('dailyword_last_activity_v1', now);

    // Offer biometric sign-in only inside the native Android app.
    const biometricBridge = getAndroidBiometricBridge();
    if (biometricBridge && biometricBridge.hasBiometricLogin()) {
      try { biometricBridge.updateBiometricRefreshToken(session.refresh_token); } catch (_) {}
    }
    if (biometricBridge && !biometricBridge.hasBiometricLogin()) {
      const enableBiometrics = window.confirm(
        'Would you like to enable fingerprint login on this Android app? You can still use your password at any time.'
      );
      if (enableBiometrics) {
        const onEnabled = () => {
          window.removeEventListener('dw:android-biometric-error', onSetupError);
          showLoginSuccessAndRedirect(submitButton);
        };
        const onSetupError = event => {
          window.removeEventListener('dw:android-biometric-enabled', onEnabled);
          const message = String(event?.detail?.message || '');
          if (message && !/cancel/i.test(message)) showMessage(message);
          showLoginSuccessAndRedirect(submitButton);
        };
        window.addEventListener('dw:android-biometric-enabled', onEnabled, { once: true });
        window.addEventListener('dw:android-biometric-error', onSetupError, { once: true });
        if (biometricBridge.enableBiometricLogin(session.refresh_token)) {
          submitButton.textContent = 'Confirm your fingerprint...';
          return;
        }
        window.removeEventListener('dw:android-biometric-enabled', onEnabled);
        window.removeEventListener('dw:android-biometric-error', onSetupError);
      }
    }
    showLoginSuccessAndRedirect(submitButton);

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


let loginLogosPreloaded = false;
function applyLoginTheme() {
  const theme = localStorage.getItem('dw-theme') || 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
  if (!loginLogosPreloaded) {
    loginLogosPreloaded = true;
    ['../assets/logo1.png', '../assets/logo2.png'].forEach(src => {
      const img = new Image();
      img.src = src;
      if (typeof img.decode === 'function') img.decode().catch(() => {});
    });
  }
  document.querySelectorAll('[data-theme-logo]').forEach(img => {
    if (img.dataset.themeLogo === 'light' || img.dataset.themeLogo === 'dark') return;
    img.src = theme === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
  });
}

function readRememberedAccounts() {
  try {
    const raw = localStorage.getItem(REMEMBERED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(item => item && typeof item.identifier === 'string' && item.identifier.trim())
      .slice(0, 5);
  } catch (_) {
    return [];
  }
}

function saveRememberedAccount(identifier, email) {
  const cleanId = String(identifier || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const preferred = isEmail(cleanId) ? cleanId.toLowerCase() : (cleanEmail || cleanId);
  if (!preferred) return;

  const existing = readRememberedAccounts().filter(
    item => item.identifier.toLowerCase() !== preferred.toLowerCase()
  );
  const updated = [
    {
      identifier: preferred,
      email: cleanEmail || preferred,
      lastUsedAt: Date.now()
    },
    ...existing
  ].slice(0, 5);

  try {
    localStorage.setItem(REMEMBERED_ACCOUNTS_KEY, JSON.stringify(updated));
  } catch (_) {}
}

async function storeCredentialForAutofill(idValue, password, displayName) {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.credentials ||
    typeof navigator.credentials.store !== 'function' ||
    typeof window.PasswordCredential !== 'function'
  ) {
    return;
  }

  try {
    const credential = new window.PasswordCredential({
      id: String(idValue || '').trim(),
      password: String(password || ''),
      name: String(displayName || idValue || '').trim()
    });
    await navigator.credentials.store(credential);
  } catch (_) {}
}

function initializeEmailSuggestions() {
  const identifierInput = document.getElementById('authIdentifier');
  const passwordInput = document.getElementById('authPassword');
  const box = document.getElementById('dwEmailSuggestBox');
  const list = document.getElementById('dwEmailSuggestList');
  if (!identifierInput || !box || !list) return;

  let hasRequestedCredentialApi = false;

  function renderChips() {
    const accounts = readRememberedAccounts();
    const query = identifierInput.value.trim().toLowerCase();
    const matching = accounts.filter(acc => {
      if (!query) return true;
      return (
        acc.identifier.toLowerCase().includes(query) ||
        (acc.email && acc.email.toLowerCase().includes(query))
      );
    });

    list.innerHTML = '';
    if (!matching.length) {
      box.hidden = true;
      return;
    }

    matching.forEach(acc => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'dw-email-suggest-chip';
      chip.setAttribute('role', 'option');
      chip.textContent = acc.identifier;
      chip.addEventListener('mousedown', event => {
        event.preventDefault();
      });
      chip.addEventListener('click', () => {
        identifierInput.value = acc.identifier;
        identifierInput.dispatchEvent(new Event('input', { bubbles: true }));
        identifierInput.dispatchEvent(new Event('change', { bubbles: true }));
        box.hidden = true;
        if (passwordInput && !passwordInput.value) {
          passwordInput.focus();
        }
      });
      list.appendChild(chip);
    });

    box.hidden = false;
  }

  async function tryBrowserCredentialSuggestion() {
    if (hasRequestedCredentialApi) return;
    hasRequestedCredentialApi = true;
    if (
      typeof window === 'undefined' ||
      typeof navigator === 'undefined' ||
      !navigator.credentials ||
      typeof navigator.credentials.get !== 'function' ||
      typeof window.PasswordCredential !== 'function'
    ) {
      return;
    }

    try {
      const cred = await navigator.credentials.get({
        password: true,
        mediation: 'optional'
      });
      if (cred && cred.id) {
        if (!identifierInput.value.trim()) {
          identifierInput.value = cred.id;
          identifierInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (passwordInput && !passwordInput.value && typeof cred.password === 'string' && cred.password) {
          passwordInput.value = cred.password;
          passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        box.hidden = true;
      }
    } catch (_) {}
  }

  identifierInput.addEventListener('focus', () => {
    renderChips();
    tryBrowserCredentialSuggestion();
  });
  identifierInput.addEventListener('click', () => {
    renderChips();
  });
  identifierInput.addEventListener('input', () => {
    if (document.activeElement === identifierInput) {
      renderChips();
    }
  });
  document.addEventListener('click', event => {
    if (!box.hidden && !box.contains(event.target) && event.target !== identifierInput) {
      box.hidden = true;
    }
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


function getAndroidBiometricBridge() {
  const bridge = window.DailyWordAndroid;
  if (!bridge || typeof bridge.isBiometricAvailable !== 'function') return null;
  try { return bridge.isBiometricAvailable() ? bridge : null; } catch (_) { return null; }
}

function showLoginSuccessAndRedirect(submitButton) {
  const successModal = document.getElementById('loginSuccessModal');
  if (successModal) {
    successModal.hidden = false;
    successModal.style.display = 'flex';
  }
  if (submitButton) submitButton.textContent = 'Success!';
  window.setTimeout(() => {
    const requestedDestination = new URLSearchParams(window.location.search).get('next');
    const destination = requestedDestination === 'community'
      ? '../pages/community.html'
      : '../pages/dashboard.html';
    window.location.replace(destination);
  }, 1200);
}

async function handleAndroidBiometricToken(event) {
  const refreshToken = event?.detail?.refreshToken;
  const bridge = window.DailyWordAndroid;
  if (!refreshToken || !bridge) return;
  const biometricButton = document.getElementById('androidBiometricLogin');
  if (biometricButton) {
    biometricButton.disabled = true;
    biometricButton.textContent = 'Signing in...';
  }
  try {
    const sb = await getSupabase();
    const { data, error } = await sb.auth.refreshSession({ refresh_token: refreshToken });
    if (error) throw error;
    const session = data?.session;
    if (!session?.user || !session.access_token || !session.refresh_token) {
      throw new Error('Your saved biometric login has expired. Please sign in with your password.');
    }
    const LAUNCH_TIMESTAMP_MS = Date.parse('2027-01-01T00:00:00+01:00');
    const TEST_ACCESS_EMAIL = 'joshuaiyanu249@gmail.com';
    const signedInEmail = String(session.user.email || '').trim().toLowerCase();
    if (Date.now() < LAUNCH_TIMESTAMP_MS && signedInEmail !== TEST_ACCESS_EMAIL) {
      await sb.auth.signOut({ scope: 'local' });
      bridge.clearBiometricLogin();
      throw new Error('Daily Word launches on January 1, 2027 at 12:00 AM. Only the testing account can sign in before launch.');
    }
    const now = String(Date.now());
    localStorage.setItem(IDLE_KEY, now);
    localStorage.setItem('dailyword_last_activity_v1', now);
    try { bridge.updateBiometricRefreshToken(session.refresh_token); } catch (_) {}
    showLoginSuccessAndRedirect(biometricButton);
  } catch (error) {
    try { bridge.clearBiometricLogin(); } catch (_) {}
    showLoginErrorPopup(error?.message || 'Fingerprint login could not be completed. Please use your password.');
    if (biometricButton) {
      biometricButton.disabled = false;
      biometricButton.textContent = 'Sign in with fingerprint';
    }
  }
}

function initializeAndroidBiometricLogin() {
  const bridge = getAndroidBiometricBridge();
  if (!bridge) return;
  const submitButton = document.getElementById('authSubmit');
  if (!submitButton) return;
  let biometricButton = document.getElementById('androidBiometricLogin');
  if (!biometricButton) {
    biometricButton = document.createElement('button');
    biometricButton.id = 'androidBiometricLogin';
    biometricButton.type = 'button';
    biometricButton.className = 'primary-btn full-btn';
    biometricButton.textContent = 'Sign in with fingerprint';
    biometricButton.style.marginTop = '12px';
    biometricButton.style.background = 'transparent';
    biometricButton.style.color = 'var(--blue, #71340f)';
    biometricButton.style.border = '1px solid currentColor';
    submitButton.insertAdjacentElement('afterend', biometricButton);
  }
  biometricButton.hidden = !bridge.hasBiometricLogin();
  biometricButton.addEventListener('click', () => {
    biometricButton.disabled = true;
    biometricButton.textContent = 'Waiting for fingerprint...';
    if (!bridge.authenticateBiometricLogin()) {
      biometricButton.disabled = false;
      biometricButton.textContent = 'Sign in with fingerprint';
      showMessage('Fingerprint login is not ready on this device. Please use your password.');
    }
  });
  window.addEventListener('dw:android-biometric-token', handleAndroidBiometricToken);
  window.addEventListener('dw:android-biometric-error', event => {
    const message = String(event?.detail?.message || '');
    const button = document.getElementById('androidBiometricLogin');
    if (button) {
      button.disabled = false;
      button.textContent = 'Sign in with fingerprint';
    }
    if (message && !/cancel/i.test(message)) showMessage(message);
  });
}

function initializeLogin() {
  const loginForm = document.getElementById('authForm');

  if (!loginForm) {
    console.error('Login form not found.');
    return;
  }

  initializeLoginTheme();
  initializeEmailSuggestions();
  initializePasswordToggle();
  initializeCaptcha();
  initializeAndroidBiometricLogin();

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
