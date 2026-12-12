
import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';
import { fetchChapterData } from './daily-study.js';
import {
  todayPlanReference,
  getLagosDate as getPlanLagosDate
} from '../bible/reading-plan.js';
import { BIBLE_TRANSLATIONS } from '../bible/translations.js';

const TIME_ZONE = 'Africa/Lagos';

const $ = id => document.getElementById(id);

function firstElement(...ids) {
  for (const id of ids) {
    const element = $(id);
    if (element) return element;
  }
  return null;
}

function setText(ids, value) {
  const element = Array.isArray(ids)
    ? firstElement(...ids)
    : $(ids);

  if (element) element.textContent = value ?? '';
}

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

function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

export function calculateStreak(dates) {
  const completedDates = new Set(
    (dates || [])
      .map(item => typeof item === 'string' ? item : item.study_date)
      .filter(Boolean)
  );

  const today = getLagosDate();
  const date = dateFromString(today);

  if (!completedDates.has(today)) {
    date.setDate(date.getDate() - 1);
  }

  let streak = 0;

  while (completedDates.has(formatLocalDate(date))) {
    streak++;
    date.setDate(date.getDate() - 1);
  }

  return streak;
}

function getWeekDates() {
  const today = dateFromString(getLagosDate());
  const monday = new Date(today);
  const day = monday.getDay();

  monday.setDate(monday.getDate() - (day === 0 ? 6 : day - 1));

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
}

function renderWeek(attendance) {
  const container = $('dashboardWeek');
  if (!container) return;

  const attended = new Set(attendance.map(row => row.study_date));
  const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const today = getLagosDate();

  container.innerHTML = getWeekDates().map((date, index) => {
    const key = formatLocalDate(date);
    const done = attended.has(key);
    const future = key > today;
    const isToday = key === today;

    return `
      <span class="week-day ${done ? 'is-complete' : ''} ${future ? 'is-future' : ''} ${isToday ? 'is-today' : ''}"
            title="${key}${done ? ' — Attendance marked' : ''}">
        <b>${labels[index]}</b>
        <i class="week-date">${done ? '✓' : date.getDate()}</i>
      </span>
    `;
  }).join('');

  const completedThisWeek = getWeekDates().filter(date =>
    attended.has(formatLocalDate(date))
  ).length;

  const message = $('dashboardWeekMessage');
  if (message) {
    message.textContent = `${completedThisWeek} of 7 reading days completed`;
  }
}

// Paint the tracker immediately; real attendance replaces this once loaded.
renderWeek([]);

/* Welcome greeting */

function prepareWelcomeGreeting() {
  // Keep the greeting visible while the authenticated profile loads.
  const heading = $('dashboardWelcomeName');
  if (heading) heading.style.visibility = 'visible';
}

async function loadProfileName(sb, user) {
  const heading = $('dashboardWelcomeName');
  let username = user.user_metadata?.username ||
    user.email?.split('@')[0] ||
    'Reader';

  // Show the best available name immediately; do not wait for a profile query.
  if (heading) {
    heading.textContent = `Welcome back, ${username}`;
    heading.style.visibility = 'visible';
  }

  // Refresh with the profile's username in the background.
  const { data, error } = await sb
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.warn('Profile username:', error);
  }

  if (data?.username && heading) {
    heading.textContent = `Welcome back, ${data.username}`;
  }
}

/* Dashboard statistics */

async function loadDashboardData(sb, user) {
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

  if (progressResult.error) throw progressResult.error;
  if (attendanceResult.error) throw attendanceResult.error;
  if (notesResult.error) throw notesResult.error;

  const completed = progressResult.data || [];
  const attendance = attendanceResult.data || [];
  const notes = notesResult.data || [];

  const completedCount = completed.length;

  const percentage = Math.min(
    100,
    Math.round(completedCount / 365 * 100)
  );

  const streak = calculateStreak(attendance);

  const completedElement = $('dashboardCompleted');

  if (completedElement) {
    completedElement.innerHTML =
      `${completedCount} <em>/ 365</em>`;
  }

  setText('dashboardStreak', `${streak} days`);
  setText('dashboardNotes', notes.length);
  setText('dashboardPercent', `${percentage}%`);

  setText(
    'dashboardProgressText',
    `${completedCount} of 365 daily studies completed`
  );

  const progressBar = $('dashboardProgress');

  if (progressBar) {
    progressBar.style.width = `${percentage}%`;
  }

  const streakLarge = $('dashboardStreakLarge');

  if (streakLarge) {
    streakLarge.textContent = streak;
  }

  renderWeek(attendance);
}

/* Daily verse
   The card, its buttons, the full-size preview and the chapter / compare
   pop-ups are the SAME code the public homepage uses:
   js/features/daily-verse-card.js. Change it there, not here. */

const verseCard = window.createDailyVerseCard({
  showToast: toast,
  todayPlanReference,
  getSupabase,
  friendlyAuthError,
  fetchChapterData,
  getLagosDate: getPlanLagosDate,
  BIBLE_TRANSLATIONS,
  assetPrefix: '../'
});

async function loadDailyVerse() {
  const card = $('dashboardVerseCard');
  if (!card) return;

  try {
    const poster = await verseCard.fetchTodayPoster();
    verseCard.mountPoster(card, poster);
  } catch (error) {
    console.error('Dashboard verse of the day:', error);
    const loading = card.querySelector('.daily-verse-loading');
    if (loading) loading.textContent = 'Unable to load today\u2019s verse.';
  }
}

/* Human-readable timestamp for community reflection previews. */
function formatReflectionTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Just now';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {})
  });
}

/* Community reflections */

function getDashboardVisitorLikeId() {
  const key = 'dw-community-visitor-id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID
      ? crypto.randomUUID()
      : `visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

async function loadCommunityReflections(sb, user) {
  const list = firstElement(
    'dashboardCommunityReflections',
    'dashboardCommunityList'
  );
  if (!list) return;

  try {
    const { data: posts, error } = await sb
      .from('reflections')
      .select('id,user_id,content,chapter_reference,created_at')
      .eq('is_public', true)
      .order('created_at', { ascending: false })
      .limit(3);
    if (error) throw error;

    if (!posts?.length) {
      list.innerHTML = `
        <div class="empty-inline">
          No public reflections have been shared yet.
          <a href="community.html">Be the first to share yours.</a>
        </div>
      `;
      return;
    }

    const ids = [...new Set(posts.map(post => post.user_id))];
    const postIds = posts.map(post => post.id);
    const visitorId = getDashboardVisitorLikeId();

    const [authorsResult, likesResult] = await Promise.all([
      sb.from('profiles')
        .select('id,username,avatar_url')
        .in('id', ids),
      sb.from('reflection_likes')
        .select('id,reflection_id,user_id,visitor_id')
        .in('reflection_id', postIds)
    ]);

    if (authorsResult.error) throw authorsResult.error;
    if (likesResult.error) throw likesResult.error;

    const authorMap = new Map(
      (authorsResult.data || []).map(author => [author.id, author])
    );
    const likes = likesResult.data || [];

    list.innerHTML = posts.map(post => {
      const author = authorMap.get(post.user_id) || {};
      const username = author.username || 'Reader';
      const avatarUrl = author.avatar_url || '';
      const avatar = avatarUrl
        ? `<img class="dashboard-reflection-avatar" src="${escapeHTML(avatarUrl)}" alt="" loading="lazy">`
        : `<span class="dashboard-reflection-avatar dashboard-reflection-avatar-fallback" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg></span>`;
      const postLikes = likes.filter(like => like.reflection_id === post.id);
      const liked = user
        ? postLikes.some(like => like.user_id === user.id)
        : postLikes.some(like => like.visitor_id === visitorId);

      return `
        <article class="dashboard-reflection" data-dashboard-reflection
          data-reflection-id="${escapeHTML(post.id)}"
          data-username="${escapeHTML(username)}"
          data-reference="${escapeHTML(post.chapter_reference || 'Bible reflection')}"
          data-content="${escapeHTML(post.content)}">
          <div class="dashboard-reflection-author-row">
            ${avatar}
            <div class="dashboard-reflection-author-details">
              <b>${escapeHTML(username)}</b>
              <time datetime="${escapeHTML(post.created_at)}">${escapeHTML(formatReflectionTime(post.created_at))}</time>
            </div>
          </div>
          <span class="dashboard-reflection-reference">${escapeHTML(post.chapter_reference || 'Bible reflection')}</span>
          <p>${escapeHTML(post.content)}</p>
          <div class="dashboard-reflection-actions">
            <button class="dashboard-reflection-action ${liked ? 'is-liked' : ''}"
              type="button" data-dashboard-reflection-action="like"
              aria-label="Like reflection" title="Like reflection"
              aria-pressed="${liked ? 'true' : 'false'}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg>
              <span>${postLikes.length}</span>
            </button>
            <button class="dashboard-reflection-action"
              type="button" data-dashboard-reflection-action="share"
              aria-label="Share reflection" title="Share reflection">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4m-6.6 9 6.6 4.1"/></svg>
            </button>
          </div>
        </article>
      `;
    }).join('');
  } catch (error) {
    console.error('Community reflections:', error);
    list.innerHTML = `
      <div class="empty-inline">
        Community reflections are temporarily unavailable.
      </div>
    `;
  }
}

function setupDashboardCommunityActions(sb, user) {
  const list = firstElement('dashboardCommunityReflections', 'dashboardCommunityList');
  if (!list || list.dataset.actionsBound) return;
  list.dataset.actionsBound = 'true';

  list.addEventListener('click', async event => {
    const button = event.target.closest('[data-dashboard-reflection-action]');
    if (!button) return;
    const card = button.closest('[data-dashboard-reflection]');
    if (!card) return;

    const action = button.dataset.dashboardReflectionAction;
    const id = card.dataset.reflectionId;
    const shareText = `${card.dataset.username || 'Reader'}: ${card.dataset.content}

${card.dataset.reference || 'Bible reflection'}`;

    if (action === 'share') {
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Bible reflection', text: shareText });
        } catch (error) {
          if (error.name !== 'AbortError') {
            window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
          }
        }
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
      }
      return;
    }

    if (action !== 'like') return;
    button.disabled = true;
    try {
      const visitorId = getDashboardVisitorLikeId();
      let query = sb.from('reflection_likes')
        .select('id')
        .eq('reflection_id', id);
      query = user
        ? query.eq('user_id', user.id)
        : query.eq('visitor_id', visitorId);
      const { data: existing, error: findError } = await query.maybeSingle();
      if (findError) throw findError;

      if (existing) {
        const { error } = await sb.from('reflection_likes')
          .delete().eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await sb.from('reflection_likes').insert(
          user
            ? { reflection_id: id, user_id: user.id, visitor_id: null }
            : { reflection_id: id, user_id: null, visitor_id: visitorId }
        );
        if (error) throw error;
      }
      await loadCommunityReflections(sb, user);
    } catch (error) {
      console.error('Community reflection like:', error);
      toast(friendlyAuthError(error));
      button.disabled = false;
    }
  });
}

/* Mobile quick actions */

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

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu();
  });

  menu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });
}

/* Dashboard theme toggle */

function setupThemeToggle() {
  const button = $('themeToggle');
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

/* Logout */

function setupLogout() {
  const button = $('topLogoutButton');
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


/* Scroll reveal: animate dashboard sections as they enter the viewport. */
function setupDashboardScrollReveal() {
  const targets = document.querySelectorAll(
    '.welcome, .stats, .home-grid > .main-stack > *, .home-grid > .side-stack > *'
  );
  if (!targets.length || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries, activeObserver) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      activeObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -35px 0px' });

  targets.forEach((element, index) => {
    element.classList.add('scroll-reveal');
    element.style.transitionDelay = `${Math.min(index % 3, 2) * 90}ms`;
    observer.observe(element);
  });
}

/* Dashboard initialisation */

async function initDashboard() {
  prepareWelcomeGreeting();

  setupDashboardScrollReveal();

  setupQuickActions();
  setupThemeToggle();
  setupLogout();

  try {
    const sb = await getSupabase();

    // Wait for Supabase to restore the persisted login from the previous page.
    const {
      data: { session },
      error
    } = await sb.auth.getSession();

    if (error) throw error;

    const user = session?.user;

    if (!user) {
      window.location.replace('../auth/login.html');
      return;
    }

    await loadProfileName(sb, user);

    setupDashboardCommunityActions(sb, user);

    await Promise.all([
      loadDashboardData(sb, user),
      loadDailyVerse(),
      loadCommunityReflections(sb, user)
    ]);

  } catch (error) {
    console.error('Dashboard:', error);
    toast(friendlyAuthError(error));

    const heading = $('dashboardWelcomeName');

    if (heading) {
      heading.style.visibility = 'visible';
      heading.textContent = 'Welcome back';
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDashboard, { once: true });
} else {
  initDashboard();
}
