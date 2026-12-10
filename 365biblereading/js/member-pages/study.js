import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';
import { initDailyStudy, saveDailyNote, getCurrentPassage } from '../features/daily-study.js';
import { createBibleReader } from '../bible/reader.js';

function setupPageShell() {
  let theme = localStorage.getItem('dw-theme') || 'light';
  const toggle = document.getElementById('themeToggle');
  const applyTheme = value => {
    theme = value;
    document.documentElement.dataset.theme = value;
    localStorage.setItem('dw-theme', value);
    document.querySelectorAll('[data-theme-logo]').forEach(img => {
      img.src = value === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
    });
    toggle?.setAttribute('aria-label', value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    toggle?.setAttribute('aria-pressed', String(value === 'dark'));
  };
  applyTheme(theme);
  toggle?.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));
  const menu = document.getElementById('quickActionsMenu');
  const backdrop = document.getElementById('quickActionsBackdrop');
  const button = document.getElementById('quickActionsToggle');
  const close = document.getElementById('quickActionsClose');
  const shut = () => { menu?.classList.remove('is-open'); if (backdrop) backdrop.hidden = true; button?.setAttribute('aria-expanded','false'); menu?.setAttribute('aria-hidden','true'); document.body.classList.remove('quick-actions-open'); };
  const open = () => { menu?.classList.add('is-open'); if (backdrop) backdrop.hidden = false; button?.setAttribute('aria-expanded','true'); menu?.setAttribute('aria-hidden','false'); document.body.classList.add('quick-actions-open'); };
  button?.addEventListener('click', () => menu?.classList.contains('is-open') ? shut() : open());
  close?.addEventListener('click', shut); backdrop?.addEventListener('click', shut);
  menu?.querySelectorAll('a').forEach(link => link.addEventListener('click', shut));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') shut(); });
  const logout = document.getElementById('topLogoutButton');
  logout?.addEventListener('click', async () => {
    logout.disabled = true; logout.textContent = 'Logging out...';
    try { const sb = await getSupabase(); const { error } = await sb.auth.signOut(); if (error) throw error; location.replace('../index.html'); }
    catch (error) { toast(friendlyAuthError(error)); logout.disabled = false; logout.textContent = 'Log out'; }
  });
  getSupabase().then(async sb => {
    const { data, error } = await sb.auth.getUser();
    if (error) throw error;
    if (!data.user) location.replace('../auth/login.html');
  }).catch(error => { console.error('Study session:', error); toast(friendlyAuthError(error)); });
}

setupPageShell();
const reader = createBibleReader({
  getDailyChapter: () => {
    const passage = getCurrentPassage();
    const ref = passage?.reference || document.getElementById('studyChapterTitle')?.textContent || 'Genesis 1';
    const match = String(ref).match(/^(.+?)\s+(\d+)$/);
    return match ? { bookName: match[1], chapterNumber: match[2] } : { bookName: 'Genesis', chapterNumber: '1' };
  }
});
reader.init();
initDailyStudy();
document.getElementById('saveDailyNote')?.addEventListener('click', saveDailyNote);
