/* =========================================================
   DAILY WORD — STANDALONE BIBLE PAGE CONTROLLER
   File: js/bible/standalone.js
   Initializes the standalone Bible page (/bible.html) with its
   own header, theme switcher, session-aware nav, chapter
   persistence, and full reader controls.
   ========================================================= */

import { createBibleReader } from './reader.js?v=20261216-dock-1';

const POSITION_STORAGE_KEY = 'dw-standalone-bible-pos';
const AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';

function readSavedBiblePosition() {
  try {
    const params = new URLSearchParams(location.search);
    const paramBook = (params.get('book') || '').trim();
    const paramCh = (params.get('ch') || params.get('chapter') || '').trim();
    if (paramBook) {
      return {
        bookName: paramBook,
        chapterNumber: paramCh || '1'
      };
    }

    const raw = localStorage.getItem(POSITION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.bookName && parsed.chapterNumber) {
        return {
          bookName: String(parsed.bookName),
          chapterNumber: String(parsed.chapterNumber)
        };
      }
    }
  } catch {
    // Ignore storage/URL parse errors.
  }

  return {
    bookName: 'Genesis',
    chapterNumber: '1'
  };
}

function saveBiblePosition(info) {
  if (!info?.bookName || !info?.chapterNumber) return;
  try {
    localStorage.setItem(
      POSITION_STORAGE_KEY,
      JSON.stringify({
        bookId: info.bookId || '',
        bookName: info.bookName,
        chapterNumber: String(info.chapterNumber),
        chapterId: info.chapterId || '',
        updatedAt: Date.now()
      })
    );
  } catch {
    // Ignore storage errors.
  }
}

function applyTheme(nextTheme) {
  const theme = nextTheme === 'dark' ? 'dark' : 'light';
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  try {
    localStorage.setItem('dw-theme', theme);
  } catch {}

  const btn = document.getElementById('themeToggle');
  if (btn) {
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    btn.setAttribute('aria-pressed', String(theme === 'dark'));
  }
}

function bindThemeToggle() {
  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  applyTheme(current);

  const btn = document.getElementById('themeToggle');
  if (!btn || btn.dataset.bound === 'true') return;
  btn.dataset.bound = 'true';
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });
}

function renderHeaderActions(isSignedIn) {
  const container = document.getElementById('bibleHeaderActions');
  if (!container) return;

  if (isSignedIn) {
    container.innerHTML = `
      <button class="theme-toggle" id="themeToggle" type="button" aria-label="Switch colour theme">
        <span class="sun">☼</span>
        <span class="moon">☾</span>
      </button>
      <a class="login-link bible-nav-home" href="index.html">Home</a>
      <a class="login-link" href="pages/study.html">Study</a>
      <a class="primary-btn" href="pages/dashboard.html">Dashboard</a>
    `;
  } else {
    container.innerHTML = `
      <button class="theme-toggle" id="themeToggle" type="button" aria-label="Switch colour theme">
        <span class="sun">☼</span>
        <span class="moon">☾</span>
      </button>
      <a class="login-link bible-nav-home" href="index.html">Home</a>
      <a class="login-link" href="auth/login.html">Log in</a>
      <a class="primary-btn" href="auth/register.html">Create account</a>
    `;
  }

  bindThemeToggle();
}

function hasCachedSession() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    const session = parsed?.currentSession || parsed?.session || parsed;
    return Boolean(session?.user?.id && session?.access_token);
  } catch {
    return false;
  }
}

function setupHeaderNavigation() {
  renderHeaderActions(hasCachedSession());

  document.querySelectorAll('a[href="index.html"], a[href="/index.html"]').forEach(link => {
    link.addEventListener('click', () => {
      if (typeof window.__dwMarkIntentionalHome === 'function') {
        window.__dwMarkIntentionalHome();
      }
    });
  });
}

setupHeaderNavigation();

const initialPosition = readSavedBiblePosition();

const bibleReader = createBibleReader({
  standalone: true,
  getDailyChapter: () => initialPosition,
  onChapterChange: info => {
    saveBiblePosition(info);
    if (info?.bookName && info?.chapterNumber) {
      document.title = `${info.bookName} ${info.chapterNumber} — Daily Word Bible`;
    }
  }
});

bibleReader.init();
bibleReader.openBibleReader();
