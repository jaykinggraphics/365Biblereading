import { MONTHS, MONTH_STYLES, chapterAt, rangeForMonth, getPlanDayNumber, getLagosDate, isMonthAvailable, isDayAvailable } from '../bible/reading-plan.js';
import { getSupabase, readCachedAuthSession } from '../supabase.js';
import { toast, friendlyAuthError, markPageHydrated, syncThemeLogos } from '../helpers.js';

const page = document.body.dataset.page;
const themeButton = document.getElementById('themeToggle');
let theme = localStorage.getItem('dw-theme') || 'light';
function applyTheme(value) {
  theme = value;
  document.documentElement.dataset.theme = value;
  localStorage.setItem('dw-theme', value);
  syncThemeLogos(value);
  themeButton?.setAttribute('aria-label', value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  themeButton?.setAttribute('aria-pressed', String(value === 'dark'));
}
applyTheme(theme);
themeButton?.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));

const menu = document.getElementById('quickActionsMenu');
const backdrop = document.getElementById('quickActionsBackdrop');
const quickButton = document.getElementById('quickActionsToggle');
const quickClose = document.getElementById('quickActionsClose');
function closeMenu() {
  menu?.classList.remove('is-open');
  quickButton?.classList.remove('is-open');
  if (backdrop) backdrop.hidden = true;
  quickButton?.setAttribute('aria-expanded', 'false');
  menu?.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('quick-actions-open');
}
function openMenu() {
  menu?.classList.add('is-open');
  quickButton?.classList.add('is-open');
  if (backdrop) backdrop.hidden = false;
  quickButton?.setAttribute('aria-expanded', 'true');
  menu?.setAttribute('aria-hidden', 'false');
  document.body.classList.add('quick-actions-open');
}
quickButton?.addEventListener('click', () => menu?.classList.contains('is-open') ? closeMenu() : openMenu());
quickClose?.addEventListener('click', closeMenu);
backdrop?.addEventListener('click', closeMenu);
menu?.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });

const logout = document.getElementById('topLogoutButton');
logout?.addEventListener('click', async () => {
  logout.disabled = true;
  logout.textContent = 'Logging out...';
  try {
    const sb = await getSupabase();
    const { error } = await sb.auth.signOut(
      window.DailyWordAndroid ? { scope: 'local' } : undefined
    );
    if (error) throw error;
    window.location.replace('../index.html');
  } catch (error) {
    toast(friendlyAuthError(error));
    logout.disabled = false;
    logout.textContent = 'Log out';
  }
});

const PLAN_CHECK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 4.5 4.5L19 7"/></svg>';
const PLAN_LOCK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>';
const PLAN_ARROW_RIGHT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';
const PLAN_CHEVRON_RIGHT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

function monthHref(index) { return `month.html?m=${index}`; }
function renderMonths(email) {
  const container = document.getElementById('monthList');
  if (!container) return;
  container.innerHTML = MONTHS.map((month, index) => {
    const available = isMonthAvailable(index, email);
    const status = available ? `${PLAN_CHECK_ICON}<span>Available</span>` : `${PLAN_LOCK_ICON}<span>Locked</span>`;
    return `<a class="month-row ${available ? 'available' : 'locked'}" style="--month-gradient:linear-gradient(105deg,${MONTH_STYLES[index]})" href="${monthHref(index)}" data-month="${index}" aria-label="${month}, ${available ? 'available' : 'locked'}"><div class="month-row-main"><div class="month-title-line"><h2>${month}</h2><span class="month-status">${status}</span></div><p>${rangeForMonth(index)}</p></div><span class="month-chevron" aria-hidden="true">${PLAN_CHEVRON_RIGHT_ICON}</span></a>`;
  }).join('');
}
function renderDays(email = '') {
  const params = new URLSearchParams(window.location.search);
  const raw = Number(params.get('m') ?? 0);
  const monthIndex = Number.isInteger(raw) ? Math.max(0, Math.min(11, raw)) : 0;
  const month = MONTHS[monthIndex];
  const days = new Date(2027, monthIndex + 1, 0).getDate();
  const title = document.getElementById('selectedMonthTitle');
  const range = document.getElementById('selectedMonthRange');
  const container = document.getElementById('monthDays');
  if (title) title.textContent = `${month} 2027`;
  if (range) range.textContent = rangeForMonth(monthIndex);
  if (!container) return;
  const today = getLagosDate();
  const todayDay = today.year === 2027 && today.month === monthIndex + 1
    ? today.day
    : (today.year > 2027 || (today.year === 2027 && today.month > monthIndex + 1) ? days : 0);
  container.innerHTML = Array.from({ length: days }, (_, offset) => {
    const day = offset + 1;
    const dayNumber = getPlanDayNumber(2027, monthIndex + 1, day);
    const reference = chapterAt(dayNumber);
    const available = isDayAvailable(monthIndex, day, email);
    const isToday = day === todayDay;
    const href = `day.html?m=${monthIndex}&d=${day}`;
    const gradient = `linear-gradient(105deg,${MONTH_STYLES[(monthIndex + offset) % MONTH_STYLES.length]})`;
    const statusMarkup = available
      ? `<span>${isToday ? 'Today · Read' : 'Available'}</span>${PLAN_ARROW_RIGHT_ICON}`
      : `${PLAN_LOCK_ICON}<span>Locked</span>`;
    const cardContent = `<span class="day-number">${String(dayNumber).padStart(2, '0')}</span><span class="day-detail"><b>${month} ${day}</b><small>${reference}</small></span><span class="day-status">${statusMarkup}</span>`;
    return available
      ? `<a class="day-row day-open" style="--month-gradient:${gradient}" href="${href}">${cardContent}</a>`
      : `<div class="day-row day-locked" style="--month-gradient:${gradient}" aria-disabled="true">${cardContent}</div>`;
  }).join('');
}

async function init() {
  const cachedSession = readCachedAuthSession();
  const cachedEmail = cachedSession?.user?.email || '';

  try {
    const sb = await getSupabase();
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    const user = data?.session?.user;
    if (!user) {
      window.location.replace('../auth/login.html');
      return;
    }
    const email = user.email || '';
    if (page === 'study') renderMonths(email);
    if (page === 'month') renderDays(email);
    markPageHydrated(email);
  } catch (error) {
    console.error('Reading plan page:', error);
    markPageHydrated(cachedEmail);
    toast(friendlyAuthError(error));
  }
}
init();
