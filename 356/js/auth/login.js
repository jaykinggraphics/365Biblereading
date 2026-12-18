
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

  // Remember valid email or username typed on the login page right away so users don't retype every time.
  if (isEmail(identifier) || identifier.length >= 3) {
    saveRememberedAccount(identifier);
    syncSavedAccountsDatalist();
  }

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

    // Save remembered email/username for quick suggestion next visit and ask OS/browser to save password.
    saveRememberedAccount(identifier, session.user.email);
    if (!isEmail(identifier) && session.user.email) {
      saveRememberedAccount(session.user.email, session.user.email);
    }
    syncSavedAccountsDatalist();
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

function seedRememberedAccountsFromStorage() {
  const existing = readRememberedAccounts();
  if (existing.length > 0) return existing;

  const seeded = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !/^sb-[a-z0-9-]+-auth-token$/i.test(key)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const user = parsed?.user || parsed?.currentSession?.user;
      const email = String(user?.email || '').trim().toLowerCase();
      const username = String(user?.user_metadata?.username || '').trim();
      if (email) {
        seeded.push({ identifier: email, email, lastUsedAt: Date.now() });
      }
      if (username && username.toLowerCase() !== email) {
        seeded.push({ identifier: username, email: email || username, lastUsedAt: Date.now() - 1 });
      }
    }
  } catch (_) {}

  if (seeded.length) {
    try {
      localStorage.setItem(REMEMBERED_ACCOUNTS_KEY, JSON.stringify(seeded.slice(0, 6)));
    } catch (_) {}
  }
  return seeded.slice(0, 6);
}

function readRememberedAccounts() {
  try {
    const raw = localStorage.getItem(REMEMBERED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(item => item && typeof item.identifier === 'string' && item.identifier.trim())
      .slice(0, 6);
  } catch (_) {
    return [];
  }
}

function saveRememberedAccount(identifier, email) {
  const cleanId = String(identifier || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const preferred = isEmail(cleanId) ? cleanId.toLowerCase() : (cleanId || cleanEmail);
  if (!preferred) return;

  const existing = readRememberedAccounts().filter(
    item => item.identifier.toLowerCase() !== preferred.toLowerCase()
  );
  const updated = [
    {
      identifier: preferred,
      email: cleanEmail || (isEmail(preferred) ? preferred : ''),
      lastUsedAt: Date.now()
    },
    ...existing
  ].slice(0, 6);

  try {
    localStorage.setItem(REMEMBERED_ACCOUNTS_KEY, JSON.stringify(updated));
  } catch (_) {}
}

function syncSavedAccountsDatalist() {
  const datalist = document.getElementById('dwSavedAccountsList');
  if (!datalist) return;
  const accounts = readRememberedAccounts();
  const values = [];
  const seen = new Set();
  accounts.forEach(acc => {
    [acc.identifier, acc.email].forEach(val => {
      const clean = String(val || '').trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      values.push(clean);
    });
  });

  datalist.innerHTML = '';
  values.forEach(val => {
    const option = document.createElement('option');
    option.value = val;
    datalist.appendChild(option);
  });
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

  seedRememberedAccountsFromStorage();
  syncSavedAccountsDatalist();

  let hasRequestedCredentialApi = false;
  let currentMatches = [];
  let activeIndex = -1;

  function updateChipHighlight() {
    const chips = list.querySelectorAll('.dw-email-suggest-chip');
    chips.forEach((chip, index) => {
      const isActive = index === activeIndex;
      chip.classList.toggle('is-active', isActive);
      chip.setAttribute('aria-selected', String(isActive));
    });
    if (activeIndex >= 0 && chips[activeIndex]?.id) {
      identifierInput.setAttribute('aria-activedescendant', chips[activeIndex].id);
    } else {
      identifierInput.removeAttribute('aria-activedescendant');
    }
  }

  function applySuggestion(value) {
    identifierInput.value = value;
    identifierInput.dispatchEvent(new Event('input', { bubbles: true }));
    identifierInput.dispatchEvent(new Event('change', { bubbles: true }));
    box.hidden = true;
    activeIndex = -1;
    currentMatches = [];
    identifierInput.removeAttribute('aria-activedescendant');
    if (passwordInput && !passwordInput.value) {
      passwordInput.focus();
    }
  }

  function renderChips() {
    const accounts = readRememberedAccounts();
    syncSavedAccountsDatalist();
    const query = identifierInput.value.trim().toLowerCase();
    const matching = accounts.filter(acc => {
      if (!query) return true;
      if (acc.identifier.toLowerCase() === query) return false;
      return (
        acc.identifier.toLowerCase().includes(query) ||
        (acc.email && acc.email.toLowerCase().includes(query))
      );
    });

    currentMatches = matching;
    activeIndex = query && matching.length === 1 ? 0 : -1;
    list.innerHTML = '';

    if (!matching.length) {
      box.hidden = true;
      identifierInput.removeAttribute('aria-activedescendant');
      return;
    }

    matching.forEach((acc, index) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.id = `dw-email-suggest-opt-${index}`;
      chip.className = 'dw-email-suggest-chip';
      chip.setAttribute('role', 'option');
      chip.setAttribute('aria-selected', String(index === activeIndex));
      chip.textContent = acc.identifier;
      chip.addEventListener('mousedown', event => {
        event.preventDefault();
      });
      chip.addEventListener('click', () => {
        applySuggestion(acc.identifier);
      });
      list.appendChild(chip);
    });

    box.hidden = false;
    updateChipHighlight();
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
        saveRememberedAccount(cred.id, isEmail(cred.id) ? cred.id : '');
        syncSavedAccountsDatalist();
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
  identifierInput.addEventListener('change', () => {
    const val = identifierInput.value.trim();
    if (isEmail(val)) {
      saveRememberedAccount(val, val);
      syncSavedAccountsDatalist();
    }
  });
  identifierInput.addEventListener('blur', () => {
    const val = identifierInput.value.trim();
    if (isEmail(val)) {
      saveRememberedAccount(val, val);
      syncSavedAccountsDatalist();
    }
    window.setTimeout(() => {
      if (document.activeElement !== identifierInput && !box.contains(document.activeElement)) {
        box.hidden = true;
        activeIndex = -1;
      }
    }, 120);
  });
  identifierInput.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') {
      if (box.hidden) {
        renderChips();
      }
      if (!box.hidden && currentMatches.length) {
        event.preventDefault();
        activeIndex = (activeIndex + 1) % currentMatches.length;
        updateChipHighlight();
      }
      return;
    }

    if (event.key === 'ArrowUp' && !box.hidden && currentMatches.length) {
      event.preventDefault();
      activeIndex = activeIndex <= 0 ? currentMatches.length - 1 : activeIndex - 1;
      updateChipHighlight();
      return;
    }

    if (event.key === 'Escape' && !box.hidden) {
      event.preventDefault();
      box.hidden = true;
      activeIndex = -1;
      identifierInput.removeAttribute('aria-activedescendant');
      return;
    }

    if (event.key === 'Tab' && !event.shiftKey && !box.hidden && currentMatches.length) {
      const hasTyped = identifierInput.value.trim().length > 0;
      const picked = activeIndex >= 0 ? currentMatches[activeIndex] : (hasTyped ? currentMatches[0] : null);
      if (picked) {
        event.preventDefault();
        applySuggestion(picked.identifier);
      }
      return;
    }

    if (event.key === 'Enter') {
      if (!box.hidden && activeIndex >= 0 && currentMatches[activeIndex]) {
        event.preventDefault();
        applySuggestion(currentMatches[activeIndex].identifier);
        return;
      }
      // On mobile/desktop keyboard "Next"/"Enter" while password is still empty, move focus to password cleanly.
      if (identifierInput.value.trim() && passwordInput && !passwordInput.value) {
        event.preventDefault();
        box.hidden = true;
        passwordInput.focus();
      }
    }
  });

  document.addEventListener('click', event => {
    if (!box.hidden && !box.contains(event.target) && event.target !== identifierInput) {
      box.hidden = true;
      activeIndex = -1;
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
