
import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';
import { getStudyDetails } from '../bible/reading-plan.js';

const TIME_ZONE = 'Africa/Lagos';

let currentUser = null;

const $ = id => document.getElementById(id);


/* =========================================
   DATE HELPERS
========================================= */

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
  return new Date(year, month - 1, day, 12);
}

function formatLocalDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}


/* =========================================
   ATTENDANCE STREAK
========================================= */

function calculateStreak(dates) {
  const recordedDates = new Set(dates || []);

  const today = getLagosDate();
  const date = dateFromString(today);

  if (!recordedDates.has(today)) {
    date.setDate(date.getDate() - 1);
  }

  let streak = 0;

  while (recordedDates.has(formatLocalDate(date))) {
    streak++;
    date.setDate(date.getDate() - 1);
  }

  return streak;
}


/* =========================================
   ATTENDANCE HISTORY
========================================= */

function createAttendanceItem(record) {
  const item = document.createElement('div');
  item.className = 'attendance-item';

  const check = document.createElement('span');
  check.className = 'attendance-check';
  check.textContent = '✓';

  const details = document.createElement('div');
  details.className = 'attendance-details';

  const chapter = document.createElement('b');
  chapter.textContent = record.chapter_reference || 'Bible study';

  const date = document.createElement('small');

  if (record.study_date) {
    const parsedDate = dateFromString(record.study_date);

    date.textContent = new Intl.DateTimeFormat('en-NG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: TIME_ZONE
    }).format(parsedDate);
  }

  details.append(chapter, date);
  item.append(check, details);

  return item;
}

function displayAttendanceHistory(records) {
  const history = $('attendanceHistory');

  if (!history) return;

  history.replaceChildren();

  if (!records.length) {
    const empty = document.createElement('div');

    empty.className = 'attendance-empty';
    empty.textContent = 'No attendance has been recorded yet.';

    history.appendChild(empty);
    return;
  }

  records.forEach(record => {
    history.appendChild(createAttendanceItem(record));
  });
}


/* =========================================
   LOAD ATTENDANCE
========================================= */

async function loadAttendancePage(sb) {
  const history = $('attendanceHistory');

  try {
    const { data, error } = await sb
      .from('attendance')
      .select('study_date, chapter_reference, created_at')
      .eq('user_id', currentUser.id)
      .order('study_date', {
        ascending: false
      });

    if (error) throw error;

    const records = data || [];

    const count = records.length;

    const rate = Math.min(
      100,
      Math.round(count / 365 * 100)
    );

    const streak = calculateStreak(
      records.map(record => record.study_date)
    );

    const countElement = $('attendanceCount');
    const rateElement = $('attendanceRate');
    const streakElement = $('attendanceStreak');

    if (countElement) {
      countElement.textContent = `${count} / 365`;
    }

    if (rateElement) {
      rateElement.textContent = `${rate}%`;
    }

    if (streakElement) {
      streakElement.textContent = `${streak} days`;
    }

    displayAttendanceHistory(records);

  } catch (error) {
    console.error('Attendance loading error:', error);

    if (history) {
      history.textContent =
        error.message || 'Unable to load attendance history.';
    }

    toast(friendlyAuthError(error));
  }
}


/* =========================================
   THEME
========================================= */

function setupThemeToggle() {
  const button = $('themeToggle');

  let theme = localStorage.getItem('dw-theme') || 'light';

  function applyTheme(value) {
    theme = value;

    document.documentElement.dataset.theme = theme;

    localStorage.setItem('dw-theme', theme);

    document.querySelectorAll('[data-theme-logo]').forEach(image => {
      image.src = theme === 'dark'
        ? '../assets/logo1.png'
        : '../assets/logo2.png';
    });

    if (button) {
      button.setAttribute(
        'aria-label',
        theme === 'dark'
          ? 'Switch to light mode'
          : 'Switch to dark mode'
      );

      button.setAttribute(
        'aria-pressed',
        String(theme === 'dark')
      );
    }
  }

  applyTheme(theme);

  button?.addEventListener('click', () => {
    applyTheme(theme === 'dark' ? 'light' : 'dark');
  });
}


/* =========================================
   QUICK ACTIONS
========================================= */

function setupQuickActions() {
  const toggle = $('quickActionsToggle');
  const menu = $('quickActionsMenu');
  const backdrop = $('quickActionsBackdrop');
  const close = $('quickActionsClose');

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
    menu.classList.contains('is-open')
      ? closeMenu()
      : openMenu();
  });

  close.addEventListener('click', closeMenu);
  backdrop.addEventListener('click', closeMenu);

  menu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu();
  });
}


/* =========================================
   LOGOUT
========================================= */

function setupLogout() {
  const button = $('logoutButton') || $('topLogoutButton');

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
      console.error('Logout error:', error);

      toast(friendlyAuthError(error));

      button.disabled = false;
      button.textContent = 'Log out';
    }
  });
}


/* =========================================
   AUTHENTICATION
========================================= */

async function checkAuthentication() {
  try {
    const sb = await getSupabase();

    const {
      data: { user },
      error
    } = await sb.auth.getUser();

    if (error) throw error;

    if (!user) {
      window.location.replace('../auth/login.html');
      return;
    }

    currentUser = user;

    await loadAttendancePage(sb);

  } catch (error) {
    console.error('Attendance authentication error:', error);

    toast(friendlyAuthError(error));

    // Do not redirect on temporary network or server errors.
  }
}


/* =========================================
   INITIALIZATION
========================================= */

async function markTodayAttendance() {
  const button = $('markAttendanceButton');
  const message = $('attendanceSuccess');
  if (!button || !currentUser) return;
  button.disabled = true;
  button.textContent = 'Saving attendance...';
  try {
    const sb = await getSupabase();
    const today = getLagosDate();
    const details = getStudyDetails();
    const { data: existing, error: lookupError } = await sb.from('attendance')
      .select('study_date').eq('user_id', currentUser.id).eq('study_date', today).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) {
      if (message) { message.hidden = false; message.textContent = "Today's attendance has already been recorded. Keep going!"; }
      button.textContent = 'Attendance already marked';
      button.classList.add('is-complete');
      return;
    }
    const { error } = await sb.from('attendance').insert({
      user_id: currentUser.id,
      study_date: today,
      chapter_reference: details.chapter || 'Bible study'
    });
    if (error) throw error;
    if (message) { message.hidden = false; message.textContent = "Well done! Today's Bible study attendance has been recorded."; }
    button.textContent = 'Attendance marked ✓';
    button.classList.add('is-complete');
    await loadAttendancePage(sb);
  } catch (error) {
    console.error('Mark attendance:', error);
    toast(friendlyAuthError(error));
    button.disabled = false;
    button.textContent = 'Done – Mark My Attendance';
  }
}

async function initAttendance() {
  setupThemeToggle();
  setupQuickActions();
  setupLogout();
  $('markAttendanceButton')?.addEventListener('click', markTodayAttendance);

  const history = $('attendanceHistory');

  if (history) {
    history.innerHTML =
      '<div class="attendance-loading">Loading attendance history...</div>';
  }

  await checkAuthentication();
}

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    initAttendance,
    { once: true }
  );
} else {
  initAttendance();
}
