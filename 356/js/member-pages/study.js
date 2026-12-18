
/* =========================================================
   DAILY WORD — DAILY STUDY
   File: js/features/daily-study.js

   Handles:
   - Daily chapter data
   - Chapter overview
   - Key verse
   - Study explanation
   - Six reflection questions
   - Private daily notes
   - Opening the Bible reader

   ========================================================= */

import {
  bibleRequest,
  responseArray,
  responseObject
} from '../bible/api.js';

import {
  BIBLE_TRANSLATIONS
} from '../bible/translations.js';

import {
  getSupabase,
  readCachedAuthSession
} from '../supabase.js';

import {
  escapeHTML,
  toast,
  friendlyAuthError,
  syncThemeLogos,
  syncQuickActionsTodayStudy,
  markPageHydrated
} from '../helpers.js';

import {
  MONTHS,
  PLAN_YEAR,
  getStudyDetails,
  getLagosDate,
  getTodayStudyTarget,
  isDayAvailable
} from '../bible/reading-plan.js';
import { initDailyStudy as initDailyStudyContent, getCurrentPassage as getContentPassage, getCurrentUser as getContentUser, refreshDailyStudy as refreshStudyContent } from '../features/daily-study.js?v=20261215-study-no-flash-1';


/* =========================================================
   STATE
   ========================================================= */

let currentPassage = null;
let currentUser = null;
let loadingStudy = false;


/* =========================================================
   READING PLAN DETAILS
   ========================================================= */

function getCurrentStudy() {
  const params = new URLSearchParams(window.location.search);
  let details;

  if (!params.has('m') && !params.has('d')) {
    const target = getTodayStudyTarget();
    details = getStudyDetails(`?m=${target.m}&d=${target.d}`);
  } else {
    // Use the exact month/day selected on the reading-plan page.
    details = getStudyDetails(window.location.search);
  }

  return {
    ...details,
    chapter: details.chapter || 'Genesis 1',
    studyDate: details.studyDate || ''
  };
}

/* =========================================================
   SUPABASE USER
   ========================================================= */

async function requireUser() {

  const sb = await getSupabase();

  const { data, error } = await sb.auth.getSession();

  if (error) throw error;

  const user = data?.session?.user || null;

  if (!user) {
    throw new Error('Please log in to continue.');
  }

  currentUser = user;

  return {
    sb,
    user
  };

}


/* =========================================================
   INITIALISE DAILY STUDY PAGE
   ========================================================= */

export function initDailyStudy() {
  if (!document.getElementById('dailyChapterOverview')) return;
  initDailyStudyContent();
}


/* =========================================================
   PUBLIC API
   ========================================================= */

export function getCurrentPassage() { return getContentPassage(); }
export function getCurrentUser() { return getContentUser(); }
export function refreshDailyStudy() { return refreshStudyContent(); }


/* PAGE HEADER, THEME, QUICK ACTIONS AND SESSION — kept with this page. */
function setupPageShell() {
  let theme = localStorage.getItem('dw-theme') || 'light';
  const toggle = document.getElementById('themeToggle');
  const applyTheme = value => {
    theme = value;
    document.documentElement.dataset.theme = value;
    localStorage.setItem('dw-theme', value);
    syncThemeLogos(value);
    toggle?.setAttribute('aria-label', value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    toggle?.setAttribute('aria-pressed', String(value === 'dark'));
  };
  applyTheme(theme);
  toggle?.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));

  const menu = document.getElementById('quickActionsMenu');
  const backdrop = document.getElementById('quickActionsBackdrop');
  const button = document.getElementById('quickActionsToggle');
  const close = document.getElementById('quickActionsClose');
  const shut = () => {
    menu?.classList.remove('is-open');
    button?.classList.remove('is-open');
    if (backdrop) backdrop.hidden = true;
    button?.setAttribute('aria-expanded', 'false');
    menu?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('quick-actions-open');
  };
  const open = () => {
    menu?.classList.add('is-open');
    button?.classList.add('is-open');
    if (backdrop) backdrop.hidden = false;
    button?.setAttribute('aria-expanded', 'true');
    menu?.setAttribute('aria-hidden', 'false');
    document.body.classList.add('quick-actions-open');
  };
  button?.addEventListener('click', () => menu?.classList.contains('is-open') ? shut() : open());
  close?.addEventListener('click', shut);
  backdrop?.addEventListener('click', shut);
  menu?.querySelectorAll('a').forEach(link => link.addEventListener('click', shut));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') shut(); });

  const logout = document.getElementById('topLogoutButton');
  logout?.addEventListener('click', async () => {
    logout.disabled = true;
    logout.textContent = 'Logging out...';
    try {
      const sb = await getSupabase();
      const { error } = await sb.auth.signOut(
        window.DailyWordAndroid ? { scope: 'local' } : undefined
      );
      if (error) throw error;
      window.location.replace('../index.html');
    } catch (error) {
      toast(friendlyAuthError(error));
      logout.disabled = false;
      logout.textContent = 'Log out';
    }
  });
}

let studyInitialized = false;

function updateStudyPageMeta(details) {
  const titleEl = document.getElementById('studyChapterTitle');
  const pillEl = document.querySelector('.page-heading .date-pill');
  const tagEl = document.querySelector('.study-panel .soft-tag');
  const quizLink = document.getElementById('dailyQuizLink');
  const monthName = MONTHS[details.mi] || 'January';

  if (titleEl) {
    titleEl.textContent = details.chapter;
  }
  if (pillEl) {
    pillEl.hidden = false;
    pillEl.textContent = `${monthName} ${details.d}, ${PLAN_YEAR}`;
  }
  if (tagEl) {
    tagEl.textContent = `Day ${details.dayNumber} of 365`;
  }
  if (quizLink) {
    quizLink.href = `quiz.html?m=${details.mi}&d=${details.d}`;
  }
}

function showStudyLocked(details) {
  const lockCard = document.getElementById('studyLockedNotice');
  const panels = document.querySelectorAll('.study-panel');
  const modal = document.getElementById('bibleModal');
  const datePill = document.querySelector('.page-heading .date-pill');
  const subtitle = document.querySelector('.page-heading p');
  const today = getLagosDate();
  const prelaunch = today.year < PLAN_YEAR;
  const monthName = MONTHS[details.mi] || 'January';

  panels.forEach(panel => { panel.hidden = true; });
  if (modal) {
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
  }
  if (datePill) datePill.hidden = true;
  if (subtitle) {
    subtitle.textContent = prelaunch
      ? 'The 2027 Bible Study begins on January 1, 2027.'
      : 'This daily study is not yet available.';
  }

  if (lockCard) {
    lockCard.hidden = false;
    if (prelaunch) {
      lockCard.innerHTML = `
        <div class="study-lock-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/><circle cx="12" cy="16" r="1.2"/></svg></div>
        <span class="study-lock-label">COMING SOON</span>
        <h2>Daily Study is Locked</h2>
        <p>The 2027 Bible Study will be unlocked on <strong>January 1, 2027</strong>, starting with <strong>Genesis 1</strong>.</p>
        <p class="study-lock-note">Come back on January 1 to read each day’s chapter, study reflection, and daily questions.</p>
        <div class="study-lock-actions">
          <a class="primary-btn" href="study.html">View reading plan</a>
        </div>
      `;
    } else {
      const target = getTodayStudyTarget();
      lockCard.innerHTML = `
        <div class="study-lock-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/><circle cx="12" cy="16" r="1.2"/></svg></div>
        <span class="study-lock-label">LOCKED READING</span>
        <h2>${escapeHTML(monthName)} ${details.d} is Locked</h2>
        <p><strong>${escapeHTML(details.chapter)}</strong> unlocks on <strong>${escapeHTML(monthName)} ${details.d}, ${PLAN_YEAR}</strong> in Africa/Lagos time.</p>
        <p class="study-lock-note">Each daily Bible study opens on its scheduled reading day.</p>
        <div class="study-lock-actions">
          <a class="primary-btn" href="day.html?m=${target.m}&d=${target.d}">Open today’s study</a>
          <a class="secondary-btn" href="month.html?m=${details.mi}">Back to ${escapeHTML(monthName)}</a>
        </div>
      `;
    }
  }
}

function showStudyUnlocked(details) {
  const lockCard = document.getElementById('studyLockedNotice');
  const panels = document.querySelectorAll('.study-panel');
  const subtitle = document.querySelector('.page-heading p');

  if (lockCard) lockCard.hidden = true;
  panels.forEach(panel => { panel.hidden = false; });
  if (subtitle) {
    subtitle.textContent = "Read, reflect and grow in God's Word.";
  }

  updateStudyPageMeta(details);

  if (!studyInitialized) {
    studyInitialized = true;
    const reader = createBibleReader({
      getDailyChapter: () => {
        const assignedReference = getCurrentStudy().chapter;
        const passage = getCurrentPassage();
        const ref = passage?.reference || assignedReference || 'Genesis 1';
        const match = String(ref).match(/^(.+?)\s+(\d+)$/);
        return match
          ? { bookName: match[1], chapterNumber: match[2] }
          : { bookName: 'Genesis', chapterNumber: '1' };
      }
    });
    reader.init();
    initDailyStudy();
  }
}

import { createBibleReader } from '../bible/reader.js?v=20261215-biblecom-reader-3';

setupPageShell();
const initialDetails = getCurrentStudy();
const initialCachedSession = readCachedAuthSession();
const initialCachedEmail = String(initialCachedSession?.user?.email || '').trim().toLowerCase();

if (initialCachedSession?.user) {
  if (isDayAvailable(initialDetails.mi, initialDetails.d, initialCachedEmail)) {
    showStudyUnlocked(initialDetails);
  } else {
    showStudyLocked(initialDetails);
    markPageHydrated(initialCachedEmail);
  }
}

getSupabase().then(async sb => {
  const { data, error } = await sb.auth.getSession();
  if (error) throw error;
  const user = data?.session?.user;
  if (!user) {
    window.location.replace('../auth/login.html');
    return;
  }

  if (isDayAvailable(initialDetails.mi, initialDetails.d, user.email)) {
    const alreadyInitialized = studyInitialized;
    showStudyUnlocked(initialDetails);
    syncQuickActionsTodayStudy(user.email);
    if (alreadyInitialized && !document.documentElement.classList.contains('dw-hydrating')) {
      markPageHydrated(user.email);
    }
  } else {
    showStudyLocked(initialDetails);
    markPageHydrated(user.email);
  }
}).catch(error => {
  console.error('Daily study access:', error);
  markPageHydrated(initialCachedEmail);
});


