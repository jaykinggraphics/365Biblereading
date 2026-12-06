
/* =========================================================
   DAILY WORD — DASHBOARD
   File: js/features/dashboard.js

   Handles:
   - Dashboard reading progress
   - Completed studies
   - Reading streak
   - Saved notes count
   - Progress percentage
   - Bible Verse of the Day
   - Copy and share verse

   ========================================================= */

import { getSupabase } from '../supabase.js';

import {
  toast,
  friendlyAuthError
} from '../helpers.js';

import {
  fetchChapterData,
  selectKeyVerse
} from './daily-study.js';

import {
  todayPlanReference
} from '../bible/reading-plan.js';


/* =========================================================
   TIME AND DATE HELPERS
   ========================================================= */

const TIME_ZONE = 'Africa/Lagos';


function getLagosDate() {

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const get = type =>
    parts.find(part => part.type === type)?.value;

  return `${get('year')}-${get('month')}-${get('day')}`;

}


function calculateStreak(dates) {

  const completedDates = new Set(
    (dates || []).filter(Boolean)
  );

  let currentDate = new Date(`${getLagosDate()}T12:00:00`);

  let dateKey = getLagosDate();

  // If today has not been completed, check yesterday.
  if (!completedDates.has(dateKey)) {

    currentDate.setDate(currentDate.getDate() - 1);

    dateKey = formatLocalDate(currentDate);

  }

  let streak = 0;

  while (completedDates.has(dateKey)) {

    streak++;

    currentDate.setDate(currentDate.getDate() - 1);

    dateKey = formatLocalDate(currentDate);

  }

  return streak;

}


function formatLocalDate(date) {

  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, '0');

  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;

}


/* =========================================================
   DASHBOARD ELEMENT HELPER
   ========================================================= */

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


/* =========================================================
   LOAD DASHBOARD STATISTICS
   ========================================================= */

export async function loadDashboardData() {

  const dashboard = document.getElementById(
    'dashboardCompleted'
  );

  if (!dashboard) return;

  try {

    const sb = await getSupabase();

    const {
      data: sessionData,
      error: sessionError
    } = await sb.auth.getSession();

    if (sessionError) throw sessionError;

    const user = sessionData.session?.user;

    if (!user) {
      throw new Error('Please log in to view your dashboard.');
    }

    /*
      Fetch progress, attendance and notes together.
    */

    const [
      progressResult,
      attendanceResult,
      notesResult
    ] = await Promise.all([

      sb
        .from('reading_progress')
        .select('study_date')
        .eq('user_id', user.id)
        .eq('completed', true),

      sb
        .from('attendance')
        .select('study_date')
        .eq('user_id', user.id),

      sb
        .from('notes')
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
      (attendanceResult.data || [])
        .map(item => item.study_date);

    const streak = calculateStreak(attendanceDates);

    const noteCount =
      notesResult.data?.length || 0;

    const percent = Math.round(
      completed / 365 * 100
    );

    /* Update dashboard values */

    setHTML(
      'dashboardCompleted',
      `${completed} <em>/ 365</em>`
    );

    setText(
      'dashboardStreak',
      `${streak} days`
    );

    setHTML(
      'dashboardStreakLarge',
      `${streak} <small>day streak</small>`
    );

    setText(
      'dashboardNotes',
      String(noteCount)
    );

    setText(
      'dashboardPercent',
      `${percent}%`
    );

    const progressBar = document.getElementById(
      'dashboardProgress'
    );

    if (progressBar) {

      progressBar.style.width =
        `${Math.min(percent, 100)}%`;

      progressBar.setAttribute(
        'aria-valuenow',
        String(Math.min(percent, 100))
      );

    }

    setText(
      'dashboardProgressText',
      `${completed} of 365 daily studies completed`
    );

  } catch (error) {

    console.error('Dashboard data:', error);

    toast(friendlyAuthError(error));

  }

}


/* =========================================================
   BIBLE VERSE OF THE DAY
   ========================================================= */

export async function loadHomepageVerse() {

  const homeText = document.getElementById(
    'homeVerseText'
  );

  const dashboardText = document.getElementById(
    'dashboardVerseText'
  );

  // No verse section on this page.
  if (!homeText && !dashboardText) return;

  const homeReference = document.getElementById(
    'homeVerseReference'
  );

  const dashboardReference = document.getElementById(
    'dashboardVerseReference'
  );

  try {

    /*
      Get the chapter assigned to the current day.
      The reading plan uses Africa/Lagos dates.
    */

    const reference = todayPlanReference();

    const passage = await fetchChapterData(
      reference,
      'NKJV'
    );

    const verse = selectKeyVerse(passage.verses);

    if (!verse) {
      throw new Error('No verse was returned.');
    }

    const quote = `“${verse.text}”`;

    const verseReference =
      `${passage.reference}:${verse.number} (NKJV)`;

    /* Homepage verse */

    if (homeText) {
      homeText.textContent = quote;
    }

    if (homeReference) {
      homeReference.textContent = verseReference;
    }

    /* Dashboard verse */

    if (dashboardText) {
      dashboardText.textContent = quote;
    }

    if (dashboardReference) {
      dashboardReference.textContent = verseReference;
    }

    /*
      Prepare sharing text.
      The reference and translation appear below the verse.
    */

    const shareText = [
      'Bible Verse of the Day',
      '',
      quote,
      '',
      verseReference,
      '',
      window.location.origin
    ].join('\n');


    /* COPY VERSE */

    const copyButtons = [
      document.getElementById('copyHomeVerse'),
      document.getElementById('copyDashboardVerse')
    ].filter(Boolean);

    copyButtons.forEach(button => {

      button.onclick = async () => {

        try {

          await navigator.clipboard.writeText(shareText);

          toast('Verse copied successfully.');

        } catch (error) {

          toast('Unable to copy verse on this browser.');

        }

      };

    });


    /* SHARE VERSE */

    const shareButtons = [
      document.getElementById('shareHomeVerse'),
      document.getElementById('shareDashboardVerse')
    ].filter(Boolean);

    shareButtons.forEach(button => {

      button.onclick = async () => {

        try {

          if (navigator.share) {

            await navigator.share({
              title: 'Bible Verse of the Day',
              text: shareText
            });

          } else {

            await navigator.clipboard.writeText(shareText);

            toast('Verse copied. You can now share it.');

          }

        } catch (error) {

          if (error.name !== 'AbortError') {
            toast('Unable to share verse.');
          }

        }

      };

    });


    /* WHATSAPP SHARE */

    const whatsappButtons = [
      document.getElementById('whatsappHomeVerse'),
      document.getElementById('whatsappDashboardVerse')
    ].filter(Boolean);

    whatsappButtons.forEach(button => {

      button.onclick = () => {

        const url =
          `https://wa.me/?text=${encodeURIComponent(shareText)}`;

        window.open(
          url,
          '_blank',
          'noopener,noreferrer'
        );

      };

    });

  } catch (error) {

    console.error('Verse of the Day:', error);

    const message =
      error.message || 'Unable to load today’s verse.';

    if (homeText) {
      homeText.textContent = message;
    }

    if (dashboardText) {
      dashboardText.textContent = message;
    }

  }

}


/* =========================================================
   DASHBOARD INITIALISATION
   ========================================================= */

export async function initDashboard() {

  const hasDashboard =
    document.getElementById('dashboardCompleted');

  const hasHomepageVerse =
    document.getElementById('homeVerseText') ||
    document.getElementById('dashboardVerseText');

  const tasks = [];

  if (hasDashboard) {
    tasks.push(loadDashboardData());
  }

  if (hasHomepageVerse) {
    tasks.push(loadHomepageVerse());
  }

  await Promise.allSettled(tasks);

}


/* =========================================================
   PUBLIC API
   ========================================================= */

export {
  calculateStreak,
  getLagosDate
};
