/* ==========================================================================
   DAILY WORD — CINEMATIC PRE-LAUNCH COUNTDOWN SCREEN
   Counts down to January 1, 2027 at 12:00:00 AM (Africa/Lagos) and
   automatically unlocks the website when the countdown reaches 00:00:00:00.
   ========================================================================== */
(function () {
  'use strict';

  var LAUNCH_TIMESTAMP_MS = Date.parse('2027-01-01T00:00:00+01:00');
  var TEST_ACCESS_EMAIL = 'joshuaiyanu249@gmail.com';
  var AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';

  if (Date.now() >= LAUNCH_TIMESTAMP_MS) {
    document.documentElement.classList.remove('dw-launch-locked');
    return;
  }

  function hasTestAccountSession() {
    try {
      var raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      var session = parsed && (parsed.currentSession || parsed.session || parsed);
      var email = String(session && session.user && session.user.email || '').trim().toLowerCase();
      return Boolean(session && session.access_token && email === TEST_ACCESS_EMAIL);
    } catch (_) {
      return false;
    }
  }

  if (hasTestAccountSession()) {
    document.documentElement.classList.remove('dw-launch-locked');
    return;
  }

  var pad = function (n) {
    return String(Math.max(0, Math.floor(n))).padStart(2, '0');
  };

  var plural = function (value, singular, pluralWord) {
    return value === 1 ? singular : pluralWord;
  };

  function getRemainingParts() {
    var diff = Math.max(0, LAUNCH_TIMESTAMP_MS - Date.now());
    var totalSeconds = Math.floor(diff / 1000);
    var days = Math.floor(totalSeconds / 86400);
    var hours = Math.floor((totalSeconds % 86400) / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;

    return {
      diff: diff,
      days: days,
      hours: hours,
      minutes: minutes,
      seconds: seconds
    };
  }

  var STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1L14.4 9.6L23 12L14.4 14.4L12 23L9.6 14.4L1 12L9.6 9.6Z"/></svg>';

  function buildCountdownScreen() {
    if (!document.body || document.getElementById('dwLaunchScreen')) return;

    var screen = document.createElement('section');
    screen.id = 'dwLaunchScreen';
    screen.className = 'dw-launch-screen';
    screen.setAttribute('aria-label', 'Daily Word launch countdown');

    screen.innerHTML = [
      '<div class="dw-launch-spotlight" aria-hidden="true">',
      '  <div class="dw-spotlight-source"></div>',
      '  <div class="dw-spotlight-cone"></div>',
      '  <div class="dw-spotlight-cone dw-spotlight-cone--inner"></div>',
      '  <span class="dw-sparkle dw-sparkle--1">' + STAR_SVG + '</span>',
      '  <span class="dw-sparkle dw-sparkle--2">' + STAR_SVG + '</span>',
      '  <span class="dw-sparkle dw-sparkle--3">' + STAR_SVG + '</span>',
      '  <span class="dw-sparkle dw-sparkle--4">' + STAR_SVG + '</span>',
      '</div>',
      '',
      '<div class="dw-launch-horizon" aria-hidden="true">',
      '  <div class="dw-horizon-ribs"></div>',
      '  <div class="dw-horizon-arc"></div>',
      '  <div class="dw-horizon-arc dw-horizon-arc--outer"></div>',
      '</div>',
      '',
      '<header class="dw-launch-topbar">',
      '  <a class="dw-launch-brand" href="index.html" aria-label="Daily Word">',
      '    <img data-theme-logo="light" src="assets/logo2.png" alt="365 Bible Reading">',
      '    <img data-theme-logo="dark" src="assets/logo1.png" alt="365 Bible Reading">',
      '  </a>',
      '  <a class="dw-launch-tester-login" href="/auth/login.html" aria-label="Tester login" title="Tester login">',
      '    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/></svg>',
      '  </a>',
      '  <button class="dw-launch-theme-btn" id="dwLaunchThemeToggle" type="button" aria-label="Switch colour theme">',
      '    <span class="sun" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg></span>',
      '    <span class="moon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"/></svg></span>',
      '  </button>',
      '</header>',
      '',
      '<main class="dw-launch-center">',
      '  <div class="dw-bible-stage" aria-hidden="true">',
      '    <div class="dw-bible-aura"></div>',
      '    <div class="dw-bible-rays"></div>',
      '    <div class="dw-bible-book">',
      '      <div class="dw-bible-cover dw-bible-cover--left"></div>',
      '      <div class="dw-bible-cover dw-bible-cover--right"></div>',
      '      <div class="dw-bible-spine"></div>',
      '      <div class="dw-bible-spread dw-bible-spread--left">',
      '        <span class="dw-bible-mini-cross"></span>',
      '        <div class="dw-bible-lines"></div>',
      '      </div>',
      '      <div class="dw-bible-spread dw-bible-spread--right">',
      '        <div class="dw-bible-lines"></div>',
      '      </div>',
      '      <div class="dw-bible-turning-layer">',
      '        <div class="dw-bible-page dw-bible-page--1"></div>',
      '        <div class="dw-bible-page dw-bible-page--2"></div>',
      '        <div class="dw-bible-page dw-bible-page--3"></div>',
      '      </div>',
      '      <div class="dw-bible-ribbon"></div>',
      '    </div>',
      '  </div>',
      '',
      '  <h1 class="dw-launch-title">Launching Soon</h1>',
      '  <p class="dw-launch-lead">',
      '    A 365-day journey through Scripture. Daily Word helps you read, reflect, and grow in <em>God&rsquo;s Word</em>.',
      '  </p>',
      '',
      '  <div class="dw-clock-stage">',
      '    <div class="dw-clock-backlight" aria-hidden="true"></div>',
      '    <div class="dw-clock-housing">',
      '      <div class="dw-countdown-grid" role="timer" aria-live="off">',
      '        <div class="dw-countdown-unit" data-unit="days">',
      '          <span class="dw-countdown-seam" aria-hidden="true"></span>',
      '          <span class="dw-countdown-digits" id="dwCdDays">00</span>',
      '          <span class="dw-countdown-label" id="dwCdDaysLabel">Days</span>',
      '        </div>',
      '        <div class="dw-countdown-unit" data-unit="hours">',
      '          <span class="dw-countdown-seam" aria-hidden="true"></span>',
      '          <span class="dw-countdown-digits" id="dwCdHours">00</span>',
      '          <span class="dw-countdown-label" id="dwCdHoursLabel">Hours</span>',
      '        </div>',
      '        <div class="dw-countdown-unit" data-unit="minutes">',
      '          <span class="dw-countdown-seam" aria-hidden="true"></span>',
      '          <span class="dw-countdown-digits" id="dwCdMinutes">00</span>',
      '          <span class="dw-countdown-label" id="dwCdMinutesLabel">Minutes</span>',
      '        </div>',
      '        <div class="dw-countdown-unit" data-unit="seconds">',
      '          <span class="dw-countdown-seam" aria-hidden="true"></span>',
      '          <span class="dw-countdown-digits" id="dwCdSeconds">00</span>',
      '          <span class="dw-countdown-label" id="dwCdSecondsLabel">Seconds</span>',
      '        </div>',
      '      </div>',
      '    </div>',
      '  </div>',
      '',
      '  <button class="dw-launch-guide-btn" id="dwLaunchGuideBtn" type="button" aria-haspopup="dialog" aria-controls="dwGuideChoiceModal">',
      '    <span>Click here to learn how to use the website</span>',
      '    <span class="dw-launch-guide-arrow" aria-hidden="true">&rarr;</span>',
      '  </button>',
      '  <p class="dw-launch-unlocking" id="dwLaunchUnlocking" hidden>Unlocking Daily Word&hellip;</p>',
      '</main>',
      '',
      '<div class="dw-guide-modal" id="dwGuideChoiceModal" role="dialog" aria-modal="true" aria-labelledby="dwGuideChoiceTitle" hidden>',
      '  <div class="dw-guide-modal-backdrop" id="dwGuideChoiceBackdrop"></div>',
      '  <div class="dw-guide-modal-card">',
      '    <div class="dw-guide-modal-head">',
      '      <div>',
      '        <h2 class="dw-guide-modal-title" id="dwGuideChoiceTitle">How to Use Daily Word</h2>',
      '        <p class="dw-guide-modal-sub">Choose how you would like to view the walkthrough.</p>',
      '      </div>',
      '      <button type="button" class="dw-guide-modal-close" id="dwGuideChoiceClose" aria-label="Close options">&times;</button>',
      '    </div>',
      '    <div class="dw-guide-choice-list">',
      '      <a class="dw-guide-choice-btn" href="guide.html?tab=videos">',
      '        <span class="dw-guide-choice-icon" aria-hidden="true">',
      '          <svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>',
      '        </span>',
      '        <span class="dw-guide-choice-copy">',
      '          <span class="dw-guide-choice-label">Click here to view the video tutorial</span>',
      '          <span class="dw-guide-choice-desc">Watch the motion video clips step by step</span>',
      '        </span>',
      '        <span class="dw-guide-choice-arrow" aria-hidden="true">&rarr;</span>',
      '      </a>',
      '      <a class="dw-guide-choice-btn" href="guide.html?tab=slides">',
      '        <span class="dw-guide-choice-icon" aria-hidden="true">',
      '          <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="14" rx="2"></rect><path d="M8 21h8"></path></svg>',
      '        </span>',
      '        <span class="dw-guide-choice-copy">',
      '          <span class="dw-guide-choice-label">Click here for the carousel slides</span>',
      '          <span class="dw-guide-choice-desc">Swipe through visual walkthrough cards on your screen</span>',
      '        </span>',
      '        <span class="dw-guide-choice-arrow" aria-hidden="true">&rarr;</span>',
      '      </a>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.prepend(screen);

    var themeBtn = document.getElementById('dwLaunchThemeToggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
        var next = current === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('dw-theme', next); } catch (_) {}
        document.documentElement.dataset.theme = next;
        document.documentElement.style.colorScheme = next;
      });
    }

    var guideBtn = document.getElementById('dwLaunchGuideBtn');
    var guideModal = document.getElementById('dwGuideChoiceModal');
    var guideBackdrop = document.getElementById('dwGuideChoiceBackdrop');
    var guideClose = document.getElementById('dwGuideChoiceClose');

    function openGuideModal() {
      if (!guideModal) return;
      guideModal.hidden = false;
      if (guideClose) guideClose.focus();
    }

    function closeGuideModal() {
      if (!guideModal || guideModal.hidden) return;
      guideModal.hidden = true;
      if (guideBtn) guideBtn.focus();
    }

    if (guideBtn) guideBtn.addEventListener('click', openGuideModal);
    if (guideBackdrop) guideBackdrop.addEventListener('click', closeGuideModal);
    if (guideClose) guideClose.addEventListener('click', closeGuideModal);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && guideModal && !guideModal.hidden) {
        closeGuideModal();
      }
    });

    var els = {
      days: document.getElementById('dwCdDays'),
      hours: document.getElementById('dwCdHours'),
      minutes: document.getElementById('dwCdMinutes'),
      seconds: document.getElementById('dwCdSeconds'),
      daysLabel: document.getElementById('dwCdDaysLabel'),
      hoursLabel: document.getElementById('dwCdHoursLabel'),
      minutesLabel: document.getElementById('dwCdMinutesLabel'),
      secondsLabel: document.getElementById('dwCdSecondsLabel'),
      unlocking: document.getElementById('dwLaunchUnlocking'),
      units: {
        days: screen.querySelector('[data-unit="days"]'),
        hours: screen.querySelector('[data-unit="hours"]'),
        minutes: screen.querySelector('[data-unit="minutes"]'),
        seconds: screen.querySelector('[data-unit="seconds"]')
      }
    };

    var lastValues = { days: null, hours: null, minutes: null, seconds: null };
    var unlocked = false;
    var timerId = null;

    function pulseUnit(key, nextFormatted) {
      if (lastValues[key] === nextFormatted) return;
      lastValues[key] = nextFormatted;
      var unit = els.units[key];
      if (!unit) return;
      unit.classList.remove('is-ticking');
      void unit.offsetWidth;
      unit.classList.add('is-ticking');
    }

    function updateCountdown() {
      var remaining = getRemainingParts();

      var dStr = pad(remaining.days);
      var hStr = pad(remaining.hours);
      var mStr = pad(remaining.minutes);
      var sStr = pad(remaining.seconds);

      if (els.days) els.days.textContent = dStr;
      if (els.hours) els.hours.textContent = hStr;
      if (els.minutes) els.minutes.textContent = mStr;
      if (els.seconds) els.seconds.textContent = sStr;

      if (els.daysLabel) els.daysLabel.textContent = plural(remaining.days, 'Day', 'Days');
      if (els.hoursLabel) els.hoursLabel.textContent = plural(remaining.hours, 'Hour', 'Hours');
      if (els.minutesLabel) els.minutesLabel.textContent = plural(remaining.minutes, 'Minute', 'Minutes');
      if (els.secondsLabel) els.secondsLabel.textContent = plural(remaining.seconds, 'Second', 'Seconds');

      pulseUnit('days', dStr);
      pulseUnit('hours', hStr);
      pulseUnit('minutes', mStr);
      pulseUnit('seconds', sStr);

      if (remaining.diff <= 0 && !unlocked) {
        unlocked = true;
        if (timerId) window.clearInterval(timerId);
        if (els.unlocking) els.unlocking.hidden = false;
        window.setTimeout(function () {
          document.documentElement.classList.remove('dw-launch-locked');
          window.location.reload();
        }, 900);
      }
    }

    updateCountdown();
    timerId = window.setInterval(updateCountdown, 250);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildCountdownScreen, { once: true });
  } else {
    buildCountdownScreen();
  }
})();
