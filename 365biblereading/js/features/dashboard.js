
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

  const attended = new Set(
    attendance.map(row => row.study_date)
  );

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

/* Welcome greeting */

function prepareWelcomeGreeting() {
  const heading = $('dashboardWelcomeName');
  if (!heading) return;

  heading.style.visibility = 'hidden';
}

async function loadProfileName(sb, user) {
  let username = user.user_metadata?.username || '';

  const { data, error } = await sb
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.warn('Profile username:', error);
  }

  if (data?.username) {
    username = data.username;
  }

  if (!username) {
    username = user.email?.split('@')[0] || 'Reader';
  }

  const heading = $('dashboardWelcomeName');

  if (heading) {
    heading.textContent = `Welcome back, ${username}`;
    heading.style.visibility = 'visible';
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
    streakLarge.innerHTML =
      `${streak} <small>day streak</small>`;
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

/* Community reflections */

async function loadCommunityReflections(sb) {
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

    const ids = [
      ...new Set(posts.map(post => post.user_id))
    ];

    const { data: authors, error: authorError } = await sb
      .from('reflection_authors')
      .select('id,username')
      .in('id', ids);

    if (authorError) throw authorError;

    const authorMap = new Map(
      (authors || []).map(author => [
        author.id,
        author.username
      ])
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
      </div>
    `;
  }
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


/* Admin-controlled dashboard hero content and styling; existing layout is preserved. */
function applyDashboardHeroConfig(config={},imageUrl=''){
 const hero=document.querySelector('.hero');if(!hero)return;
 const image=hero.querySelector('.hero-image');
 const overlay=Math.max(0,Math.min(95,Number(config.overlay??94)))/100;
 if(image){
  const fallback='https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=1200&auto=format&fit=crop&q=85';
  const url=(imageUrl||fallback).replace(/["\\]/g,'');
  image.style.backgroundImage='linear-gradient(90deg,rgba(83,35,8,'+overlay+'),rgba(65,28,8,'+(overlay*.766)+' ) 55%,rgba(35,15,7,'+(overlay*.553)+')),url("'+url+'")';
 }
 const set=(selector,value)=>{const el=hero.querySelector(selector);if(el&&value!=null){let text=String(value);el.textContent=text;if(text.includes('\\n'))el.style.whiteSpace='pre-line';}};
 set('[data-dashboard-hero-kicker]',config.kicker);set('[data-dashboard-hero-heading]',config.heading);
 set('[data-dashboard-hero-description]',config.description);set('[data-dashboard-hero-button]',config.buttonText);
 const defaults={kicker:{align:'left',color:'#f5e7d2',size:11,weight:800,width:100,lineHeight:1.4},heading:{align:'left',color:'#ffffff',size:27,weight:800,width:100,lineHeight:1.15},description:{align:'left',color:'#f5e7d2',size:15,weight:400,width:100,lineHeight:1.8},primaryButton:{align:'left',bg:'#fffdfa',color:'#4b210b',size:14,weight:800}};
 const elements={...defaults,...(config.elements||{})};
 const legacy=config.styles?.all||{};
 if(!config.elements&&Object.keys(legacy).length){
  const align=legacy.align||'left';
  elements.kicker={...elements.kicker,align,color:legacy.kickerColor||elements.kicker.color};
  elements.heading={...elements.heading,align,color:legacy.headingColor||elements.heading.color,size:legacy.headingSize||elements.heading.size,weight:legacy.headingWeight||elements.heading.weight,width:legacy.headingWidth||100,lineHeight:legacy.headingLineHeight||elements.heading.lineHeight};
  elements.description={...elements.description,align,color:legacy.descriptionColor||elements.description.color,size:legacy.descriptionSize||elements.description.size,weight:legacy.descriptionWeight||400,width:legacy.descriptionWidth||100,lineHeight:legacy.descriptionLineHeight||1.8};
  elements.primaryButton={...elements.primaryButton,bg:legacy.buttonBg||elements.primaryButton.bg,color:legacy.buttonColor||elements.primaryButton.color};
 }
 const applyText=(selector,s)=>{const el=hero.querySelector(selector);if(!el||!s)return;el.style.display='block';el.style.textAlign=s.align||'left';el.style.color=s.color||'';el.style.fontSize=(s.size||15)+'px';el.style.fontWeight=s.weight||400;el.style.width='100%';el.style.maxWidth=(s.width||100)+'%';el.style.lineHeight=s.lineHeight||1.5;el.style.marginLeft=s.align==='center'||s.align==='right'?'auto':'0';el.style.marginRight=s.align==='center'?'auto':'0';};
 applyText('[data-dashboard-hero-kicker]',elements.kicker);applyText('[data-dashboard-hero-heading]',elements.heading);applyText('[data-dashboard-hero-description]',elements.description);
 const button=hero.querySelector('[data-dashboard-hero-button]'),bs=elements.primaryButton;
 if(button&&bs){button.style.display='inline-flex';button.style.justifySelf=bs.align==='center'?'center':bs.align==='right'?'end':'start';button.style.marginLeft=bs.align==='center'||bs.align==='right'?'auto':'0';button.style.marginRight=bs.align==='center'?'auto':'0';button.style.backgroundColor=bs.bg||'';button.style.color=bs.color||'';button.style.fontSize=(bs.size||14)+'px';button.style.fontWeight=bs.weight||800;}
}
async function loadDashboardHeroSettings(sb){
 const hero=document.querySelector('.hero');if(!hero)return;
 try{
  const {data,error}=await sb.from('daily_word_site_settings').select('setting_key,setting_value').in('setting_key',['dashboard_hero_image_url','dashboard_hero_config']);
  if(error)throw error;
  const settings=new Map((data||[]).map(x=>[x.setting_key,x.setting_value]));
  applyDashboardHeroConfig(JSON.parse(settings.get('dashboard_hero_config')||'{}'),settings.get('dashboard_hero_image_url')||'');
 }catch(error){console.warn('Dashboard hero settings could not be loaded:',error.message);}
}
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||event.data?.type!=='daily-word-admin-preview')return;
 applyDashboardHeroConfig(event.data.config||{},event.data.imageUrl||'');
});
/* Dashboard initialisation */

async function initDashboard() {
  prepareWelcomeGreeting();

  setupQuickActions();
  setupThemeToggle();
  setupLogout();
  if (new URLSearchParams(location.search).get('adminPreview') === '1') return;

  try {
    const sb = await getSupabase();
    await loadDashboardHeroSettings(sb);

    const {
      data: { user },
      error
    } = await sb.auth.getUser();

    if (error) throw error;

    if (!user) {
      window.location.replace('../auth/login.html');
      return;
    }

    await loadProfileName(sb, user);

    await Promise.all([
      loadDashboardData(sb, user),
      loadDailyVerse(),
      loadCommunityReflections(sb)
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
