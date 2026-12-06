
import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';
import {
  fetchChapterData,
  selectKeyVerse
} from './daily-study.js';
import { todayPlanReference } from '../bible/reading-plan.js';

const TIME_ZONE = 'Africa/Lagos';
const DEFAULT_TRANSLATION = 'NKJV';
const TRANSLATIONS = ['KJV', 'NKJV', 'NIV', 'CEV', 'WEB'];

let currentUser = null;
let currentVerse = null;
let currentVerseDate = null;
let currentArtwork = null;
let verseModalOpen = false;

const $ = id => document.getElementById(id);

function getLagosDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const values = {};
  parts.forEach(part => values[part.type] = part.value);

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

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

export function calculateStreak(dates) {
  const completedDates = new Set(
    (dates || []).map(item =>
      typeof item === 'string' ? item : item.study_date
    ).filter(Boolean)
  );

  const today = getLagosDate();
  let date = dateFromString(today);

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
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const today = getLagosDate();

  container.innerHTML = getWeekDates().map((date, index) => {
    const key = formatLocalDate(date);
    const done = attended.has(key);
    const future = key > today;

    return `
      <span class="week-day ${done ? 'is-complete' : ''} ${future ? 'is-future' : ''}"
            title="${key}${done ? ' — Attendance marked' : ''}">
        <b>${labels[index]}</b>
        <i>${done ? '✓' : '·'}</i>
      </span>
    `;
  }).join('');
}

async function loadProfileName(sb, user) {
  let name = user.user_metadata?.full_name || '';
  let username = user.user_metadata?.username || '';

  const { data, error } = await sb
    .from('profiles')
    .select('full_name,username')
    .eq('id', user.id)
    .maybeSingle();

  if (error) console.warn('Profile name:', error);

  if (data) {
    name = data.full_name || name;
    username = data.username || username;
  }

  const displayName = name.trim()
    ? name.trim()
    : username.trim()
      ? username.trim()
      : user.email?.split('@')[0] || 'Reader';

  setText('dashboardWelcomeName', `Welcome back, ${displayName}`);
}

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
  const percentage = Math.min(100, Math.round(completedCount / 365 * 100));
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
  if (progressBar) progressBar.style.width = `${percentage}%`;

  const streakLarge = $('dashboardStreakLarge');
  if (streakLarge) {
    streakLarge.innerHTML = `${streak} <small>day streak</small>`;
  }

  renderWeek(attendance);
}

function makeVerseReference(passage, verse, translation) {
  return `${passage.reference}:${verse.number} (${translation})`;
}

function getVerseDateLabel(date) {
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date(`${date}T12:00:00+01:00`));
}

function getFallbackArtwork() {
  return 'daily-verse-generated-fallback';
}

async function loadArtwork(sb, date) {
  const { data, error } = await sb
    .from('daily_verse_artworks')
    .select('*')
    .eq('verse_date', date)
    .maybeSingle();

  if (error) {
    console.warn('Daily artwork:', error);
    return null;
  }

  return data || null;
}

function renderVerseArtwork() {
  if (!currentVerse) return;

  const reference = currentVerse.reference;
  const quote = `“${currentVerse.text}”`;

  setText('dashboardVerseText', quote);
  setText('dashboardVerseReference', reference);
  setText('dashboardVerseDate', getVerseDateLabel(currentVerseDate));

  const artwork = $('openDailyVerse');
  const preview = $('dailyVersePreview');

  const image = currentArtwork?.image_url || '';

  [artwork, preview].filter(Boolean).forEach(element => {
    element.style.backgroundImage = image
      ? `linear-gradient(rgba(20,12,7,.48),rgba(20,12,7,.58)),url("${image}")`
      : '';
    element.classList.toggle(
      'has-custom-artwork',
      Boolean(image)
    );
  });

  const logo = document.querySelectorAll('.daily-verse-logo');
  logo.forEach(item => {
    item.src = '../assets/logo2.png';
  });

  setText('dailyVerseModalText', quote);
  setText('dailyVerseModalReference', reference);

  const source = currentArtwork?.image_source || getFallbackArtwork();

  if (artwork) {
    artwork.dataset.artworkSource = source;
  }
}

async function loadDailyVerse(sb) {
  currentVerseDate = getLagosDate();

  const reference = todayPlanReference();
  const passage = await fetchChapterData(reference, DEFAULT_TRANSLATION);
  const verse = selectKeyVerse(passage.verses);

  if (!verse) {
    throw new Error('No key verse was returned for today.');
  }

  currentVerse = {
    text: verse.text,
    number: verse.number,
    chapterReference: passage.reference,
    translation: DEFAULT_TRANSLATION,
    reference: makeVerseReference(
      passage,
      verse,
      DEFAULT_TRANSLATION
    )
  };

  currentArtwork = await loadArtwork(sb, currentVerseDate);

  if (currentArtwork) {
    currentVerse.text = currentArtwork.verse_text || currentVerse.text;
    currentVerse.reference = currentArtwork.verse_reference || currentVerse.reference;
    currentVerse.translation = currentArtwork.translation || DEFAULT_TRANSLATION;
  }

  renderVerseArtwork();
}

async function loadDailyVerseLikes(sb) {
  const { data, error } = await sb
    .from('daily_verse_likes')
    .select('id,user_id')
    .eq('verse_date', currentVerseDate);

  if (error) throw error;

  const rows = data || [];
  const mine = rows.some(row => row.user_id === currentUser.id);

  const button = $('dailyVerseLike');
  if (button) {
    button.classList.toggle('active', mine);
    button.innerHTML = `${mine ? '♥' : '♡'} <span id="dailyVerseLikeCount">${rows.length}</span> Like`;
  }
}

async function toggleDailyVerseLike() {
  const sb = await getSupabase();

  const { data: existing, error: findError } = await sb
    .from('daily_verse_likes')
    .select('id')
    .eq('verse_date', currentVerseDate)
    .eq('user_id', currentUser.id)
    .maybeSingle();

  if (findError) throw findError;

  if (existing) {
    const { error } = await sb
      .from('daily_verse_likes')
      .delete()
      .eq('id', existing.id);

    if (error) throw error;
  } else {
    const { error } = await sb
      .from('daily_verse_likes')
      .insert({
        verse_date: currentVerseDate,
        user_id: currentUser.id
      });

    if (error) throw error;
  }

  await loadDailyVerseLikes(sb);
}

async function loadDailyVerseComments(sb) {
  const list = $('dailyVerseCommentList');
  if (!list) return;

  const { data, error } = await sb
    .from('daily_verse_comments')
    .select('id,user_id,content,created_at')
    .eq('verse_date', currentVerseDate)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const comments = data || [];
  if (!comments.length) {
    list.innerHTML = '<p class="empty-inline">No comments yet. Start the conversation.</p>';
    return;
  }

  const userIds = [...new Set(comments.map(item => item.user_id))];

  const { data: profiles, error: profileError } = await sb
    .from('profiles')
    .select('id,username,full_name')
    .in('id', userIds);

  if (profileError) console.warn('Comment authors:', profileError);

  const authors = new Map(
    (profiles || []).map(profile => [
      profile.id,
      profile.username || profile.full_name || 'Reader'
    ])
  );

  list.innerHTML = comments.map(comment => `
    <article class="daily-verse-comment">
      <b>${escapeHTML(authors.get(comment.user_id) || 'Reader')}</b>
      <p>${escapeHTML(comment.content)}</p>
      <small>${new Date(comment.created_at).toLocaleString()}</small>
    </article>
  `).join('');
}

async function postDailyVerseComment(event) {
  event.preventDefault();

  const input = $('dailyVerseCommentInput');
  const content = input?.value.trim();

  if (!content) return;

  const button = $('dailyVerseCommentSubmit');
  button.disabled = true;

  try {
    const sb = await getSupabase();

    const { error } = await sb
      .from('daily_verse_comments')
      .insert({
        verse_date: currentVerseDate,
        user_id: currentUser.id,
        content
      });

    if (error) throw error;

    input.value = '';
    await loadDailyVerseComments(sb);
    toast('Your comment has been posted.');
  } catch (error) {
    toast(friendlyAuthError(error));
  } finally {
    button.disabled = false;
  }
}

function openVerseModal() {
  const modal = $('dailyVerseModal');
  if (!modal) return;

  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('daily-verse-modal-open');
  verseModalOpen = true;

  const sbPromise = getSupabase();

  sbPromise.then(async sb => {
    await Promise.all([
      loadDailyVerseLikes(sb),
      loadDailyVerseComments(sb)
    ]);
  }).catch(error => {
    console.error(error);
    toast(friendlyAuthError(error));
  });
}

function closeVerseModal() {
  const modal = $('dailyVerseModal');
  if (!modal) return;

  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('daily-verse-modal-open');
  verseModalOpen = false;
}

async function compareDailyVerseVersions() {
  const panel = $('dailyVerseVersionPanel');
  const container = $('dailyVerseVersions');

  if (!panel || !container || !currentVerse) return;

  panel.hidden = false;
  container.innerHTML = '<p>Loading Bible translations...</p>';

  const results = await Promise.all(
    TRANSLATIONS.map(async key => {
      try {
        const passage = await fetchChapterData(
          currentVerse.chapterReference,
          key
        );

        const verse = passage.verses.find(
          item => Number(item.number) === Number(currentVerse.number)
        );

        return {
          key,
          text: verse?.text || 'This verse is unavailable in this translation.'
        };
      } catch {
        return {
          key,
          text: 'Unable to load this translation.'
        };
      }
    })
  );

  container.innerHTML = results.map(item => `
    <article class="daily-verse-version">
      <b>${escapeHTML(item.key)}</b>
      <p>${escapeHTML(item.text)}</p>
    </article>
  `).join('');
}

async function readFullDailyVerse() {
  const panel = $('dailyVerseFullText');
  const content = $('dailyVerseContext');

  panel.hidden = false;
  content.textContent = 'Loading the full chapter...';

  try {
    const passage = await fetchChapterData(
      currentVerse.chapterReference,
      currentVerse.translation
    );

    content.innerHTML = passage.verses.map(verse => `
      <p>
        <b>${verse.number}</b>
        ${escapeHTML(verse.text)}
      </p>
    `).join('');
  } catch (error) {
    content.textContent = friendlyAuthError(error);
  }
}

async function shareDailyVerse() {
  if (!currentVerse) return;

  const artwork = $('dailyVersePreview');
  const caption =
    `${currentVerse.text}\n\n${currentVerse.reference}\n\n365 Bible Reading`;

  const imageURL = currentArtwork?.image_url;

  if (imageURL && navigator.share && navigator.canShare) {
    try {
      const response = await fetch(imageURL);
      const blob = await response.blob();
      const file = new File(
        [blob],
        '365-bible-verse.jpg',
        { type: blob.type || 'image/jpeg' }
      );

      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Bible Verse of the Day',
          text: caption,
          files: [file]
        });
        return;
      }
    } catch (error) {
      console.warn('Image sharing fallback:', error);
    }
  }

  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Bible Verse of the Day',
        text: caption
      });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }

  try {
    await navigator.clipboard.writeText(caption);
    toast('Verse caption copied. You can share the artwork from the preview.');
  } catch {
    toast('Sharing is not supported by this browser.');
  }
}

function setupVerseInteractions() {
  $('openDailyVerse')?.addEventListener('click', openVerseModal);

  document.querySelectorAll('[data-close-daily-verse]').forEach(button => {
    button.addEventListener('click', closeVerseModal);
  });

  $('dailyVerseLike')?.addEventListener('click', async () => {
    try {
      await toggleDailyVerseLike();
    } catch (error) {
      toast(friendlyAuthError(error));
    }
  });

  $('dailyVerseCommentsToggle')?.addEventListener('click', () => {
    $('dailyVerseComments').hidden = !$('dailyVerseComments').hidden;
  });

  $('dailyVerseCommentForm')?.addEventListener(
    'submit',
    postDailyVerseComment
  );

  $('dailyVerseShare')?.addEventListener('click', shareDailyVerse);

  $('dailyVerseMore')?.addEventListener('click', () => {
    $('dailyVerseMoreMenu').hidden = !$('dailyVerseMoreMenu').hidden;
  });

  $('compareDailyVerse')?.addEventListener(
    'click',
    compareDailyVerseVersions
  );

  $('readFullDailyVerse')?.addEventListener(
    'click',
    readFullDailyVerse
  );

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && verseModalOpen) {
      closeVerseModal();
    }
  });
}

async function loadCommunityReflections(sb) {
  const list = $('dashboardCommunityList');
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
        </div>`;
      return;
    }

    const ids = [...new Set(posts.map(post => post.user_id))];

    const { data: authors, error: authorError } = await sb
      .from('reflection_authors')
      .select('id,username')
      .in('id', ids);

    if (authorError) throw authorError;

    const authorMap = new Map(
      (authors || []).map(author => [author.id, author.username])
    );

    list.innerHTML = posts.map(post => `
      <article class="dashboard-reflection">
        <b>${escapeHTML(authorMap.get(post.user_id) || 'Reader')}</b>
        <span>${escapeHTML(post.chapter_reference || 'Bible reflection')}</span>
        <p>${escapeHTML(post.content)}</p>
      </article>
    `).join('');
  } catch (error) {
    console.error('Community reflections:', error);
    list.innerHTML = `
      <div class="empty-inline">
        Community reflections are temporarily unavailable.
      </div>`;
  }
}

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
    menu.classList.contains('is-open') ? closeMenu() : openMenu();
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

async function initDashboard() {
  setupQuickActions();
  setupThemeToggle();
  setupLogout();
  setupVerseInteractions();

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

    await loadProfileName(sb, user);
    await loadDashboardData(sb, user);
    await loadDailyVerse(sb);
    await loadDailyVerseLikes(sb);
    await loadCommunityReflections(sb);

  } catch (error) {
    console.error('Dashboard:', error);
    toast(friendlyAuthError(error));
  }
}

document.addEventListener('DOMContentLoaded', initDashboard);
