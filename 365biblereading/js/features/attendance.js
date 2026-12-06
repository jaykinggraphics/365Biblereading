
'use strict';

/* =========================================
   DAILY WORD — ATTENDANCE
========================================= */

const SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
const SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';

let supabaseClient = null;
let currentUser = null;


/* =========================================
   SUPABASE
========================================= */

function getSupabase() {
  if (supabaseClient) return supabaseClient;

  if (!window.supabase?.createClient) {
    throw new Error('Unable to load Supabase. Please refresh the page.');
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  return supabaseClient;
}


/* =========================================
   ELEMENT HELPERS
========================================= */

function getElement(id) {
  return document.getElementById(id);
}


function setText(id, value) {
  const element = getElement(id);

  if (element) {
    element.textContent = value;
  }
}


/* =========================================
   THEME
========================================= */

function getCurrentTheme() {
  return document.documentElement.dataset.theme ||
    localStorage.getItem('dw-theme') ||
    'light';
}


function refreshThemeLogos() {
  const theme = getCurrentTheme();

  document.querySelectorAll('[data-theme-logo]').forEach(image => {
    image.src = theme === 'dark'
      ? '../assets/logo1.png'
      : '../assets/logo2.png';
  });
}


function initializeTheme() {
  let currentTheme = getCurrentTheme();

  document.documentElement.dataset.theme = currentTheme;

  const button = getElement('themeToggle');

  refreshThemeLogos();

  if (!button) return;

  function updateButton() {
    button.setAttribute(
      'aria-label',
      currentTheme === 'dark'
        ? 'Switch to light mode'
        : 'Switch to dark mode'
    );

    button.setAttribute(
      'aria-pressed',
      currentTheme === 'dark' ? 'true' : 'false'
    );
  }

  updateButton();

  button.addEventListener('click', () => {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';

    document.documentElement.dataset.theme = currentTheme;

    localStorage.setItem('dw-theme', currentTheme);

    refreshThemeLogos();
    updateButton();
  });
}


/* =========================================
   TOAST MESSAGE
========================================= */

function showToast(message) {
  const container = getElement('toastContainer');

  if (!container) return;

  const toast = document.createElement('div');

  toast.className = 'toast-message';
  toast.textContent = message;

  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('visible');
  });

  setTimeout(() => {
    toast.classList.remove('visible');

    setTimeout(() => {
      toast.remove();
    }, 300);
  }, 3200);
}


/* =========================================
   DATE HELPERS
========================================= */

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}


/* =========================================
   ATTENDANCE STREAK
========================================= */

function calculateStreak(dates) {
  const recordedDates = new Set(dates || []);

  const today = new Date();

  let currentDate = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  let dateKey = getLocalDateKey(currentDate);

  /*
    If the user has not attended today,
    check whether they attended yesterday.
  */

  if (!recordedDates.has(dateKey)) {
    currentDate.setDate(currentDate.getDate() - 1);
    dateKey = getLocalDateKey(currentDate);
  }

  let streak = 0;

  while (recordedDates.has(dateKey)) {
    streak++;

    currentDate.setDate(currentDate.getDate() - 1);
    dateKey = getLocalDateKey(currentDate);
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
  date.textContent = record.study_date || '';

  details.append(chapter, date);
  item.append(check, details);

  return item;
}


function displayAttendanceHistory(records) {
  const history = getElement('attendanceHistory');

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

async function loadAttendancePage() {
  const history = getElement('attendanceHistory');

  try {
    const sb = getSupabase();

    const {
      data,
      error
    } = await sb
      .from('attendance')
      .select('study_date, chapter_reference, created_at')
      .eq('user_id', currentUser.id)
      .order('study_date', {
        ascending: false
      });

    if (error) throw error;

    const records = data || [];

    const count = records.length;

    const rate = Math.round((count / 365) * 100);

    const streak = calculateStreak(
      records.map(record => record.study_date)
    );

    setText('attendanceCount', `${count} / 365`);
    setText('attendanceRate', `${rate}%`);
    setText('attendanceStreak', `${streak} days`);

    displayAttendanceHistory(records);

  } catch (error) {
    console.error('Attendance loading error:', error);

    if (history) {
      history.textContent =
        error.message || 'Unable to load attendance history.';
    }
  }
}


/* =========================================
   LOG OUT
========================================= */

async function logout() {
  const button = getElement('logoutButton');

  if (button) {
    button.disabled = true;
    button.textContent = 'Logging out...';
  }

  try {
    const sb = getSupabase();

    const { error } = await sb.auth.signOut();

    if (error) throw error;

    window.location.replace('../index.html');

  } catch (error) {
    console.error('Logout error:', error);

    showToast(error.message || 'Unable to log out.');

    if (button) {
      button.disabled = false;
      button.textContent = 'Log out';
    }
  }
}


/* =========================================
   AUTHENTICATION CHECK
========================================= */

async function checkAuthentication() {
  try {
    const sb = getSupabase();

    const {
      data,
      error
    } = await sb.auth.getSession();

    if (error) throw error;

    const session = data.session;

    if (!session) {
      window.location.replace('../auth/login.html');
      return;
    }

    currentUser = session.user;

    await loadAttendancePage();

  } catch (error) {
    console.error('Authentication error:', error);

    showToast('Unable to verify your session. Please log in again.');

    setTimeout(() => {
      window.location.replace('../auth/login.html');
    }, 1200);
  }
}


/* =========================================
   INITIALIZATION
========================================= */

document.addEventListener('DOMContentLoaded', () => {
  initializeTheme();

  const logoutButton = getElement('logoutButton');

  if (logoutButton) {
    logoutButton.addEventListener('click', logout);
  }

  checkAuthentication();
});
