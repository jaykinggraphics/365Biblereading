import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';
import {
  fetchChapterData,
  selectKeyVerse
} from './daily-study.js';
import { todayPlanReference } from '../bible/reading-plan.js';

const TIME_ZONE = 'Africa/Lagos';

function getLagosDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const values = {};
  parts.forEach(part => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
}

function dateFromString(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0);
}

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function calculateStreak(dates) {
  const completedDates = new Set(
    (dates || []).map(item =>
      typeof item === 'string' ? item : item.study_date
    ).filter(Boolean)
  );

  const today = getLagosDate();

  let currentDate = dateFromString(today);

  // If today's attendance has not yet been marked,
  // calculate the current streak from yesterday.
  if (!completedDates.has(today)) {
    currentDate.setDate(currentDate.getDate() - 1);
  }

  let streak = 0;

  while (completedDates.has(formatLocalDate(currentDate))) {
    streak++;
    currentDate.setDate(currentDate.getDate() - 1);
  }

  return streak;
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function setHTML(id, value) {
  const element = document.getElementById(id);
  if (element) element.innerHTML = value;
}

async function loadDashboardData() {
  const sb = await getSupabase();

  const {
    data: { user },
    error: authError
  } = await sb.auth.getUser();

  if (authError) throw authError;

  if (!user) {
    window.location.replace('../auth/login.html');
    return;
  }

  const [progressResult, attendanceResult, notesResult] =
    await Promise.all([
      sb.from('reading_progress')
        .select('study_date')
        .eq('user_id', user.id)
        .eq('completed', true),

      sb.from('attendance')
        .select('study_date')
        .eq('user_id', user.id),

      sb.from('notes')
        .select('id')
        .eq('user_id', user.id)
    ]);

  if (progressResult.error) throw progressResult.error;
  if (attendanceResult.error) throw attendanceResult.error;
  if (notesResult.error) throw notesResult.error;

  const completed = progressResult.data || [];
  const attendance = attendanceResult.data || [];
  const notes = notesResult.data || [];

  const completedCount = completed.length;
  const percentage = Math.min(
    100,
    Math.round((completedCount / 365) * 100)
  );

  const streak = calculateStreak(attendance);

  setHTML(
    'dashboardCompleted',
    `${completedCount} <em>/ 365</em>`
  );

  setText('dashboardStreak', `${streak} days`);
  setText('dashboardStreakLarge', `${streak} `);
  setText('dashboardNotes', notes.length);

  setText('dashboardPercent', `${percentage}%`);

  setText(
    'dashboardProgressText',
    `${completedCount} of 365 daily studies completed`
  );

  const progressBar = document.getElementById('dashboardProgress');

  if (progressBar) {
    progressBar.style.width = `${percentage}%`;
  }

  const streakLarge = document.getElementById('dashboardStreakLarge');

  if (streakLarge) {
    streakLarge.innerHTML =
      `${streak} <small>day streak</small>`;
  }
}

async function loadHomepageVerse() {
  const verseText = document.getElementById('dashboardVerseText');
  const verseReference = document.getElementById(
    'dashboardVerseReference'
  );

  if (!verseText || !verseReference) return;

  try {
    const reference = todayPlanReference();
    const passage = await fetchChapterData(reference, 'NKJV');
    const verse = selectKeyVerse(passage.verses);

    if (!verse) {
      throw new Error('No verse was returned for today.');
    }

    verseText.textContent = `“${verse.text}”`;

    verseReference.textContent =
      `${passage.reference}:${verse.number} (NKJV)`;

  } catch (error) {
    verseText.textContent =
      error.message || 'Unable to load today’s Scripture.';

    verseReference.textContent = '';
    console.error('Dashboard verse:', error);
  }
}

function setupQuickActions() {
  const toggle = document.getElementById('quickActionsToggle');
  const menu = document.getElementById('quickActionsMenu');
  const backdrop = document.getElementById('quickActionsBackdrop');
  const close = document.getElementById('quickActionsClose');

  if (!toggle || !menu || !backdrop || !close) return;

  function openMenu() {
    menu.classList.add('is-open');
    backdrop.hidden = false;
    toggle.classList.add('is-open');

    toggle.setAttribute('aria-expanded', 'true');
    menu.setAttribute('aria-hidden', 'false');

    document.body.classList.add('quick-actions-open');
  }

  function closeMenu() {
    menu.classList.remove('is-open');
    backdrop.hidden = true;
    toggle.classList.remove('is-open');

    toggle.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-hidden', 'true');

    document.body.classList.remove('quick-actions-open');
  }

  toggle.addEventListener('click', () => {
    if (menu.classList.contains('is-open')) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  close.addEventListener('click', closeMenu);
  backdrop.addEventListener('click', closeMenu);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu();
  });

  menu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });
}

function setupThemeToggle() {
  const button = document.getElementById('themeToggle');
  if (!button) return;

  let theme = localStorage.getItem('dw-theme') || 'light';

  function applyTheme(value) {
    theme = value;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('dw-theme', theme);

    const logo = theme === 'dark'
      ? '../assets/logo1.png'
      : '../assets/logo2.png';

    document.querySelectorAll('[data-theme-logo]').forEach(image => {
      image.src = logo;
    });

    button.setAttribute(
      'aria-label',
      theme === 'dark'
        ? 'Switch to light mode'
        : 'Switch to dark mode'
    );
  }

  applyTheme(theme);

  button.addEventListener('click', () => {
    applyTheme(theme === 'dark' ? 'light' : 'dark');
  });
}

async function setupLogout() {
  const button = document.getElementById('topLogoutButton');
  if (!button) return;

  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Logging out...';

    try {
      const sb = await getSupabase();
      const { error } = await sb.auth.signOut();

      if (error) throw error;

      window.location.replace('../index.html');

    } catch (error) {
      toast(friendlyAuthError(error));
      button.disabled = false;
      button.textContent = 'Log out';
    }
  });
}

export async function initDashboard() {
  setupQuickActions();
  setupThemeToggle();
  setupLogout();

  try {
    await loadDashboardData();
  } catch (error) {
    console.error('Dashboard data:', error);
    toast(friendlyAuthError(error));
  }

  await loadHomepageVerse();
}

document.addEventListener('DOMContentLoaded', initDashboard);
