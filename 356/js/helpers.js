
/* =========================================================
   DAILY WORD — SHARED HELPER FUNCTIONS
   File: js/helpers.js
   ========================================================= */

import {
  PLAN_YEAR,
  chapterAt,
  getLagosDate,
  getPlanDayNumber,
  getTodayStudyTarget,
  isTestAccess
} from './bible/reading-plan.js';


/* =========================================================
   HTML TEXT ESCAPING
   ========================================================= */

export function escapeHTML(value) {

  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

}


/* =========================================================
   HTML ATTRIBUTE ESCAPING
   ========================================================= */

export function escapeAttribute(value) {

  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

}


/* =========================================================
   TOAST NOTIFICATIONS
   Preserves the existing Daily Word notification style.
   ========================================================= */

export function toast(message) {

  const el = document.createElement('div');

  el.className = 'toast';
  el.textContent = message;

  document.body.appendChild(el);

  setTimeout(() => {
    el.classList.add('visible');
  }, 20);

  setTimeout(() => {

    el.classList.remove('visible');

    setTimeout(() => {
      el.remove();
    }, 300);

  }, 3200);

}


/* =========================================================
   GLOBAL MESSAGE PREVIEW
   Preserves the existing previewMessage function.
   ========================================================= */

window.previewMessage = message => toast(message);


/* =========================================================
   FRIENDLY AUTHENTICATION ERROR MESSAGES
   Preserves the existing error messages.
   ========================================================= */

export function friendlyAuthError(error) {

  const message = (error?.message || '').toLowerCase();

  if (message.includes('invalid login credentials')) {
    return 'The email address or password is incorrect.';
  }

  if (message.includes('user already registered')) {
    return 'An account with this email address already exists.';
  }

  if (message.includes('password should be at least')) {
    return 'Your password must contain at least 6 characters.';
  }

  if (
    message.includes('username') ||
    message.includes('duplicate key')
  ) {
    return 'This username may already be taken. Please choose another one.';
  }

  if (message.includes('email not confirmed')) {
    return 'Please verify your email address using the six-digit code we sent you.';
  }

  if (
    message.includes('token has expired') ||
    message.includes('otp expired')
  ) {
    return 'This verification code has expired. Request a new code and try again.';
  }

  if (
    message.includes('invalid') &&
    message.includes('otp')
  ) {
    return 'The verification code is incorrect. Check the code and try again.';
  }

  if (message.includes('network')) {
    return 'A network error occurred. Check your internet connection and try again.';
  }

  return error?.message || 'Something went wrong. Please try again.';

}

export function readPageCache(namespace, scope = 'public') {
  try {
    const raw = localStorage.getItem(`dw-cache:${namespace}:${scope}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function writePageCache(namespace, scope = 'public', data) {
  try {
    localStorage.setItem(
      `dw-cache:${namespace}:${scope}`,
      JSON.stringify({ savedAt: Date.now(), data })
    );
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

export function removePageCache(namespace, scope = 'public') {
  try {
    localStorage.removeItem(`dw-cache:${namespace}:${scope}`);
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

let memberLogosPreloaded = false;
export function preloadThemeLogos(prefix = '../') {
  if (memberLogosPreloaded) return;
  memberLogosPreloaded = true;
  [`${prefix}assets/logo1.png`, `${prefix}assets/logo2.png`].forEach(src => {
    const img = new Image();
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  });
}

export function syncThemeLogos(theme = document.documentElement.dataset.theme || 'light') {
  document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
  preloadThemeLogos('../');
  const logoSrc = theme === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
  document.querySelectorAll('[data-theme-logo]').forEach(img => {
    if (img.dataset.themeLogo === 'light' || img.dataset.themeLogo === 'dark') return;
    if (img.getAttribute('src') !== logoSrc) {
      img.src = logoSrc;
    }
  });
  document.documentElement.classList.remove('dw-logo-pending');
}

function readCachedAuthEmail() {
  try {
    const raw = localStorage.getItem('sb-rziqsnbvitjjhxqofvrb-auth-token');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    const session = parsed?.currentSession || parsed?.session || parsed;
    const storedLast = Math.max(
      Number(localStorage.getItem('dw-last-activity') || 0),
      Number(localStorage.getItem('dailyword_last_activity_v1') || 0)
    );
    const signedInAt = Date.parse(session?.user?.last_sign_in_at || '') || 0;
    const effectiveLast = storedLast || signedInAt;
    if (!effectiveLast || Date.now() - effectiveLast >= 2 * 60 * 60 * 1000) {
      return '';
    }
    return String(session?.user?.email || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

export function syncQuickActionsTodayStudy(userEmail = '') {
  const menu = document.getElementById('quickActionsMenu');
  if (!menu) return;

  const studyLink = menu.querySelector(
    'a[data-quick-action="today-study"], a[href^="day.html"]'
  );
  if (!studyLink) return;
  studyLink.dataset.quickAction = 'today-study';

  const resolvedEmail = String(userEmail || readCachedAuthEmail() || '').trim().toLowerCase();
  const tester = isTestAccess(resolvedEmail);
  const today = getLagosDate();
  const isLocked = today.year < PLAN_YEAR && !tester;
  const target = getTodayStudyTarget();
  const dayNumber = getPlanDayNumber(PLAN_YEAR, target.m + 1, target.d);
  const chapter = chapterAt(dayNumber);
  const subtitle = studyLink.querySelector('small');

  if (isLocked) {
    studyLink.setAttribute('href', 'day.html');
    studyLink.classList.add('is-locked');
    studyLink.setAttribute('aria-disabled', 'true');
    studyLink.dataset.locked = 'true';
    if (subtitle) {
      subtitle.textContent = 'Locked · Opens January 1, 2027';
    }
  } else {
    studyLink.setAttribute('href', `day.html?m=${target.m}&d=${target.d}`);
    studyLink.classList.remove('is-locked');
    studyLink.removeAttribute('aria-disabled');
    delete studyLink.dataset.locked;
    if (subtitle) {
      subtitle.textContent = today.year >= PLAN_YEAR
        ? `Today’s reading · ${chapter}`
        : `Preview reading · ${chapter}`;
    }
  }

  if (!studyLink.dataset.lockHandlerBound) {
    studyLink.dataset.lockHandlerBound = 'true';
    studyLink.addEventListener('click', event => {
      if (studyLink.dataset.locked === 'true') {
        event.preventDefault();
        toast('Today’s study is locked until January 1, 2027.');
      }
    });
  }
}

export function markPageHydrated(userEmail = '') {
  syncThemeLogos();
  syncQuickActionsTodayStudy(userEmail);
  document.documentElement.classList.remove('dw-hydrating', 'dw-logo-pending');
}


