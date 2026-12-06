
/* =========================================================
   DAILY WORD — MAIN APPLICATION
   File: js/app.js
   ========================================================= */

import { getSupabase } from './supabase.js';

import {
  escapeHTML,
  toast,
  friendlyAuthError
} from './helpers.js';

import {
  loginForm,
  handleLoginSubmit
} from './auth/login.js';

import {
  registerForm,
  handleRegisterSubmit
} from './auth/register.js';

import {
  verificationPage,
  handleOtpVerification,
  handleResendCode
} from './auth/verification.js';

import {
  BIBLE_BOOKS,
  MONTHS,
  MONTH_STYLES,
  chapterAt,
  rangeForMonth,
  getStudyDetails,
  getAvailableMonthIndex,
  isMonthAvailable
} from './bible/reading-plan.js';

import {
  createBibleReader
} from './bible/reader.js';

import {
  loadDailyChapterStudy,
  loadDailyNote,
  saveDailyNote,
  initDailyStudy
} from './features/daily-study.js';

import {
  loadHomepageVerse,
  loadDashboardData,
  initDashboard
} from './features/dashboard.js';

import {
  initAttendance
} from './features/attendance.js';

import {
  initNotes
} from './features/notes.js';

import {
  initQuiz
} from './features/quiz.js';

import {
  initCommunity
} from './features/community.js';

import {
  initProfile,
  loadProfileDetails
} from './features/profile.js';


/* =========================================================
   APPLICATION SETUP
   ========================================================= */

const app = document.getElementById('app');

const page =
  document.body.dataset.page || 'landing';

const inSub =
  location.pathname.includes('/pages/') ||
  location.pathname.includes('/auth/');

const base = inSub ? '../' : '';

let currentUser = null;

const url = key => ({
  home: base + 'index.html',
  dashboard: base + 'pages/dashboard.html',
  study: base + 'pages/study.html',
  month: base + 'pages/month.html',
  day: base + 'pages/day.html',
  quiz: base + 'pages/quiz.html',
  notes: base + 'pages/notes.html',
  attendance: base + 'pages/attendance.html',
  community: base + 'pages/community.html',
  profile: base + 'pages/profile.html',
  login: base + 'auth/login.html',
  register: base + 'auth/register.html',
  verify: base + 'auth/verify.html'
})[key] || base + 'index.html';


/* =========================================================
   ICONS
   ========================================================= */

const icon = {
  home: '<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/></svg>',

  study: '<svg viewBox="0 0 24 24"><path d="M3 5.5A3.5 3.5 0 0 1 6.5 2H12v19H6.5A3.5 3.5 0 0 0 3 24zM21 5.5A3.5 3.5 0 0 0 17.5 2H12v19h5.5a3.5 3.5 0 0 1 3.5 2z"/></svg>',

  notes: '<svg viewBox="0 0 24 24"><path d="M6 3h12a2 2 0 0 1 2 2v16H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm3 5h7m-7 4h7m-7 4h5"/></svg>',

  attendance: '<svg viewBox="0 0 24 24"><path d="M8 4h11a2 2 0 0 1 2 2v15H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1m2-2h6v5H8zM7 13l2 2 4-4"/></svg>',

  community: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 4.8a3.5 3.5 0 0 1 0 6.4m2 3a5.5 5.5 0 0 1 4 5.3V21"/></svg>',

  profile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>'
};


/* =========================================================
   THEME
   ========================================================= */

function currentLogoPath() {
  const mode =
    document.documentElement.dataset.theme ||
    localStorage.getItem('dw-theme') ||
    'light';

  return `${base}assets/${mode === 'dark' ? 'logo1.png' : 'logo2.png'}`;
}


function refreshThemeLogos() {
  const src = currentLogoPath();

  document.querySelectorAll('[data-theme-logo]').forEach(img => {
    img.src = src;
  });
}


function theme() {
  let selected =
    localStorage.getItem('dw-theme') || 'light';

  document.documentElement.dataset.theme = selected;

  refreshThemeLogos();

  const button = document.getElementById('themeToggle');

  if (!button) return;

  const updateButton = () => {
    button.setAttribute(
      'aria-label',
      selected === 'dark'
        ? 'Switch to light mode'
        : 'Switch to dark mode'
    );

    button.setAttribute(
      'aria-pressed',
      selected === 'dark' ? 'true' : 'false'
    );
  };

  updateButton();

  button.onclick = () => {
    selected =
      selected === 'dark' ? 'light' : 'dark';

    document.documentElement.dataset.theme = selected;

    localStorage.setItem('dw-theme', selected);

    refreshThemeLogos();

    updateButton();
  };
}


/* =========================================================
   NAVIGATION
   ========================================================= */

const titles = {
  dashboard: 'Home',
  study: 'Bible Study',
  month: 'January 2027',
  day: 'Daily Study',
  quiz: 'Daily Quiz',
  notes: 'My Notes',
  attendance: 'Attendance',
  community: 'Community',
  profile: 'Profile'
};


function navLink(key, label) {
  const navIcon =
    icon[key] || (key === 'dashboard' ? icon.home : '');

  return `
    <a class="nav-link ${page === key ? 'active' : ''}"
       href="${url(key)}">
      ${navIcon}
      <span>${label}</span>
    </a>
  `;
}


/* =========================================================
   APPLICATION SHELL
   ========================================================= */

function shell(content) {
  const nav = [
    ['dashboard', 'Home'],
    ['study', 'Study'],
    ['notes', 'Notes'],
    ['attendance', 'Attend'],
    ['community', 'Community']
  ];

  app.innerHTML = `
    <div class="app-layout">

      <aside class="sidebar">

        <a class="brand" href="${url('home')}">
          <img data-theme-logo
               src="${base}assets/logo2.png"
               alt="365 Bible Reading">
        </a>

        <div class="nav-caption">YOUR SPACE</div>

        <nav>
          ${nav.map(item => navLink(...item)).join('')}
        </nav>

        <a class="profile-shortcut" href="${url('profile')}">
          <span class="avatar-placeholder">${icon.profile}</span>
          <span>
            <b>My profile</b>
            <small>Account settings</small>
          </span>
        </a>

      </aside>

      <main class="main">

        <header class="topbar">

          <a class="top-brand-mobile"
             href="${url('home')}"
             aria-label="Return to homepage">
            <img data-theme-logo
                 src="${base}assets/logo2.png"
                 alt="365 Bible Reading">
          </a>

          <div class="top-title">
            ${titles[page] || '365 Bible Reading'}
          </div>

          <div class="top-actions">

            <button class="theme-toggle"
                    id="themeToggle"
                    type="button"
                    aria-label="Switch colour theme">
              <span class="sun">☼</span>
              <span class="moon">☾</span>
            </button>

            <a class="top-avatar"
               href="${url('profile')}"
               aria-label="Open profile">
              <span>${icon.profile}</span>
            </a>

            <button class="secondary-btn top-logout"
                    id="topLogoutButton"
                    type="button">
              Log out
            </button>

          </div>

        </header>

        <section class="content">
          ${content}
        </section>

      </main>

      <nav class="bottom-nav">
        ${nav.map(item => navLink(...item)).join('')}
      </nav>

    </div>
  `;

  theme();
}


/* =========================================================
   PUBLIC HOMEPAGE
   ========================================================= */

function landing() {
  return `
    <div class="public-nav">

      <a class="brand" href="${url('home')}">
        <img data-theme-logo
             src="assets/logo2.png"
             alt="365 Bible Reading">
      </a>

      <div id="publicAuthActions">

        <button class="theme-toggle"
                id="themeToggle"
                type="button"
                aria-label="Switch colour theme">
          <span class="sun">☼</span>
          <span class="moon">☾</span>
        </button>

        <a class="login-link" href="${url('login')}">
          Log in
        </a>

        <a class="primary-btn" href="${url('register')}">
          Create account
        </a>

      </div>

    </div>

    <main class="public-main">

      <section class="public-hero">

        <div class="public-copy">

          <span class="eyebrow">
            A 365-DAY JOURNEY THROUGH SCRIPTURE
          </span>

          <h1>
            Grow deeper in God's Word, one day at a time.
          </h1>

          <p>
            Make space for Scripture every day. Read a chapter,
            understand its message, reflect honestly and grow
            alongside a community of fellow readers.
          </p>

          <div class="hero-actions" id="publicHeroAuthActions">

            <a class="primary-btn" href="${url('register')}">
              Create your account
            </a>

            <a class="secondary-btn" href="${url('login')}">
              I already have an account
            </a>

          </div>

          <div class="trust-line">
            <span>365 daily readings</span>
            <span>·</span>
            <span>Personal reflections</span>
            <span>·</span>
            <span>Grow together</span>
          </div>

        </div>

        <div class="public-image">
          <img
            src="https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=1100&auto=format&fit=crop&q=85"
            alt="An open Bible in warm natural light">
        </div>

      </section>


      <section class="card verse-card public-verse-card">

        <div class="section-heading">
          <h2>Bible Verse of the Day</h2>
        </div>

        <blockquote id="homeVerseText">
          Loading today's Scripture...
        </blockquote>

        <div class="verse-reference-box"
             id="homeVerseReference">
          Loading...
        </div>

        <div class="hero-actions">
          <button class="secondary-btn"
                  type="button"
                  id="copyHomeVerse">
            Copy verse
          </button>

          <button class="secondary-btn"
                  type="button"
                  id="shareHomeVerse">
            Share verse
          </button>
        </div>

      </section>


      <section class="public-features">

        <div>
          <span class="feature-icon">${icon.study}</span>
          <h3>Daily Bible study</h3>
          <p>
            Follow a clear, chapter-by-chapter reading journey
            through the Bible.
          </p>
        </div>

        <div>
          <span class="feature-icon">${icon.notes}</span>
          <h3>Personal notes</h3>
          <p>
            Keep your private insights, questions and lessons
            in one place.
          </p>
        </div>

        <div>
          <span class="feature-icon">${icon.community}</span>
          <h3>A growing community</h3>
          <p>
            Share encouragement and learn from fellow readers.
          </p>
        </div>

      </section>


      <section class="public-community">

        <div>
          <span class="eyebrow">GROW TOGETHER</span>

          <h2>A shared journey through God's Word</h2>

          <p>
            Registered members can choose to share written
            reflections with the community. Public reflections
            can be explored without an account.
          </p>
        </div>

        <div class="empty-reflections">

          <span class="feature-icon">${icon.community}</span>

          <b>Community reflections</b>

          <div id="communityList">
            Loading reflections...
          </div>

          <a class="secondary-btn" href="${url('community')}">
            Explore community
          </a>

        </div>

      </section>

    </main>

    <footer class="public-footer">

      <a class="brand" href="${url('home')}">
        <img data-theme-logo
             src="assets/logo2.png"
             alt="365 Bible Reading">
      </a>

      <span>2027 Bible Study Journey</span>

    </footer>
  `;
}


/* =========================================================
   DASHBOARD
   ========================================================= */

function dashboard() {
  return `
    <div class="welcome">

      <div>
        <div class="eyebrow">
          YOUR 2027 BIBLE STUDY JOURNEY
        </div>

        <h1>Welcome back</h1>

        <p>Make a little room for God's Word today.</p>
      </div>

      <span class="date-pill">365 days in the Word</span>

    </div>


    <div class="stats">

      <article class="card stat">
        <span class="stat-symbol">${icon.study}</span>
        <div>
          <small>Studies completed</small>
          <strong id="dashboardCompleted">0 <em>/ 365</em></strong>
        </div>
      </article>

      <article class="card stat">
        <span class="stat-symbol">${icon.attendance}</span>
        <div>
          <small>Attendance streak</small>
          <strong id="dashboardStreak">0 days</strong>
        </div>
      </article>

      <article class="card stat">
        <span class="stat-symbol">${icon.notes}</span>
        <div>
          <small>My reflections</small>
          <strong id="dashboardNotes">0</strong>
        </div>
      </article>

    </div>


    <div class="home-grid">

      <div class="main-stack">

        <section class="hero">

          <div class="hero-image"></div>

          <div class="hero-content">

            <span class="hero-kicker">
              YOUR DAILY ENCOUNTER
            </span>

            <h2>Grow deeper<br>in the Word.</h2>

            <p>
              Today's reading is waiting for you. Take a moment,
              be still, and let Scripture speak.
            </p>

            <a class="white-btn" href="${url('study')}">
              Explore Bible study
            </a>

          </div>

        </section>


        <section class="card progress-card">

          <div class="section-heading">
            <h2>Your reading journey</h2>
            <span class="soft-tag">2027 plan</span>
          </div>

          <p>
            Your progress will appear here as you complete
            daily studies.
          </p>

          <div class="progress-meta">
            <span>Overall progress</span>
            <b id="dashboardPercent">0%</b>
          </div>

          <div class="progress">
            <i id="dashboardProgress" style="width:0%"></i>
          </div>

          <div class="muted-row">
            <span id="dashboardProgressText">
              0 of 365 daily studies completed
            </span>

            <a href="${url('attendance')}">
              View attendance
            </a>
          </div>

        </section>


        <section class="card verse-card">

          <div class="section-heading">
            <h2>Bible Verse of the Day</h2>
          </div>

          <blockquote id="dashboardVerseText">
            Loading today's Scripture...
          </blockquote>

          <div class="verse-reference-box"
               id="dashboardVerseReference">
            Loading...
          </div>

        </section>

      </div>


      <div class="side-stack">

        <section class="card consistency">

          <div class="section-heading">
            <h2>Your consistency</h2>
            <span class="soft-tag">Your journey</span>
          </div>

          <strong class="streak-number"
                  id="dashboardStreakLarge">
            0 <small>day streak</small>
          </strong>

          <p>Your attendance history will build here.</p>

          <div class="week">
            ${['M','T','W','T','F','S','S']
              .map(day => `<span>${day}</span>`).join('')}
          </div>

        </section>


        <section class="card community-card">

          <div class="section-heading">
            <h2>Community reflections</h2>
            <a href="${url('community')}">Explore</a>
          </div>

          <div class="empty-inline">
            View shared reflections from the community.
          </div>

        </section>

      </div>

    </div>
  `;
}


/* =========================================================
   MONTH SELECTION
   ========================================================= */

function study() {
  const email = currentUser?.email || '';

  const activeMonth = getAvailableMonthIndex(email);

  return `
    <div class="page-intro">

      <span class="eyebrow">YOUR 2027 READING PLAN</span>

      <h1>Choose a month</h1>

      <p>
        Read through the Bible in order, one chapter each day.
      </p>

    </div>

    <div class="month-list">

      ${MONTHS.map((month, index) => {

        const available =
          isMonthAvailable(index, email);

        return `
          <a
            class="month-row ${available ? 'available' : 'locked'}"
            style="--month-gradient:linear-gradient(105deg,${MONTH_STYLES[index]})"
            href="${available ? url('month') + '?m=' + index : '#'}"
            data-month="${index}"
            ${available ? '' : 'aria-disabled="true"'}>

            <div class="month-row-main">

              <div class="month-title-line">
                <h2>${month}</h2>

                <span class="month-status">
                  ${available ? '✓ Available' : '♙ Not started'}
                </span>
              </div>

              <p>${rangeForMonth(index)}</p>

            </div>

            <span class="month-chevron">›</span>

          </a>
        `;

      }).join('')}

    </div>

    <div class="notice">
      <span>ⓘ</span>
      <p>
        Each month opens at 12:00 AM Africa/Lagos time.
        Once unlocked, it stays available.
      </p>
    </div>
  `;
}


/* =========================================================
   DAILY READINGS
   ========================================================= */

function month() {
  const params = new URLSearchParams(location.search);

  const mi = Math.max(
    0,
    Math.min(11, Number(params.get('m') || 0))
  );

  const selectedMonth = MONTHS[mi];

  const days = new Date(2027, mi + 1, 0).getDate();

  return `
    <div class="page-intro">

      <a class="back-link" href="${url('study')}">
        All months
      </a>

      <span class="eyebrow">2027 BIBLE READING PLAN</span>

      <h1>${selectedMonth} 2027</h1>

      <p>${rangeForMonth(mi)}</p>

    </div>


    <div class="day-list">

      ${Array.from({ length: days }, (_, index) => {

        const day = index + 1;

        const date = new Date(2027, mi, day);

        const available =
          isMonthAvailable(mi, currentUser?.email || '') &&
          new Date() >= date;

        const isToday =
          new Date().toDateString() === date.toDateString();

        const reference = chapterAt(
          Math.floor(
            (date - new Date(2027, 0, 1)) / 86400000
          ) + 1
        );

        return `
          <a
            class="day-row ${available ? 'day-open' : 'day-locked'}"
            href="${available ? url('day') + '?m=' + mi + '&d=' + day : '#'}"
            ${available ? '' : 'aria-disabled="true"'}>

            <span class="day-number">
              ${String(day).padStart(2, '0')}
            </span>

            <span class="day-detail">
              <b>${selectedMonth} ${day}</b>
              <small>${reference}</small>
            </span>

            <span class="day-status">
              ${available
                ? (isToday ? 'Today · Read' : 'Available')
                : 'Locked'}
            </span>

          </a>
        `;

      }).join('')}

    </div>


    <div class="notice">
      <span>ⓘ</span>
      <p>
        Future daily sessions unlock at midnight Africa/Lagos time.
        Previous sessions remain available.
      </p>
    </div>
  `;
}


/* =========================================================
   DAILY STUDY PAGE
   ========================================================= */

function day() {
  const { mi, d, chapter: reference } = getStudyDetails();

  const dayNumber =
    Math.floor(
      (new Date(2027, mi, d) - new Date(2027, 0, 1)) / 86400000
    ) + 1;

  return `
    <div class="page-intro">

      <a class="back-link" href="${url('month')}?m=${mi}">
        ${MONTHS[mi]} readings
      </a>

      <span class="eyebrow">
        DAY ${dayNumber} · ${MONTHS[mi].toUpperCase()} ${d}, 2027
      </span>

      <h1>Today's Bible study</h1>

      <p>${escapeHTML(reference)} · Daily chapter reading</p>

    </div>


    <section class="chapter-banner">

      <div>
        <span class="banner-label">TODAY'S SCRIPTURE</span>

        <h2>${MONTHS[mi]} ${d}</h2>

        <p>${escapeHTML(reference)}</p>

        <button class="white-btn" id="openBible" type="button">
          Read ${escapeHTML(reference)}
        </button>
      </div>

      <div class="banner-art">${icon.study}</div>

    </section>


    <div class="lesson-layout">

      <div class="lesson-main">

        <article class="card">
          <div class="section-heading">
            <h2>Chapter overview</h2>
            <span class="soft-tag">${escapeHTML(reference)}</span>
          </div>
          <div id="dailyChapterOverview">
            Loading the chapter from Scripture...
          </div>
        </article>


        <article class="card">
          <div class="section-heading">
            <h2>Key verse</h2>
            <span class="soft-tag">${escapeHTML(reference)}</span>
          </div>
          <blockquote class="key-verse" id="dailyKeyVerse">
            Loading key verse...
          </blockquote>
          <small class="muted" id="dailyKeyVerseReference">
            King James Version
          </small>
        </article>


        <article class="card">
          <div class="section-heading">
            <h2>Study and understanding</h2>
            <span class="soft-tag">${escapeHTML(reference)}</span>
          </div>
          <div id="dailyStudyExplanation">
            Loading chapter study...
          </div>
        </article>


        <article class="card">
          <div class="section-heading">
            <h2>Reflection questions</h2>
            <span class="soft-tag">Take time to reflect</span>
          </div>
          <div id="dailyReflectionQuestions">
            Loading reflection questions...
          </div>
        </article>


        <article class="card">
          <div class="section-heading">
            <h2>My private notes</h2>
            <span class="soft-tag">Private</span>
          </div>

          <textarea
            class="field"
            id="dailyNote"
            rows="4"
            placeholder="Write what stood out to you...">
          </textarea>

          <button class="secondary-btn"
                  id="saveDailyNote"
                  type="button">
            Save note
          </button>
        </article>


        <article class="card">
          <div class="section-heading">
            <h2>Daily quiz</h2>
            <span class="soft-tag">Chapter-based questions</span>
          </div>

          <p>
            Test your understanding of ${escapeHTML(reference)}.
            You need at least 70% to pass.
          </p>

          <a class="primary-btn"
             href="${url('quiz')}?m=${mi}&d=${d}">
            Start daily quiz
          </a>
        </article>


        <article class="card attendance-panel">

          <div>
            <h2>Have you completed today's study?</h2>
            <p>
              Mark your attendance after completing the reading
              and reflection.
            </p>
          </div>

          <button class="primary-btn" id="markAttendance">
            ✓ Done – Mark My Attendance
          </button>

        </article>

      </div>


      <aside class="lesson-side card">

        <h2>Today's study</h2>

        <div class="side-item">
          <span>01</span>
          <div>
            <b>Read the chapter</b>
            <small>${escapeHTML(reference)}</small>
          </div>
        </div>

        <div class="side-item">
          <span>02</span>
          <div>
            <b>Understand the passage</b>
            <small>Chapter overview and context</small>
          </div>
        </div>

        <div class="side-item">
          <span>03</span>
          <div>
            <b>Reflect</b>
            <small>Consider the questions</small>
          </div>
        </div>

        <div class="side-item">
          <span>04</span>
          <div>
            <b>Take the quiz</b>
            <small>Questions from this chapter</small>
          </div>
        </div>

      </aside>

    </div>


    <div class="modal-backdrop" id="bibleModal">

      <section class="reader-modal"
               role="dialog"
               aria-modal="true"
               aria-label="Bible reader">

        <header class="reader-head">

          <div>
            <span class="eyebrow">HOLY BIBLE</span>
            <h2 id="readerChapterTitle">
              ${escapeHTML(reference)}
            </h2>
          </div>

          <button class="close-reader"
                  id="closeBible"
                  type="button"
                  aria-label="Close Bible reader">
            ×
          </button>

        </header>


        <div class="translation-tabs"
             id="bibleTranslationTabs"
             role="tablist"
             aria-label="Bible translations">
        </div>


        <div class="bible-selectors">

          <label>
            Book
            <select id="bibleBook">
              <option>Loading books...</option>
            </select>
          </label>

          <label>
            Chapter
            <select id="bibleChapter">
              <option>1</option>
            </select>
          </label>

        </div>


        <div class="reader-tools">

          <label>
            Font
            <select id="readerFont">
              <option value="Ranade">Ranade</option>
              <option value="Georgia">Georgia</option>
              <option value="Arial">Arial</option>
              <option value="Verdana">Verdana</option>
              <option value="Palatino Linotype">Palatino Linotype</option>
              <option value="Times New Roman">Times New Roman</option>
              <option value="Trebuchet MS">Trebuchet MS</option>
              <option value="Tahoma">Tahoma</option>
              <option value="Garamond">Garamond</option>
              <option value="Courier New">Courier New</option>
            </select>
          </label>


          <label>
            Text
            <button type="button" id="fontDown">−</button>
            <b id="fontSize">18</b>
            <button type="button" id="fontUp">+</button>
          </label>


          <label>
            Highlight
            <input type="color"
                   id="highlightColor"
                   value="#ffe27a">
          </label>

        </div>


        <div class="reader-body" id="readerBody">
          <div class="reader-loading">
            Open the reader to load Scripture.
          </div>
        </div>


        <div id="readerCopyright"
             class="reader-copyright"
             hidden>
        </div>


        <footer class="reader-footer">

          <div class="reader-navigation">
            <button type="button"
                    class="secondary-btn"
                    id="previousChapter"
                    disabled>
              Previous
            </button>
          </div>

          <span>
            Tap a verse to bookmark it. Select text to highlight it.
          </span>

        </footer>

      </section>

    </div>
  `;
}


/* =========================================================
   QUIZ PAGE
   ========================================================= */

function quiz() {
  const { mi, d, chapter } = getStudyDetails();

  return `
    <div class="page-intro">

      <a class="back-link" href="${url('day')}?m=${mi}&d=${d}">
        Back to daily study
      </a>

      <span class="eyebrow">
        ${escapeHTML(chapter).toUpperCase()} · DAILY ASSESSMENT
      </span>

      <h1>Test your understanding</h1>

      <p>
        Questions from today's assigned chapter · Pass mark: 70%.
      </p>

    </div>

    <div id="quizLoading" class="card">
      Preparing questions from ${escapeHTML(chapter)}...
    </div>

    <form id="quizForm" class="quiz-list" hidden></form>

    <div id="quizResult" class="result-modal" hidden></div>
  `;
}


/* =========================================================
   OTHER PAGES
   ========================================================= */

function generic() {

  if (page === 'notes') {
    return `
      <div class="page-intro">
        <h1>My Notes</h1>
        <p>Your private thoughts and discoveries from Scripture.</p>
      </div>

      <div class="card">

        <label class="form-label">Study reference</label>

        <input class="field"
               id="noteReference"
               placeholder="e.g. Genesis 1">

        <label class="form-label">Your note</label>

        <textarea class="field"
                  id="noteContent"
                  rows="7"
                  placeholder="Write your thoughts here...">
        </textarea>

        <button class="primary-btn"
                id="saveNote"
                type="button">
          Save note
        </button>

      </div>

      <div id="notesList"></div>
    `;
  }


  if (page === 'attendance') {
    return `
      <div class="page-intro">
        <h1>My Attendance</h1>
        <p>Your study attendance history.</p>
      </div>

      <div class="stats">

        <div class="card stat">
          <span class="stat-symbol">${icon.attendance}</span>
          <div>
            <small>Days attended</small>
            <strong id="attendanceCount">0 / 365</strong>
          </div>
        </div>

        <div class="card stat">
          <span class="stat-symbol">↗</span>
          <div>
            <small>Current streak</small>
            <strong id="attendanceStreak">0 days</strong>
          </div>
        </div>

        <div class="card stat">
          <span class="stat-symbol">%</span>
          <div>
            <small>Attendance rate</small>
            <strong id="attendanceRate">0%</strong>
          </div>
        </div>

      </div>

      <div class="card">
        <h2>Attendance history</h2>
        <div id="attendanceHistory" class="muted">
          Loading attendance...
        </div>
      </div>
    `;
  }


  if (page === 'community') {
    return `
      <div class="page-intro">
        <h1>Community</h1>
        <p>
          Read public reflections and share what stood out in your study.
        </p>
      </div>

      <div class="card" id="communityComposer" hidden>

        <h2>Share a reflection</h2>

        <label class="form-label" for="communityReference">
          Study reference
        </label>

        <input class="field"
               id="communityReference"
               placeholder="e.g. Genesis 1"
               required>

        <label class="form-label" for="communityContent">
          Your reflection
        </label>

        <textarea class="field"
                  id="communityContent"
                  rows="5"
                  placeholder="Share what you learned..."
                  required>
        </textarea>

        <button class="primary-btn"
                id="publishReflection"
                type="button">
          Share reflection
        </button>

      </div>


      <div class="card" id="communityJoinPrompt" hidden>

        <h2>Join the conversation</h2>

        <p>
          Create an account or log in to share your own Bible reflections.
        </p>

        <a class="primary-btn" href="${url('register')}">
          Create account
        </a>

        <a class="secondary-btn" href="${url('login')}">
          Log in
        </a>

      </div>


      <div class="card">

        <h2>Community reflections</h2>

        <div id="communityList">
          Loading reflections...
        </div>

      </div>
    `;
  }


  return `
    <div class="page-intro">
      <h1>Profile settings</h1>
      <p>
        Manage your personal information and account preferences.
      </p>
    </div>

    <form class="card profile-form" id="profileForm">

      <div class="avatar-placeholder large" id="profileAvatar">
        ${icon.profile}
      </div>

      <label class="form-label" for="profileFullName">
        Full name
      </label>

      <input class="field"
             id="profileFullName"
             placeholder="Your full name">

      <label class="form-label" for="profileUsername">
        Username
      </label>

      <input class="field"
             id="profileUsername"
             placeholder="Choose a unique username">

      <label class="form-label" for="profileEmail">
        Email address
      </label>

      <input class="field"
             id="profileEmail"
             type="email"
             placeholder="you@example.com"
             disabled>

      <small id="profileCreatedAt"></small>

      <button class="primary-btn"
              id="saveProfile"
              type="submit">
        Save changes
      </button>

      <button class="secondary-btn"
              id="logoutButton"
              type="button">
        Log out
      </button>

    </form>
  `;
}


/* =========================================================
   AUTHENTICATION AND SESSION
   ========================================================= */

const IDLE_LIMIT_MS = 3 * 60 * 60 * 1000;
const IDLE_KEY = 'dw-last-activity';

let idleTimer = null;


function startIdleTimeout(sb) {
  const now = Date.now();

  const last = Number(
    localStorage.getItem(IDLE_KEY) || now
  );

  if (now - last >= IDLE_LIMIT_MS) {
    sb.auth.signOut().finally(() => {
      location.replace(url('login'));
    });

    return;
  }

  const reset = () => {
    clearTimeout(idleTimer);

    const elapsed =
      Date.now() -
      Number(localStorage.getItem(IDLE_KEY) || Date.now());

    idleTimer = setTimeout(async () => {
      await sb.auth.signOut();

      localStorage.removeItem(IDLE_KEY);

      location.replace(url('login'));

    }, Math.max(0, IDLE_LIMIT_MS - elapsed));
  };

  const markActivity = () => {
    localStorage.setItem(IDLE_KEY, String(Date.now()));
    reset();
  };

  [
    'click',
    'keydown',
    'mousemove',
    'scroll',
    'touchstart'
  ].forEach(type => {
    document.addEventListener(type, markActivity, {
      passive: true
    });
  });

  window.addEventListener('storage', event => {
    if (event.key === IDLE_KEY) reset();
  });

  reset();
}


async function performLogout() {
  const sb = await getSupabase();

  const { error } = await sb.auth.signOut();

  if (error) {
    toast(friendlyAuthError(error));
    return;
  }

  localStorage.removeItem(IDLE_KEY);

  location.replace(url('home'));
}


/* =========================================================
   RENDER PAGE
   ========================================================= */

function renderPage() {

  if (!app) return;

  if (page === 'landing') {
    app.innerHTML = landing();
    return;
  }

  if (page === 'login') {
    app.innerHTML = loginForm(url, base);
    return;
  }

  if (page === 'register') {
    app.innerHTML = registerForm(url, base);
    return;
  }

  if (page === 'verify') {
    app.innerHTML = verificationPage(url, base);
    return;
  }

  let content = '';

  switch (page) {

    case 'dashboard':
      content = dashboard();
      break;

    case 'study':
      content = study();
      break;

    case 'month':
      content = month();
      break;

    case 'day':
      content = day();
      break;

    case 'quiz':
      content = quiz();
      break;

    default:
      content = generic();
      break;
  }

  shell(content);
}


/* =========================================================
   BIBLE READER
   ========================================================= */

let bibleReader = null;


function initialiseBibleReader() {
  if (!document.getElementById('bibleModal')) return;

  bibleReader = createBibleReader({
    getDailyChapter: () => getStudyDetails().chapter,

    onBookmarkVerse: async (number, text, chapter) => {
      try {
        const sb = await getSupabase();

        const {
          data: userData,
          error: userError
        } = await sb.auth.getUser();

        if (userError) throw userError;

        const user = userData.user;

        if (!user) {
          toast('Please log in to bookmark verses.');
          return;
        }

        const verseReference = `${chapter}:${number}`;

        const {
          data: existing,
          error: checkError
        } = await sb
          .from('bookmarks')
          .select('id')
          .eq('user_id', user.id)
          .eq('chapter_reference', chapter)
          .eq('verse_reference', verseReference)
          .maybeSingle();

        if (checkError) throw checkError;

        if (existing) {
          toast('This verse is already in your bookmarks.');
          return;
        }

        const { error } = await sb
          .from('bookmarks')
          .insert({
            user_id: user.id,
            chapter_reference: chapter,
            verse_reference: verseReference,
            verse_text: text
          });

        if (error) throw error;

        toast('Verse bookmarked successfully.');

      } catch (error) {
        toast(friendlyAuthError(error));
      }
    },

    onEscape: () => {}
  });

  bibleReader.init();
}


/* =========================================================
   PAGE INITIALISATION
   ========================================================= */

function initialisePageFeatures() {

  theme();

  if (page === 'landing') {
    loadHomepageVerse();
    return;
  }

  if (page === 'dashboard') {
    initDashboard();
    loadHomepageVerse();
    loadDashboardData();
    return;
  }

  if (page === 'day') {
    initDailyStudy();
    loadDailyNote();
    loadDailyChapterStudy();

    initialiseBibleReader();

    initAttendance();

    const saveButton =
      document.getElementById('saveDailyNote');

    if (saveButton) {
      saveButton.addEventListener('click', saveDailyNote);
    }

    return;
  }

  if (page === 'attendance') {
    initAttendance();
    return;
  }

  if (page === 'notes') {
    initNotes();
    return;
  }

  if (page === 'quiz') {
    initQuiz();
    return;
  }

  if (page === 'community') {
    initCommunity();
    return;
  }

  if (page === 'profile') {
    initProfile();
    return;
  }

  if (page === 'login') {
    const form = document.getElementById('authForm');

    if (form) {
      form.addEventListener('submit', event => {
        handleLoginSubmit(event, url);
      });
    }

    return;
  }

  if (page === 'register') {
    const form = document.getElementById('authForm');

    if (form) {
      form.addEventListener('submit', event => {
        handleRegisterSubmit(event, url);
      });
    }

    return;
  }

  if (page === 'verify') {
    const form = document.getElementById('verifyForm');

    if (form) {
      form.addEventListener('submit', event => {
        handleOtpVerification(event, url);
      });
    }

    const resend = document.getElementById('resendCode');

    if (resend) {
      resend.addEventListener('click', handleResendCode);
    }
  }
}


/* =========================================================
   AUTHENTICATION CHECK
   ========================================================= */

async function checkAuthentication() {

  const isPublic =
    page === 'landing' ||
    page === 'community';

  const isAuthPage = [
    'login',
    'register',
    'verify'
  ].includes(page);

  try {

    const sb = await getSupabase();

    const {
      data,
      error
    } = await sb.auth.getSession();

    if (error) throw error;

    const session = data.session;

    currentUser = session?.user || null;


    /* PUBLIC PAGES */

    if (isPublic) {

      if (session) {
        startIdleTimeout(sb);
      }

      if (page === 'landing' && session) {

        const actions =
          document.getElementById('publicAuthActions');

        if (actions) {
          actions.innerHTML = `
            <button class="theme-toggle"
                    id="themeToggle"
                    type="button"
                    aria-label="Switch colour theme">
              <span class="sun">☼</span>
              <span class="moon">☾</span>
            </button>

            <a class="primary-btn" href="${url('dashboard')}">
              Dashboard
            </a>

            <button class="secondary-btn"
                    id="publicLogoutButton"
                    type="button">
              Log out
            </button>
          `;
        }

        document.getElementById('publicHeroAuthActions')?.remove();

        document
          .getElementById('publicLogoutButton')
          ?.addEventListener('click', performLogout);

        theme();
      }


      if (page === 'community') {

        const composer =
          document.getElementById('communityComposer');

        const join =
          document.getElementById('communityJoinPrompt');

        if (composer) composer.hidden = !session;

        if (join) join.hidden = !!session;
      }

      if (page === 'community' || page === 'landing') {
        initCommunity();
      }

      return;
    }


    /* PROTECTED PAGES */

    if (!session && !isAuthPage) {
      location.replace(url('login'));
      return;
    }

    if (session && isAuthPage) {
      location.replace(url('dashboard'));
      return;
    }

    if (session) {

      currentUser = session.user;

      startIdleTimeout(sb);

      const logoutButton =
        document.getElementById('topLogoutButton');

      if (logoutButton) {
        logoutButton.addEventListener('click', performLogout);
      }

      if (page === 'profile') {
        await loadProfileDetails();
      }
    }

    if (app) {
      app.style.visibility = 'visible';
    }

  } catch (error) {

    console.error('Authentication check failed:', error);

    if (app) {
      app.style.visibility = 'visible';
    }

    if (!isAuthPage) {
      toast('Unable to verify your session. Please log in again.');

      setTimeout(() => {
        location.replace(url('login'));
      }, 1200);
    }
  }
}


/* =========================================================
   START APPLICATION
   ========================================================= */

async function startApplication() {

  if (!app) return;

  app.style.visibility = 'hidden';

  renderPage();

  theme();

  initialisePageFeatures();

  await checkAuthentication();

  if (app) {
    app.style.visibility = 'visible';
  }
}


startApplication();
