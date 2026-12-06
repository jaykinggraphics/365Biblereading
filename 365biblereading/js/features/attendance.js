
/* =========================================================
   DAILY WORD — ATTENDANCE
   File: js/features/attendance.js

   Handles:
   - Marking daily attendance
   - Preventing duplicate attendance
   - Updating reading progress
   - Attendance success popup
   - Attendance history
   - Attendance percentage
   - Reading streak

   ========================================================= */

import { getSupabase } from '../supabase.js';

import {
  toast,
  friendlyAuthError,
  escapeHTML
} from '../helpers.js';

import {
  getStudyDetails
} from '../bible/reading-plan.js';


/* =========================================================
   DATE HELPERS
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


function formatLocalDate(date) {

  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, '0');

  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;

}


/* =========================================================
   CALCULATE ATTENDANCE STREAK
   ========================================================= */

export function calculateAttendanceStreak(dates) {

  const completedDates = new Set(
    (dates || []).filter(Boolean)
  );

  let currentDate = new Date(
    `${getLagosDate()}T12:00:00`
  );

  let dateKey = getLagosDate();

  /*
    If today has not been marked, begin checking from
    yesterday. This preserves an existing streak until
    the current day is completed.
  */

  if (!completedDates.has(dateKey)) {

    currentDate.setDate(
      currentDate.getDate() - 1
    );

    dateKey = formatLocalDate(currentDate);

  }

  let streak = 0;

  while (completedDates.has(dateKey)) {

    streak++;

    currentDate.setDate(
      currentDate.getDate() - 1
    );

    dateKey = formatLocalDate(currentDate);

  }

  return streak;

}


/* =========================================================
   GET CURRENT USER
   ========================================================= */

async function getCurrentUser() {

  const sb = await getSupabase();

  const {
    data,
    error
  } = await sb.auth.getSession();

  if (error) throw error;

  const user = data.session?.user;

  if (!user) {
    throw new Error('Please log in to continue.');
  }

  return {
    sb,
    user
  };

}


/* =========================================================
   SUCCESS POPUP
   ========================================================= */

function showAttendanceSuccess(chapter, studyDate) {

  // Prevent duplicate popups.
  document.getElementById(
    'attendanceSuccessOverlay'
  )?.remove();

  const overlay = document.createElement('div');

  overlay.id = 'attendanceSuccessOverlay';

  overlay.className = 'success-overlay';

  overlay.innerHTML = `
    <section
      class="success-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="attendanceSuccessTitle"
    >

      <button
        class="success-close"
        type="button"
        aria-label="Close"
      >
        ×
      </button>

      <div class="success-mark">
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d="m11 25 8 8 18-19"/>
        </svg>
      </div>

      <span class="success-label">
        ATTENDANCE CONFIRMED
      </span>

      <h2 id="attendanceSuccessTitle">
        Well done!
      </h2>

      <p>
        Your attendance has been saved successfully.
      </p>

      <div class="success-study">

        <span aria-hidden="true">📖</span>

        <div>
          <b>${escapeHTML(chapter)}</b>
          <small>${escapeHTML(studyDate)}</small>
        </div>

      </div>

      <button
        class="primary-btn success-continue"
        type="button"
      >
        Continue studying
      </button>

    </section>
  `;

  document.body.appendChild(overlay);

  const dismiss = () => {
    overlay.remove();
  };

  overlay.querySelector(
    '.success-close'
  ).addEventListener('click', dismiss);

  overlay.querySelector(
    '.success-continue'
  ).addEventListener('click', dismiss);

  overlay.addEventListener('click', event => {

    if (event.target === overlay) {
      dismiss();
    }

  });

}


/* =========================================================
   MARK ATTENDANCE
   ========================================================= */

export async function markAttendance() {

  const button = document.getElementById(
    'markAttendance'
  );

  if (button?.disabled) return;

  if (button) {

    button.disabled = true;

    button.textContent = 'Saving attendance...';

  }

  try {

    const {
      sb,
      user
    } = await getCurrentUser();

    const {
      studyDate,
      chapter
    } = getStudyDetails();

    /*
      Check whether attendance has already been recorded
      for this user and study date.
    */

    const {
      data: existing,
      error: findError
    } = await sb
      .from('attendance')
      .select('id')
      .eq('user_id', user.id)
      .eq('study_date', studyDate)
      .maybeSingle();

    if (findError) throw findError;


    /*
      Insert attendance only when it does not already exist.
    */

    if (!existing) {

      const {
        error
      } = await sb
        .from('attendance')
        .insert({

          user_id: user.id,

          study_date: studyDate,

          chapter_reference: chapter

        });

      if (error) throw error;

    }


    /*
      Update reading progress.

      The unique conflict target is user_id + study_date.
    */

    const {
      error: progressError
    } = await sb
      .from('reading_progress')
      .upsert({

        user_id: user.id,

        study_date: studyDate,

        chapter_reference: chapter,

        completed: true,

        completed_at: new Date().toISOString()

      }, {
        onConflict: 'user_id,study_date'
      });

    if (progressError) throw progressError;


    /*
      Update button and show success message.
    */

    if (button) {

      button.textContent = '✓ Attendance Marked';

    }

    showAttendanceSuccess(
      chapter,
      studyDate
    );


    /*
      Refresh attendance history if it is visible.
    */

    if (document.getElementById('attendanceHistory')) {
      await loadAttendancePage();
    }

  } catch (error) {

    console.error('Attendance error:', error);

    toast(friendlyAuthError(error));

    if (button) {

      button.disabled = false;

      button.textContent = '✓ Done – Mark My Attendance';

    }

  }

}


/* =========================================================
   LOAD ATTENDANCE HISTORY
   ========================================================= */

export async function loadAttendancePage() {

  const history = document.getElementById(
    'attendanceHistory'
  );

  if (!history) return;

  try {

    const {
      sb,
      user
    } = await getCurrentUser();


    const {
      data,
      error
    } = await sb
      .from('attendance')
      .select('study_date,chapter_reference,created_at')
      .eq('user_id', user.id)
      .order('study_date', {
        ascending: false
      });

    if (error) throw error;


    const rows = data || [];

    const count = rows.length;


    /* Attendance count */

    const countElement = document.getElementById(
      'attendanceCount'
    );

    if (countElement) {

      countElement.textContent = `${count} / 365`;

    }


    /* Attendance percentage */

    const rateElement = document.getElementById(
      'attendanceRate'
    );

    if (rateElement) {

      rateElement.textContent =
        `${Math.round(count / 365 * 100)}%`;

    }


    /* Attendance history */

    if (rows.length) {

      history.innerHTML = rows.map(row => `

        <div class="side-item">

          <span aria-hidden="true">✓</span>

          <div>

            <b>
              ${escapeHTML(
                row.chapter_reference || 'Bible study'
              )}
            </b>

            <small>
              ${escapeHTML(row.study_date)}
            </small>

          </div>

        </div>

      `).join('');

    } else {

      history.textContent =
        'No attendance has been recorded yet.';

    }


    /* Reading streak */

    const streak = calculateAttendanceStreak(
      rows.map(row => row.study_date)
    );

    const streakElement = document.getElementById(
      'attendanceStreak'
    );

    if (streakElement) {

      streakElement.textContent = `${streak} days`;

    }


    /* Update mark attendance button if already marked today */

    const today = getLagosDate();

    const markedToday = rows.some(
      row => row.study_date === today
    );

    const button = document.getElementById(
      'markAttendance'
    );

    if (button && markedToday) {

      button.disabled = true;

      button.textContent = '✓ Attendance Marked';

    }

  } catch (error) {

    console.error('Attendance history:', error);

    history.textContent = friendlyAuthError(error);

  }

}


/* =========================================================
   INITIALISE ATTENDANCE
   ========================================================= */

export function initAttendance() {

  const button = document.getElementById(
    'markAttendance'
  );

  if (button) {

    button.addEventListener('click', markAttendance);

  }

  if (document.getElementById('attendanceHistory')) {

    loadAttendancePage();

  }

}


/* =========================================================
   PUBLIC API
   ========================================================= */

export {
  getLagosDate
};
