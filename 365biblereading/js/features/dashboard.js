
import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';

import {
  fetchChapterData,
  selectKeyVerse
} from './daily-study.js';

import {
  todayPlanReference
} from '../bible/reading-plan.js';


/* =========================================
   TIME ZONE
========================================= */

const TIME_ZONE = 'Africa/Lagos';


function getLagosDate() {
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


/* =========================================
   ATTENDANCE STREAK
========================================= */

function calculateStreak(dates) {
  const completedDates = new Set(
    (dates || []).filter(Boolean)
  );

  const today = getLagosDate();

  let currentDate = new Date(`${today}T12:00:00`);

  if (!completedDates.has(today)) {
    currentDate.setDate(
      currentDate.getDate() - 1
    );
  }

  let streak = 0;

  while (
    completedDates.has(formatLocalDate(currentDate))
  ) {
    streak++;

    currentDate.setDate(
      currentDate.getDate() - 1
    );
  }

  return streak;
}


/* =========================================
   DISPLAY HELPERS
========================================= */

function setText(id, value) {
  const element = document.getElementById(id);

  if (element) {
    element.textContent = value;
  }
}


function setHTML(id, value) {
  const element = document.getElementById(id);

  if (element) {
    element.innerHTML = value;
  }
}


/* =========================================
   LOAD DASHBOARD STATISTICS
========================================= */

async function loadDashboardData() {
  try {
    const sb = await getSupabase();

    const {
      data: { user },
      error: userError
    } = await sb.auth.getUser();

    if (userError) {
      throw userError;
    }

    if (!user) {
      window.location.replace('../auth/login.html');
      return;
    }


    const [
      progressResult,
      attendanceResult,
      notesResult
    ] = await Promise.all([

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


    if (progressResult.error) {
      throw progressResult.error;
    }

    if (attendanceResult.error) {
      throw attendanceResult.error;
    }

    if (notesResult.error) {
      throw notesResult.error;
    }


    const completed =
      progressResult.data?.length || 0;

    const attendanceDates =
      (attendanceResult.data || []).map(
        item => item.study_date
      );

    const streak = calculateStreak(
      attendanceDates
    );

    const noteCount =
      notesResult.data?.length || 0;

    const percent = Math.round(
      completed / 365 * 100
    );


    /* COMPLETED STUDIES */

    setHTML(
      'dashboardCompleted',
      `${completed} <em>/ 365</em>`
    );


    /* ATTENDANCE STREAK */

    setText(
      'dashboardStreak',
      `${streak} days`
    );

    setHTML(
      'dashboardStreakLarge',
      `${streak} <small>day streak</small>`
    );


    /* REFLECTIONS / NOTES */

    setText(
      'dashboardNotes',
      noteCount
    );


    /* PROGRESS PERCENTAGE */

    setText(
      'dashboardPercent',
      `${percent}%`
    );


    /* PROGRESS BAR */

    const progressBar = document.getElementById(
      'dashboardProgress'
    );

    if (progressBar) {
      progressBar.style.width = `${percent}%`;
    }


    /* PROGRESS DESCRIPTION */

    setText(
      'dashboardProgressText',
      `${completed} of 365 daily studies completed`
    );

  } catch (error) {
    console.error(
      'Dashboard statistics error:',
      error
    );

    toast(
      friendlyAuthError(error)
    );
  }
}


/* =========================================
   VERSE OF THE DAY
========================================= */

async function loadHomepageVerse() {
  const verseText = document.getElementById(
    'dashboardVerseText'
  );

  const verseReference = document.getElementById(
    'dashboardVerseReference'
  );

  if (!verseText || !verseReference) {
    return;
  }

  try {
    const reference = todayPlanReference();

    const passage = await fetchChapterData(
      reference,
      'NKJV'
    );

    const verse = selectKeyVerse(
      passage.verses
    );

    if (!verse) {
      throw new Error(
        'No verse was returned for today.'
      );
    }


    const quote = `“${verse.text}”`;

    const formattedReference =
      `${passage.reference}:${verse.number} (NKJV)`;


    verseText.textContent = quote;

    verseReference.textContent =
      formattedReference;

  } catch (error) {
    console.error(
      'Verse of the Day error:',
      error
    );

    verseText.textContent =
      error.message ||
      'Unable to load today’s Scripture.';

    verseReference.textContent = '';
  }
}


/* =========================================
   INITIALISE DASHBOARD
========================================= */

async function initDashboard() {
  if (
    document.body.dataset.page !== 'dashboard'
  ) {
    return;
  }

  await Promise.all([
    loadDashboardData(),
    loadHomepageVerse()
  ]);
}


/* =========================================
   EXPORTS
========================================= */

export {
  initDashboard,
  loadDashboardData,
  loadHomepageVerse,
  calculateStreak,
  getLagosDate
};


/* =========================================
   START DASHBOARD
========================================= */

initDashboard();
