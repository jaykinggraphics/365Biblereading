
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

function isAndroidAppRuntime() {
  if (typeof window !== 'undefined' && window.DailyWordAndroid) return true;
  try {
    if (
      typeof window !== 'undefined' &&
      window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform()
    ) {
      return true;
    }
    if (
      typeof window !== 'undefined' &&
      window.Capacitor &&
      typeof window.Capacitor.getPlatform === 'function' &&
      window.Capacitor.getPlatform() !== 'web'
    ) {
      return true;
    }
  } catch (_) {}
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  return /;\s*wv\)/i.test(ua);
}

function syncCaptchaVisibility() {
  const section = document.getElementById('captchaSection');
  const input = document.getElementById('captchaInput');
  const androidApp = isAndroidAppRuntime();
  if (section) {
    section.hidden = androidApp;
    section.style.display = androidApp ? 'none' : '';
  }
  if (input) {
    input.required = !androidApp;
    input.disabled = androidApp;
  }
  return androidApp;
}

function initializeCaptcha() {
  const refreshButton = document.getElementById('refreshCaptcha');
  const androidApp = syncCaptchaVisibility();
  if (!androidApp) {
    generateCaptcha();
  }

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

  const androidApp = syncCaptchaVisibility();

  if (
    !identifierInput ||
    !passwordInput ||
    (!androidApp && !captchaInput) ||
    !submitButton
  ) {
    return;
  }

  const identifier = identifierInput.value.trim();
  const password = passwordInput.value;
  const enteredCaptcha = captchaInput ? captchaInput.value.trim().toUpperCase() : '';

  if (!identifier || !password) {
    showMessage('Please enter your username or email and password.');
    return;
  }

  // Proceed cleanly to authentication; browser password manager handles credential saving.

  // CAPTCHA VALIDATION (website browsers only; bypassed inside Android app)
  if (!androidApp && enteredCaptcha !== captchaCode) {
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

    // Save credentials for one-tap autofill of both fields (browser PasswordCredential + Android APK Keystore bridge).
    const displayName =
      session.user.user_metadata?.first_name ||
      session.user.email ||
      identifier;
    await storeCredentialForAutofill(
      identifier,
      password,
      displayName,
      isEmail(identifier) ? identifier : (session.user.email || identifier)
    );

    // Reset idle timeout after successful login.
    const now = String(Date.now());
    localStorage.setItem(IDLE_KEY, now);
    localStorage.setItem('dailyword_last_activity_v1', now);

    // Keep biometric refresh token synced if user already activated fingerprint login in Settings.
    const biometricBridge = getAndroidBiometricBridge();
    if (biometricBridge && biometricBridge.hasBiometricLogin()) {
      try { biometricBridge.updateBiometricRefreshToken(session.refresh_token); } catch (_) {}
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

    // Generate a fresh CAPTCHA after an unsuccessful web login.
    if (!syncCaptchaVisibility()) {
      generateCaptcha();
    }

    submitButton.disabled = false;
    submitButton.textContent = 'Log in';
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

async function storeCredentialForAutofill(typedIdentifier, password, displayName, emailFallback) {
  const cleanTyped = String(typedIdentifier || '').trim();
  const rawPassword = String(password || '');
  const bridge = typeof window !== 'undefined' ? window.DailyWordAndroid : null;
  if (bridge && typeof bridge.saveAutofillLogin === 'function' && cleanTyped && rawPassword) {
    try {
      const label = emailFallback && emailFallback !== cleanTyped
        ? String(emailFallback)
        : String(displayName || cleanTyped);
      bridge.saveAutofillLogin(cleanTyped, rawPassword, label);
    } catch (_) {}
  }

  const credId = String(emailFallback || cleanTyped || '').trim();
  if (
    !credId ||
    !rawPassword ||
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
      id: credId,
      password: rawPassword,
      name: String(displayName || credId).trim()
    });
    await navigator.credentials.store(credential);
  } catch (_) {}
}

function getAndroidAutofillAccounts() {
  const bridge = typeof window !== 'undefined' ? window.DailyWordAndroid : null;
  if (!bridge || typeof bridge.getAutofillLogins !== 'function') return [];
  try {
    const raw = bridge.getAutofillLogins();
    const parsed = typeof raw === 'string' && raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter(item => item && typeof item.identifier === 'string' && item.identifier && typeof item.password === 'string' && item.password)
      : [];
  } catch (_) {
    return [];
  }
}

function initializeEmailSuggestions() {
  const identifierInput = document.getElementById('authIdentifier');
  const passwordInput = document.getElementById('authPassword');
  const suggestBox = document.getElementById('dwAndroidAutofillBox');
  if (!identifierInput) return;

  try { localStorage.removeItem(REMEMBERED_ACCOUNTS_KEY); } catch (_) {}

  function hideSuggestBox() {
    if (suggestBox) {
      suggestBox.hidden = true;
      suggestBox.innerHTML = '';
    }
  }

  function renderAndroidAutofillBox() {
    if (!suggestBox) return false;
    const accounts = getAndroidAutofillAccounts();
    if (!accounts.length) {
      hideSuggestBox();
      return false;
    }

    suggestBox.innerHTML = '';

    const labelEl = document.createElement('div');
    labelEl.className = 'dw-email-suggest-label';
    labelEl.textContent = 'Saved accounts — tap to autofill';
    suggestBox.appendChild(labelEl);

    const listEl = document.createElement('div');
    listEl.className = 'dw-email-suggest-list';

    accounts.forEach(acc => {
      const row = document.createElement('div');
      row.className = 'dw-autofill-row';

      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'dw-autofill-pick';

      const idSpan = document.createElement('span');
      idSpan.className = 'dw-autofill-id';
      idSpan.textContent = acc.identifier;

      const subSpan = document.createElement('span');
      subSpan.className = 'dw-autofill-sub';
      subSpan.textContent = acc.label && acc.label !== acc.identifier
        ? `${acc.label} • Tap to fill login & password`
        : 'Tap to fill username/email & password';

      pickBtn.appendChild(idSpan);
      pickBtn.appendChild(subSpan);
      pickBtn.addEventListener('click', () => {
        identifierInput.value = acc.identifier;
        identifierInput.dispatchEvent(new Event('input', { bubbles: true }));
        identifierInput.dispatchEvent(new Event('change', { bubbles: true }));
        if (passwordInput) {
          passwordInput.value = acc.password;
          passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
          passwordInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
        hideSuggestBox();
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'dw-autofill-remove';
      removeBtn.setAttribute('aria-label', `Remove saved account ${acc.identifier}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', event => {
        event.stopPropagation();
        const bridge = window.DailyWordAndroid;
        if (bridge && typeof bridge.removeAutofillLogin === 'function') {
          try { bridge.removeAutofillLogin(acc.identifier); } catch (_) {}
        }
        renderAndroidAutofillBox();
      });

      row.appendChild(pickBtn);
      row.appendChild(removeBtn);
      listEl.appendChild(row);
    });

    suggestBox.appendChild(listEl);
    suggestBox.hidden = false;
    return true;
  }

  let hasRequestedCredentialApi = false;

  async function tryBrowserCredentialSuggestion() {
    if (renderAndroidAutofillBox()) return;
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
          identifierInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (passwordInput && !passwordInput.value && typeof cred.password === 'string' && cred.password) {
          passwordInput.value = cred.password;
          passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
          passwordInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    } catch (_) {}
  }

  identifierInput.addEventListener('focus', () => {
    tryBrowserCredentialSuggestion();
  });

  identifierInput.addEventListener('click', () => {
    renderAndroidAutofillBox();
  });

  document.addEventListener('pointerdown', event => {
    if (!suggestBox || suggestBox.hidden) return;
    const target = event.target;
    if (target === identifierInput || suggestBox.contains(target)) return;
    hideSuggestBox();
  });

  identifierInput.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      hideSuggestBox();
      return;
    }
    if (event.key === 'Enter' && identifierInput.value.trim() && passwordInput && !passwordInput.value) {
      event.preventDefault();
      hideSuggestBox();
      passwordInput.focus();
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
    const rawMsg = String(error?.message || '');
    const isNetworkErr = /network|failed to fetch|timeout|offline/i.test(rawMsg);
    if (!isNetworkErr) {
      try { bridge.clearBiometricLogin(); } catch (_) {}
    }
    showLoginErrorPopup(
      isNetworkErr
        ? 'Unable to verify your fingerprint sign-in due to a connection issue. Please try again.'
        : 'Saved fingerprint login expired or was reset. Please sign in with your password and reactivate fingerprint in Profile Settings.'
    );
    if (biometricButton) {
      biometricButton.disabled = false;
      const span = biometricButton.querySelector('span');
      if (span) span.textContent = 'Sign in with fingerprint';
      else biometricButton.textContent = 'Sign in with fingerprint';
      if (!isNetworkErr) {
        biometricButton.hidden = true;
      }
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
    biometricButton.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/>' +
      '<path d="M14 13.12c0 2.38 0 6.38-1 8.88"/>' +
      '<path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/>' +
      '<path d="M2 12a10 10 0 0 1 18-6"/>' +
      '<path d="M2 16h.01"/>' +
      '<path d="M21.8 16c.2-2 .131-5.354 0-6"/>' +
      '<path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/>' +
      '<path d="M8.65 22c.21-.66.45-1.32.57-2"/>' +
      '<path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>' +
      '</svg>' +
      '<span>Sign in with fingerprint</span>';
    biometricButton.style.marginTop = '12px';
    biometricButton.style.background = 'transparent';
    biometricButton.style.color = 'var(--blue, #71340f)';
    biometricButton.style.border = '1px solid currentColor';
    submitButton.insertAdjacentElement('afterend', biometricButton);
  }
  const hasSaved = Boolean(bridge.hasBiometricLogin());
  biometricButton.hidden = !hasSaved;

  let tipEl = document.getElementById('androidBiometricTip');
  if (!hasSaved) {
    if (!tipEl) {
      tipEl = document.createElement('p');
      tipEl.id = 'androidBiometricTip';
      tipEl.style.margin = '12px 0 0';
      tipEl.style.fontSize = '12px';
      tipEl.style.lineHeight = '1.5';
      tipEl.style.textAlign = 'center';
      tipEl.style.color = 'var(--muted, #74675b)';
      tipEl.textContent = 'You can activate Fingerprint Login in My Profile → Settings after signing in.';
      biometricButton.insertAdjacentElement('afterend', tipEl);
    }
    tipEl.hidden = false;
  } else if (tipEl) {
    tipEl.hidden = true;
  }

  biometricButton.addEventListener('click', () => {
    biometricButton.disabled = true;
    const span = biometricButton.querySelector('span');
    if (span) span.textContent = 'Waiting for fingerprint...';
    if (!bridge.authenticateBiometricLogin()) {
      biometricButton.disabled = false;
      if (span) span.textContent = 'Sign in with fingerprint';
      showMessage('Fingerprint login is not activated yet. Sign in and turn it on in Profile Settings.');
    }
  });
  window.addEventListener('dw:android-biometric-token', handleAndroidBiometricToken);
  window.addEventListener('dw:android-biometric-error', event => {
    const message = String(event?.detail?.message || '');
    const button = document.getElementById('androidBiometricLogin');
    if (button) {
      button.disabled = false;
      const span = button.querySelector('span');
      if (span) span.textContent = 'Sign in with fingerprint';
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
