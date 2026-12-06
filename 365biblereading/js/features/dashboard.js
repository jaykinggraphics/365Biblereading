
import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';
import {
  fetchChapterData,
  selectKeyVerse
} from './daily-study.js';
import { todayPlanReference } from '../bible/reading-plan.js';

const TIME_ZONE = 'Africa/Lagos';
const TOTAL_CHAPTERS = 365;

const supabase = getSupabase();

let currentUser = null;
let contributionPanelPreviousFocus = null;

/* -----------------------------------------
   DATE HELPERS
----------------------------------------- */

export function getLagosDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function formatLocalDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

function getDateFromString(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value ?? '';
}

/* -----------------------------------------
   STREAK CALCULATION
----------------------------------------- */

export function calculateStreak(dates) {
  if (!Array.isArray(dates) || !dates.length) return 0;

  const completedDates = new Set(dates);

  const today = getLagosDate();
  const yesterdayDate = getDateFromString(today);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);

  const yesterday = formatLocalDate(yesterdayDate);

  let currentDate = completedDates.has(today)
    ? getDateFromString(today)
    : completedDates.has(yesterday)
      ? getDateFromString(yesterday)
      : null;

  if (!currentDate) return 0;

  let streak = 0;

  while (completedDates.has(formatLocalDate(currentDate))) {
    streak++;
    currentDate.setDate(currentDate.getDate() - 1);
  }

  return streak;
}

/* -----------------------------------------
   USER INFORMATION
----------------------------------------- */

async function loadDashboardProfile() {
  if (!currentUser) return;

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('full_name, username, avatar_url')
    .eq('id', currentUser.id)
    .maybeSingle();

  if (error) {
    console.error('Dashboard profile error:', error);
    return;
  }

  const name = profile?.full_name || profile?.username || 'Friend';
  const firstName = name.trim().split(/\s+/)[0] || 'Friend';

  setText('dashboardFirstName', firstName);

  const initial = firstName.charAt(0).toUpperCase();
  const avatar = document.getElementById('dashboardAvatarInitial');

  if (avatar) {
    if (profile?.avatar_url) {
      const image = document.createElement('img');
      image.src = profile.avatar_url;
      image.alt = 'Profile picture';
      image.className = 'dashboard-avatar-image';

      avatar.replaceChildren(image);
    } else {
      avatar.textContent = initial;
    }
  }
}

/* -----------------------------------------
   DASHBOARD DATE
----------------------------------------- */

function displayDashboardDate() {
  const dateElement = document.getElementById('dashboardToday');
  if (!dateElement) return;

  const date = new Date(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric'
    }).format(new Date())
  );

  dateElement.textContent = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date());
}

/* -----------------------------------------
   DASHBOARD STATISTICS
----------------------------------------- */

async function loadDashboardData() {
  if (!currentUser) return;

  const [
    progressResult,
    attendanceResult,
    notesResult
  ] = await Promise.all([
    supabase
      .from('reading_progress')
      .select('study_date')
      .eq('user_id', currentUser.id)
      .eq('completed', true),

    supabase
      .from('attendance')
      .select('study_date')
      .eq('user_id', currentUser.id),

    supabase
      .from('notes')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', currentUser.id)
  ]);

  if (progressResult.error) {
    console.error('Reading progress error:', progressResult.error);
  }

  if (attendanceResult.error) {
    console.error('Attendance error:', attendanceResult.error);
  }

  if (notesResult.error) {
    console.error('Notes error:', notesResult.error);
  }

  const completedCount = progressResult.error
    ? 0
    : (progressResult.data || []).length;

  const attendanceDates = attendanceResult.error
    ? []
    : (attendanceResult.data || [])
        .map(item => item.study_date)
        .filter(Boolean);

  const streak = calculateStreak(attendanceDates);

  const notesCount = notesResult.error
    ? 0
    : notesResult.count || 0;

  const percentage = Math.min(
    100,
    Math.round((completedCount / TOTAL_CHAPTERS) * 100)
  );

  setText('dashboardCompleted', completedCount);
  setText('dashboardStreak', streak);
  setText('dashboardStreakLarge', streak);
  setText('dashboardNotes', notesCount);
  setText('dashboardPercent', `${percentage}%`);

  setText(
    'dashboardProgressText',
    `${completedCount} of ${TOTAL_CHAPTERS} chapters completed`
  );

  const progressBar = document.getElementById('dashboardProgress');

  if (progressBar) {
    progressBar.style.width = `${percentage}%`;
  }

  const progressTrack = document.getElementById(
    'dashboardProgressTrack'
  );

  if (progressTrack) {
    progressTrack.setAttribute('aria-valuenow', percentage);
  }
}

/* -----------------------------------------
   VERSE OF THE DAY
----------------------------------------- */

let currentVerseText = '';
let currentVerseReference = '';

async function loadHomepageVerse() {
  const verseElement =
    document.getElementById('homeVerseText') ||
    document.getElementById('dashboardVerseText');

  const dashboardVerseElement =
    document.getElementById('dashboardVerseText');

  const referenceElement =
    document.getElementById('dashboardVerseReference');

  if (!verseElement && !dashboardVerseElement) return;

  try {
    const reference = todayPlanReference();

    const passage = await fetchChapterData(reference, 'NKJV');

    if (!passage || !Array.isArray(passage.verses)) {
      throw new Error('The Bible passage could not be loaded.');
    }

    const selectedVerse = selectKeyVerse(passage.verses);

    if (!selectedVerse) {
      throw new Error('No verse was available for today.');
    }

    currentVerseText =
      selectedVerse.text ||
      selectedVerse.content ||
      '';

    currentVerseReference =
      selectedVerse.reference ||
      selectedVerse.ref ||
      reference;

    if (!currentVerseText) {
      throw new Error('The selected verse has no text.');
    }

    if (verseElement) {
      verseElement.textContent = currentVerseText;
    }

    if (dashboardVerseElement) {
      dashboardVerseElement.textContent = currentVerseText;
    }

    if (referenceElement) {
      referenceElement.textContent =
        `${currentVerseReference} (NKJV)`;
    }

    updateVerseSharingButtons();

  } catch (error) {
    console.error('Verse of the Day error:', error);

    if (verseElement) {
      verseElement.textContent =
        'Today's Bible verse could not be loaded. Please try again later.';
    }

    if (dashboardVerseElement) {
      dashboardVerseElement.textContent =
        'Today's Bible verse could not be loaded. Please try again later.';
    }

    if (referenceElement) {
      referenceElement.textContent = '';
    }
  }
}

/* -----------------------------------------
   VERSE SHARING
----------------------------------------- */

function getVerseShareText() {
  if (!currentVerseText) return '';

  return `${currentVerseText}\n\n${currentVerseReference} (NKJV)\n\nDaily Word — 365 Bible Reading`;
}

function updateVerseSharingButtons() {
  const verseText = getVerseShareText();

  const copyButtons = [
    'copyHomeVerse',
    'copyDashboardVerse'
  ];

  const shareButtons = [
    'shareHomeVerse',
    'shareDashboardVerse'
  ];

  const whatsappButtons = [
    'whatsappHomeVerse',
    'whatsappDashboardVerse'
  ];

  [...copyButtons, ...shareButtons, ...whatsappButtons].forEach(id => {
    const button = document.getElementById(id);
    if (button) button.disabled = !verseText;
  });
}

async function copyVerse() {
  const text = getVerseShareText();
  if (!text) return;

  try {
    await navigator.clipboard.writeText(text);
    toast('Bible verse copied successfully.');
  } catch (error) {
    console.error('Copy verse error:', error);
    toast('Unable to copy the verse. Please try again.');
  }
}

async function shareVerse() {
  const text = getVerseShareText();
  if (!text) return;

  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Bible Verse of the Day — Daily Word',
        text
      });
    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error('Verse sharing error:', error);
        toast('Unable to share the verse.');
      }
    }
  } else {
    await copyVerse();
  }
}

function shareVerseOnWhatsApp() {
  const text = getVerseShareText();
  if (!text) return;

  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function setupVerseSharing() {
  [
    'copyHomeVerse',
    'copyDashboardVerse'
  ].forEach(id => {
    document.getElementById(id)?.addEventListener('click', copyVerse);
  });

  [
    'shareHomeVerse',
    'shareDashboardVerse'
  ].forEach(id => {
    document.getElementById(id)?.addEventListener('click', shareVerse);
  });

  [
    'whatsappHomeVerse',
    'whatsappDashboardVerse'
  ].forEach(id => {
    document.getElementById(id)?.addEventListener(
      'click',
      shareVerseOnWhatsApp
    );
  });
}

/* -----------------------------------------
   CONTRIBUTION PANEL
----------------------------------------- */

function openContributionPanel() {
  const overlay = document.getElementById('contributionOverlay');
  if (!overlay) return;

  contributionPanelPreviousFocus = document.activeElement;

  overlay.classList.add('is-open');
  overlay.setAttribute('aria-hidden', 'false');

  document.body.classList.add('contribution-open');

  document.getElementById('closeContributionPanel')?.focus();
}

function closeContributionPanel() {
  const overlay = document.getElementById('contributionOverlay');
  if (!overlay) return;

  overlay.classList.remove('is-open');
  overlay.setAttribute('aria-hidden', 'true');

  document.body.classList.remove('contribution-open');

  contributionPanelPreviousFocus?.focus();
}

function setupContributionPanel() {
  const openButton = document.getElementById(
    'openContributionPanel'
  );

  const closeButton = document.getElementById(
    'closeContributionPanel'
  );

  const overlay = document.getElementById(
    'contributionOverlay'
  );

  openButton?.addEventListener('click', openContributionPanel);
  closeButton?.addEventListener('click', closeContributionPanel);

  overlay?.addEventListener('click', event => {
    if (event.target === overlay) {
      closeContributionPanel();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && overlay?.classList.contains('is-open')) {
      closeContributionPanel();
    }
  });

  document.querySelectorAll('[data-contribution]').forEach(button => {
    button.addEventListener('click', () => {
      const contributionType = button.dataset.contribution;

      closeContributionPanel();

      if (!currentUser) {
        toast('Please log in to share with the community.');
        window.location.href = '../auth/login.html';
        return;
      }

      const destination = new URL(
        'community.html',
        window.location.href
      );

      destination.searchParams.set('compose', contributionType);

      window.location.href = destination.href;
    });
  });
}

/* -----------------------------------------
   THEME BUTTONS
----------------------------------------- */

function setupThemeButtons() {
  const buttons = [
    document.getElementById('dashboardThemeToggle'),
    document.getElementById('dashboardThemeToggleMobile')
  ].filter(Boolean);

  buttons.forEach(button => {
    button.addEventListener('click', () => {
      const root = document.documentElement;

      const currentTheme =
        root.getAttribute('data-theme') ||
        'light';

      const nextTheme =
        currentTheme === 'dark' ? 'light' : 'dark';

      root.setAttribute('data-theme', nextTheme);

      try {
        localStorage.setItem('daily-word-theme', nextTheme);
      } catch (error) {
        console.warn('Theme preference could not be saved.', error);
      }
    });
  });
}

/* -----------------------------------------
   LOGOUT
----------------------------------------- */

async function logoutUser() {
  const button = document.getElementById('dashboardLogout');

  if (button) button.disabled = true;

  try {
    const { error } = await supabase.auth.signOut();

    if (error) throw error;

    window.location.href = '../auth/login.html';

  } catch (error) {
    console.error('Logout error:', error);

    toast(friendlyAuthError(error));

    if (button) button.disabled = false;
  }
}

function setupLogout() {
  document
    .getElementById('dashboardLogout')
    ?.addEventListener('click', logoutUser);
}

/* -----------------------------------------
   DASHBOARD INITIALIZATION
----------------------------------------- */

export async function initDashboard() {
  try {
    const { data, error } = await supabase.auth.getSession();

    if (error) throw error;

    currentUser = data?.session?.user || null;

    if (!currentUser) {
      window.location.href = '../auth/login.html';
      return;
    }

    displayDashboardDate();

    setupVerseSharing();
    setupContributionPanel();
    setupThemeButtons();
    setupLogout();

    await Promise.all([
      loadDashboardProfile(),
      loadDashboardData(),
      loadHomepageVerse()
    ]);

  } catch (error) {
    console.error('Dashboard initialization error:', error);
    toast(friendlyAuthError(error));
  }
}

/* -----------------------------------------
   START DASHBOARD
----------------------------------------- */

initDashboard();
