
import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';
import {
  fetchChapterData,
  selectKeyVerse
} from './daily-study.js';
import { todayPlanReference } from '../bible/reading-plan.js';

const TIME_ZONE = 'Africa/Lagos';
const DEFAULT_TRANSLATION = 'NKJV';

const TRANSLATIONS = [
  'KJV',
  'NKJV',
  'NIV',
  'CEV',
  'WEB',
  'YORUBA',
  'IGBO',
  'HAUSA'
];

let currentUser = null;
let currentVerse = null;
let currentVerseDate = null;
let currentArtwork = null;
let verseModalOpen = false;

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

/* Daily verse */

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

function getArtworkSource() {
  return currentArtwork?.image_source || '';
}

function isAdminArtwork() {
  return getArtworkSource().toLowerCase() === 'admin';
}

function applyArtwork(element, imageUrl) {
  if (!element) return;

  if (imageUrl) {
    element.style.backgroundImage =
      `linear-gradient(rgba(20,12,7,.42),rgba(20,12,7,.56)),url("${imageUrl}")`;

    element.classList.add('has-custom-artwork');
  } else {
    element.style.backgroundImage = '';
    element.classList.remove('has-custom-artwork');
  }
}

function updateArtworkLogos() {
  const logos = document.querySelectorAll(
    '.verse-artwork-logo, .daily-verse-logo'
  );

  logos.forEach(logo => {
    if (isAdminArtwork()) {
      logo.hidden = true;
      logo.style.display = 'none';
      return;
    }

    logo.hidden = false;
    logo.style.display = '';

    const theme = document.documentElement.dataset.theme;

    logo.src = theme === 'dark'
      ? '../assets/logo1.png'
      : '../assets/logo2.png';
  });
}

const DASHBOARD_POSTER_APPEARANCE_KEY = 'dailyWord.posterAppearance';
function dashboardPosterAppearance(){try{return localStorage.getItem(DASHBOARD_POSTER_APPEARANCE_KEY)==='light'?'light':'dark';}catch(_){return 'dark';}}
function dashboardPosterBackground(){
 try{
  if(!window.VerseBG||typeof window.VerseBG.entryForDay!=='function'||typeof window.VerseBG.svg!=='function')return 'linear-gradient(145deg,#101a31 0%,#315d72 48%,#e5b96f 100%)';
  const p=String(currentVerseDate||getLagosDate()).split('-').map(Number),y=p[0],m=p[1],d=p[2];
  let day=1;if(y===2027&&m>=1&&m<=12&&d>=1&&d<=31)day=Math.floor((Date.UTC(y,m-1,d)-Date.UTC(2027,0,1))/86400000)+1;
  if(day<1||day>365)day=1;
  const expected=currentVerse.chapterReference||todayPlanReference();
  const entry=String(expected).trim().toLowerCase()==='genesis 1'?window.VerseBG.entryForDay(1):window.VerseBG.entryForDay(day);
  if(entry.ref!==expected)return 'linear-gradient(145deg,#101a31 0%,#315d72 48%,#e5b96f 100%)';
  const scene=String(expected).trim().toLowerCase()==='genesis 1'?'light':entry.scene;
  return 'url("data:image/svg+xml;charset=utf-8,'+encodeURIComponent(window.VerseBG.svg(scene,{width:2160,height:2700}))+'")';
 }catch(e){console.warn('Dashboard poster illustration:',e);return 'linear-gradient(145deg,#101a31 0%,#315d72 48%,#e5b96f 100%)';}
}
function buildDashboardPoster(full){
 const appearance=dashboardPosterAppearance(),poster=document.createElement('div');
 poster.className=(full?'daily-poster-full':'daily-verse-preview')+' daily-poster-'+appearance;
 poster.style.setProperty('--daily-poster-background',dashboardPosterBackground());
 const brand=document.createElement('div');brand.className='daily-poster-brand';
 const logo=document.createElement('img');logo.src=appearance==='light'?'../assets/logo2.png':'../assets/logo1.png';logo.alt='Daily Word';brand.appendChild(logo);
 const area=document.createElement('div');area.className='daily-poster-verse-area';
 const quote=document.createElement('span');quote.className='daily-poster-quote';quote.textContent='“'+currentVerse.text+'”';
 const ref=document.createElement('span');ref.className='daily-poster-reference';ref.textContent=currentVerse.reference;
 const label=document.createElement('span');label.className='daily-poster-label';label.textContent='VERSE OF THE DAY';
 area.append(quote,ref,label);poster.append(brand,area);requestAnimationFrame(()=>fitDashboardPosterText(poster));return poster;
}
function fitDashboardPosterText(poster){
 if(!poster||!poster.isConnected)return;const area=poster.querySelector('.daily-poster-verse-area'),brand=poster.querySelector('.daily-poster-brand');if(!area||!brand)return;
 const mobile=window.matchMedia('(max-width:700px)').matches,min=mobile?14:16;let size=poster.classList.contains('daily-poster-full')?(mobile?24:25):(mobile?20:22);
 const style=getComputedStyle(poster),pad=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom),gap=parseFloat(style.rowGap||style.gap)||0;
 const available=Math.max(90,poster.clientHeight-brand.getBoundingClientRect().height-pad-gap*2-8);
 for(;size>=min;size--){poster.style.setProperty('--daily-poster-fit-size',size+'px');if(area.getBoundingClientRect().height<=available)break;}
 const dense=area.getBoundingClientRect().height>available;poster.classList.toggle('daily-poster-dense',dense);if(dense)poster.style.setProperty('--daily-poster-fit-size',min+'px');
}
function applyDashboardPosterAppearance(value){
 const selected=value==='light'?'light':'dark';try{localStorage.setItem(DASHBOARD_POSTER_APPEARANCE_KEY,selected);}catch(_){} const modalLogo=$('[data-verse-modal-logo]');if(modalLogo)modalLogo.src=selected==='light'?'../assets/logo2.png':'../assets/logo1.png'; const toggle=$('verseAppearanceButton');if(toggle){const switchTo=selected==='dark'?'light':'dark';toggle.setAttribute('aria-label','Switch poster to '+switchTo+' appearance');toggle.setAttribute('title','Switch to '+switchTo+' appearance');toggle.setAttribute('aria-pressed',String(selected==='dark'));toggle.innerHTML=selected==='dark'?'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2Z"/></svg>';}
 document.querySelectorAll('#dashboardVersePosterHost .daily-verse-preview,#versePreviewArtwork.daily-poster-full').forEach(p=>{p.classList.toggle('daily-poster-light',selected==='light');p.classList.toggle('daily-poster-dark',selected==='dark');const logo=p.querySelector('.daily-poster-brand img');if(logo)logo.src=selected==='light'?'../assets/logo2.png':'../assets/logo1.png';requestAnimationFrame(()=>fitDashboardPosterText(p));});
}
function renderVerseArtwork(){
 if(!currentVerse)return;setText('dashboardVerseDate',getVerseDateLabel(currentVerseDate));
 const host=$('dashboardVersePosterHost');if(host){host.replaceChildren();const trigger=document.createElement('button');trigger.type='button';trigger.id='dashboardVerseOpen';trigger.className='dashboard-poster-trigger';trigger.setAttribute('aria-label',"Open today's Bible verse poster");trigger.appendChild(buildDashboardPoster(false));trigger.addEventListener('click',openVerseModal);host.appendChild(trigger);renderDashboardVerseActions();}
 const old=$('versePreviewArtwork');if(old){const poster=buildDashboardPoster(true);poster.id='versePreviewArtwork';old.replaceWith(poster);}
}
function renderDashboardVerseActions(){
 const card=$('dashboardVerseCard');if(!card||card.querySelector('.daily-verse-social'))return;
 const actions=document.createElement('div');actions.className='daily-verse-social';
 actions.innerHTML='<div class="daily-verse-action"><button type="button" id="dailyVerseLike" aria-label="Like this verse"><svg viewBox="0 0 24 24"><path d="M20.8 8.6c0 5.4-8.8 11-8.8 11s-8.8-5.6-8.8-11A4.6 4.6 0 0 1 12 6.5a4.6 4.6 0 0 1 8.8 2.1Z"/></svg></button><span class="daily-verse-action-count" id="dailyVerseLikeCount">0</span><span class="daily-verse-action-label">Like</span></div><div class="daily-verse-action"><button type="button" id="dailyVerseCommentsToggle" aria-label="Comment on this verse"><svg viewBox="0 0 24 24"><path d="M20.5 11.5a8.2 8.2 0 0 1-8.5 8.2 9.1 9.1 0 0 1-4-.9L3 20l1.4-4.5a8 8 0 0 1-1.4-4A8.2 8.2 0 0 1 11.5 3h.5a8.2 8.2 0 0 1 8.5 8.5Z"/></svg></button><span class="daily-verse-action-count" id="dailyVerseCommentCount">0</span><span class="daily-verse-action-label">Comment</span></div><div class="daily-verse-action"><button type="button" id="dailyVerseShare" aria-label="Share this verse"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4"/></svg></button><span class="daily-verse-action-count" id="dailyVerseShareCount">0</span><span class="daily-verse-action-label">Share</span></div><div class="daily-verse-action daily-verse-more"><button type="button" id="dailyVerseMore" aria-label="More verse options" aria-expanded="false"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg></button><span class="daily-verse-action-count">&nbsp;</span><span class="daily-verse-action-label">More</span><div class="daily-verse-more-menu" id="dailyVerseMoreMenu"><button type="button" id="readFullDailyVerse">Read full Bible verse</button><button type="button" id="compareDailyVerse">Compare versions</button></div></div>';
 card.appendChild(actions);
 $('dailyVerseLike').addEventListener('click',async()=>{try{await toggleDailyVerseLike();}catch(e){toast(friendlyAuthError(e));}});
 $('dailyVerseCommentsToggle').addEventListener('click',()=>{openVerseModal();const panel=document.querySelector('.verse-preview-panel');panel?.classList.remove('is-reading-full');panel?.classList.add('is-reading-comments');const area=$('verseCommentArea');if(area)area.hidden=false;const heading=$('versePreviewHeading');if(heading)heading.textContent='Comments';getSupabase().then(sb=>loadDailyVerseComments(sb)).catch(error=>toast(friendlyAuthError(error)));});
 $('dailyVerseShare').addEventListener('click',shareDashboardVersePoster);
 $('dailyVerseMore').addEventListener('click',()=>{const menu=$('dailyVerseMoreMenu');menu.classList.toggle('show');$('dailyVerseMore').setAttribute('aria-expanded',String(menu.classList.contains('show')));});
 $('readFullDailyVerse').addEventListener('click',()=>{ $('dailyVerseMoreMenu').classList.remove('show');$('dailyVerseMore').setAttribute('aria-expanded','false');openVerseModal();readFullDailyVerse();});
 $('compareDailyVerse').addEventListener('click',()=>{ $('dailyVerseMoreMenu').classList.remove('show');$('dailyVerseMore').setAttribute('aria-expanded','false');compareDailyVerseVersions();});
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

async function loadDailyVerse(sb) {
  currentVerseDate = getLagosDate();

  const reference = todayPlanReference();

  const passage = await fetchChapterData(
    reference,
    DEFAULT_TRANSLATION
  );

  const verse = String(reference).trim().toLowerCase() === 'genesis 1'
    ? passage.verses.find(item => Number(item.number) === 3) || selectKeyVerse(passage.verses)
    : selectKeyVerse(passage.verses);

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

  // Use the same selected Scripture as the public homepage poster.
  currentArtwork = null;

  renderVerseArtwork();
}

async function loadDashboardVerseActionCounts(sb) {
  if (!currentVerseDate || !currentVerse) return;
  try {
    const [comments, shares] = await Promise.all([
      sb.from('daily_verse_comments').select('id', { count: 'exact', head: true }).eq('verse_date', currentVerseDate).eq('verse_reference', currentVerse.reference),
      sb.from('daily_verse_shares').select('id', { count: 'exact', head: true }).eq('verse_date', currentVerseDate).eq('verse_reference', currentVerse.reference)
    ]);
    if (comments.error) throw comments.error;
    if (shares.error) throw shares.error;
    if ($('dailyVerseCommentCount')) $('dailyVerseCommentCount').textContent = comments.count || 0;
    if ($('dailyVerseShareCount')) $('dailyVerseShareCount').textContent = shares.count || 0;
  } catch (error) {
    console.warn('Daily verse action counts:', error);
  }
}

async function recordDashboardVerseShare() {
  if (!currentVerseDate || !currentVerse) return;
  try {
    const sb = await getSupabase();
    const { error } = await sb.from('daily_verse_shares').insert({
      verse_date: currentVerseDate,
      verse_reference: currentVerse.reference,
      user_id: currentUser?.id || null
    });
    if (error) throw error;
    await loadDashboardVerseActionCounts(sb);
  } catch (error) {
    console.warn('Unable to record dashboard verse share:', error);
  }
}

/* Likes */

let dailyVerseLikePending = false;

async function loadDailyVerseLikes(sb) {
  if (!currentUser || !currentVerseDate) return;

  const { data, error } = await sb
    .from('daily_verse_likes')
    .select('id,user_id')
    .eq('verse_date', currentVerseDate)
    .eq('verse_reference', currentVerse.reference);

  if (error) throw error;

  const rows = data || [];

  const mine = rows.some(
    row => row.user_id === currentUser.id
  );

  const buttons = [$('verseLikeButton'), $('dailyVerseLike')].filter(Boolean);
  buttons.forEach(button => {
    button.classList.toggle('active', mine);
    button.setAttribute('aria-pressed', String(mine));
  });
  ['verseLikeCount', 'dailyVerseLikeCount'].forEach(id => {
    const count = $(id);
    if (count) count.textContent = rows.length;
  });
}

async function toggleDailyVerseLike() {
  if (!currentUser || !currentVerseDate || dailyVerseLikePending) return;

  dailyVerseLikePending = true;

  const buttons = [
    $('verseLikeButton'),
    $('dailyVerseLike')
  ].filter(Boolean);

  buttons.forEach(button => {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  });

  try {
    const sb = await getSupabase();

    const { data: existing, error: findError } = await sb
      .from('daily_verse_likes')
      .select('id')
      .eq('verse_date', currentVerseDate)
      .eq('verse_reference', currentVerse.reference)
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
          verse_reference: currentVerse.reference,
          user_id: currentUser.id
        });

      // Another tab or overlapping request may have inserted the same like
      // after our lookup. Treat PostgreSQL's unique-key response as already liked.
      if (error && error.code !== '23505') throw error;
    }

    await loadDailyVerseLikes(sb);

    if (!existing) {
      buttons.forEach(button => {
        button.classList.add('active');
        button.setAttribute('aria-pressed', 'true');
      });
    }
  } finally {
    dailyVerseLikePending = false;

    buttons.forEach(button => {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    });
  }
}

/* Comments */

async function loadDailyVerseComments(sb) {
  const list = firstElement(
    'verseCommentsList',
    'dailyVerseCommentList'
  );

  if (!list || !currentVerseDate) return;

  const { data, error } = await sb
    .from('daily_verse_comments')
    .select('id,user_id,content,created_at')
    .eq('verse_date', currentVerseDate)
    .eq('verse_reference', currentVerse.reference)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const comments = data || [];
  if ($('dailyVerseCommentCount')) $('dailyVerseCommentCount').textContent = comments.length;

  if (!comments.length) {
    list.innerHTML = `
      <p class="empty-inline">
        No comments yet. Start the conversation.
      </p>
    `;
    return;
  }

  const userIds = [
    ...new Set(comments.map(item => item.user_id))
  ];

  const { data: profiles, error: profileError } = await sb
    .from('profiles')
    .select('id,username,full_name')
    .in('id', userIds);

  if (profileError) {
    console.warn('Comment authors:', profileError);
  }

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

  const input = firstElement(
    'verseCommentInput',
    'dailyVerseCommentInput'
  );

  const content = input?.value.trim();

  if (!content) return;

  if (!currentUser) {
    toast('Please log in to comment.');
    return;
  }

  const button = document.querySelector(
    '#verseCommentForm button[type="submit"], #dailyVerseCommentForm button[type="submit"], #dailyVerseCommentSubmit'
  );

  if (button) button.disabled = true;

  try {
    const sb = await getSupabase();

    const { error } = await sb
      .from('daily_verse_comments')
      .insert({
        verse_date: currentVerseDate,
        verse_reference: currentVerse.reference,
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
    if (button) button.disabled = false;
  }
}

/* Verse preview modal */

function openVerseModal() {
  const modal = firstElement(
    'versePreviewModal',
    'dailyVerseModal'
  );

  if (!modal) return;

  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');

  document.body.classList.add('daily-verse-modal-open');

  verseModalOpen = true;

  getSupabase()
    .then(async sb => {
      await Promise.all([
        loadDailyVerseLikes(sb),
        loadDailyVerseComments(sb)
      ]);
    })
    .catch(error => {
      console.error(error);
      toast(friendlyAuthError(error));
    });
}

function closeVerseModal() {
  const modal = firstElement(
    'versePreviewModal',
    'dailyVerseModal'
  );

  if (!modal) return;

  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.querySelector('.verse-preview-panel')?.classList.remove('is-reading-full', 'is-reading-comments');
  const heading = $('versePreviewHeading');
  if (heading) heading.textContent = 'Bible Verse of the Day';
  const fullHeading = $('verseFullText')?.querySelector('h3');
  if (fullHeading) fullHeading.hidden = false;

  document.body.classList.remove('daily-verse-modal-open');

  verseModalOpen = false;
}

function toggleComments() {
  const comments = firstElement(
    'verseCommentArea',
    'dailyVerseComments'
  );

  if (!comments) return;

  comments.hidden = !comments.hidden;
}

function toggleMoreMenu() {
  const menu = firstElement(
    'verseMoreMenu',
    'dailyVerseMoreMenu'
  );

  if (!menu) return;

  menu.hidden = !menu.hidden;

  const button = firstElement(
    'verseMoreButton',
    'dailyVerseMore'
  );

  button?.setAttribute('aria-expanded', String(!menu.hidden));
}

/* Compare Bible translations */

async function compareDailyVerseVersions() {
  const modal = $('verseVersionsModal');
  const oldPanel = $('dailyVerseVersionPanel');

  const container = firstElement(
    'verseVersionsList',
    'dailyVerseVersions'
  );

  if (!container || !currentVerse) return;

  if (modal) {
    modal.hidden = false;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  if (oldPanel) {
    oldPanel.hidden = false;
  }

  setText(
    ['verseVersionsReference', 'dailyVerseVersionsReference'],
    currentVerse.reference
  );

  container.innerHTML =
    '<p>Loading Bible translations...</p>';

  const translationNames = { KJV: 'King James Version', NKJV: 'New King James Version', NIV: 'New International Version', CEV: 'Contemporary English Version', WEB: 'World English Bible', YORUBA: 'Yoruba Bible', IGBO: 'Igbo Bible', HAUSA: 'Hausa Bible' };

  const results = await Promise.all(
    TRANSLATIONS.map(async key => {
      try {
        const passage = await fetchChapterData(
          currentVerse.chapterReference,
          key
        );

        const verse = passage.verses.find(
          item =>
            Number(item.number) === Number(currentVerse.number)
        );

        return {
          key,
          text: verse?.text ||
            'This verse is unavailable in this translation.'
        };
      } catch (error) {
        console.warn(`Unable to load ${key}:`, error);

        return {
          key,
          text: 'Unable to load this translation.'
        };
      }
    })
  );

  container.innerHTML = results.map(item => `
    <article class="daily-verse-version">
      <span class="daily-verse-version-label">${escapeHTML(translationNames[item.key] || item.key)}</span>
      <p>${escapeHTML(item.text)}</p>
    </article>
  `).join('');
}

function closeVersionsModal() {
  const modal = $('verseVersionsModal');

  if (!modal) return;

  modal.classList.remove('is-open');
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
}

/* Read the complete chapter */

async function readFullDailyVerse() {
  if (!currentVerse) return;

  const panel = firstElement(
    'verseFullText',
    'dailyVerseFullText'
  );

  const content = firstElement(
    'verseFullTextContent',
    'dailyVerseContext'
  );

  if (!content) return;

  if (panel) {
    panel.hidden = false;
    panel.classList.add('is-open');
  }

  const previewPanel = document.querySelector('.verse-preview-panel');
  previewPanel?.classList.remove('is-reading-comments');
  previewPanel?.classList.add('is-reading-full');
  const modalHeading = $('versePreviewHeading');
  if (modalHeading) modalHeading.textContent = `Read ${currentVerse.chapterReference || 'Bible chapter'}`;
  const modal = firstElement('versePreviewModal', 'dailyVerseModal');
  const moreMenu = firstElement('verseMoreMenu', 'dailyVerseMoreMenu');
  if (moreMenu) moreMenu.hidden = true;

  const versionKey = String(
    currentVerse.translation || DEFAULT_TRANSLATION
  ).trim();

  const versionLabels = {
    KJV: 'KJV',
    NKJV: 'NKJV',
    NIV: 'NIV',
    CEV: 'CEV',
    WEB: 'WEB',
    Yoruba: 'Yoruba',
    Igbo: 'Igbo',
    Hausa: 'Hausa'
  };

  const versionLabel =
    versionLabels[versionKey] || versionKey.toUpperCase();

  const chapterReference =
    currentVerse.chapterReference || currentVerse.reference || 'Daily reading';

  const heading = panel?.querySelector('h3');
  if (heading) heading.hidden = true;

  setText('verseFullTextReference', `${chapterReference} · ${versionLabel}`);

  content.innerHTML =
    '<p class="verse-full-text-loading">Loading the full chapter...</p>';

  try {
    const passage = await fetchChapterData(
      currentVerse.chapterReference,
      currentVerse.translation
    );

    content.innerHTML = passage.verses.map(verse => `
      <p>
        <b>${escapeHTML(verse.number)}</b>
        ${escapeHTML(verse.text)}
      </p>
    `).join('');
  } catch (error) {
    content.textContent = friendlyAuthError(error);
  }
}

/* Share verse and artwork */

async function shareDailyVerse() {
  if (!currentVerse) return;

  const caption =
    `${currentVerse.text}\n\n${currentVerse.reference}\n\n365 Bible Reading`;

  const imageURL = currentArtwork?.image_url;

  if (imageURL && navigator.share && navigator.canShare) {
    try {
      const response = await fetch(imageURL);

      if (!response.ok) {
        throw new Error('Unable to retrieve the artwork.');
      }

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
        await recordDashboardVerseShare();
        return;
      }
    } catch (error) {
      if (error.name === 'AbortError') return;

      console.warn('Image sharing fallback:', error);
    }
  }

  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Bible Verse of the Day',
        text: caption,
        url: window.location.href
      });
      await recordDashboardVerseShare();
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }

  try {
    await navigator.clipboard.writeText(
      `${caption}\n\n${window.location.href}`
    );
    await recordDashboardVerseShare();

    toast(
      'Verse caption and link copied. You can share the artwork from the preview.'
    );
  } catch {
    toast('Sharing is not supported by this browser.');
  }
}

async function downloadDashboardVersePoster(){
 if(!currentVerse||!window.VerseBG){toast('The poster is not ready yet.');return;}
 try{
  toast('Preparing your poster...');
  const date=String(currentVerseDate||getLagosDate()).split('-').map(Number);let day=1;
  if(date[0]===2027)day=Math.floor((Date.UTC(date[0],date[1]-1,date[2])-Date.UTC(2027,0,1))/86400000)+1;
  if(day<1||day>365)day=1;
  const ref=currentVerse.chapterReference||todayPlanReference();
  const entry=String(ref).toLowerCase()==='genesis 1'?window.VerseBG.entryForDay(1):window.VerseBG.entryForDay(day);
  const scene=String(ref).toLowerCase()==='genesis 1'?'light':entry.scene;
  const svg=window.VerseBG.svg(scene,{width:1080,height:1350});
  const bg=new Image();const svgUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  await new Promise((resolve,reject)=>{bg.onload=resolve;bg.onerror=reject;bg.src=svgUrl;});
  const canvas=document.createElement('canvas');canvas.width=1620;canvas.height=2025;const ctx=canvas.getContext('2d');ctx.scale(1.5,1.5);ctx.drawImage(bg,0,0,1080,1350);URL.revokeObjectURL(svgUrl);
  const light=dashboardPosterAppearance()==='light';ctx.fillStyle=light?'rgba(255,248,238,.84)':'rgba(19,13,10,.62)';ctx.fillRect(90,430,900,490);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=light?'#382316':'#fffaf4';let size=46,lines=[];const quote='“'+currentVerse.text+'”';
  const wrap=()=>{ctx.font='600 '+size+'px sans-serif';lines=[];let line='';quote.split(/\s+/).forEach(word=>{const next=line?line+' '+word:word;if(ctx.measureText(next).width>820&&line){lines.push(line);line=word;}else line=next;});if(line)lines.push(line);};
  wrap();while(lines.length*size*1.35>360&&size>22){size-=2;wrap();}const lineHeight=size*1.35;const start=650-lines.length*lineHeight/2;lines.forEach((line,i)=>ctx.fillText(line,540,start+i*lineHeight));
  ctx.font='700 30px sans-serif';ctx.fillText(currentVerse.reference,540,830);ctx.font='700 23px sans-serif';ctx.fillText('BIBLE VERSE OF THE DAY',540,875);
  const logo=new Image();logo.src=light?'../assets/logo2.png':'../assets/logo1.png';try{await logo.decode();ctx.drawImage(logo,410,70,260,100);}catch(e){}
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('Could not create poster.');
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='Daily-Word-Verse-of-the-Day.png';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);toast('Poster downloaded.');
 }catch(error){console.error(error);toast('Unable to download the poster.');}
}
async function shareDashboardVersePoster(){
 if(!currentVerse)return;const text=currentVerse.text+'\n\n'+currentVerse.reference+'\n\n365 Bible Reading';
 try{if(navigator.share){await navigator.share({title:'Bible Verse of the Day',text,url:location.href});await recordDashboardVerseShare();return;}await navigator.clipboard.writeText(text+'\n'+location.href);await recordDashboardVerseShare();toast('Verse and link copied.');}catch(error){if(error.name!=='AbortError')toast('Sharing is unavailable in this browser.');}
}

/* Connect verse buttons */

function setupVerseInteractions() {
  document.addEventListener('click', event => {
    const menu = $('dailyVerseMoreMenu');
    const button = $('dailyVerseMore');
    if (!menu || !button || menu.contains(event.target) || button.contains(event.target)) return;
    menu.classList.remove('show');
    button.setAttribute('aria-expanded', 'false');
  });

  const openButton = firstElement(
    'dashboardVerseOpen',
    'openDailyVerse'
  );

  openButton?.addEventListener('click', openVerseModal);

  // Match the close attributes in dashboard.html.
  document.querySelectorAll('[data-verse-close]')
    .forEach(button => {
      button.addEventListener('click', closeVerseModal);
    });

  $('verseLikeButton')?.addEventListener('click', async () => {
    try {
      await toggleDailyVerseLike();
    } catch (error) {
      toast(friendlyAuthError(error));
    }
  });

  $('verseCommentButton')?.addEventListener(
    'click',
    toggleComments
  );

  $('verseCommentForm')?.addEventListener(
    'submit',
    postDailyVerseComment
  );

  $('dailyVerseCommentForm')?.addEventListener(
    'submit',
    postDailyVerseComment
  );

  $('verseShareButton')?.addEventListener('click', shareDashboardVersePoster);
  $('verseDownloadButton')?.addEventListener('click', downloadDashboardVersePoster);
  $('verseAppearanceButton')?.addEventListener('click',()=>applyDashboardPosterAppearance(dashboardPosterAppearance()==='dark'?'light':'dark'));

  $('verseMoreButton')?.addEventListener(
    'click',
    toggleMoreMenu
  );

  $('compareVerseVersionsButton')?.addEventListener(
    'click',
    compareDailyVerseVersions
  );

  $('readFullVerseButton')?.addEventListener(
    'click',
    readFullDailyVerse
  );

  // Match the close attributes in dashboard.html.
  document.querySelectorAll('[data-versions-close]')
    .forEach(button => {
      button.addEventListener('click', closeVersionsModal);
    });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (verseModalOpen) closeVerseModal();
      closeVersionsModal();
    }
  });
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

    updateArtworkLogos();
    const modalLogo=$('[data-verse-modal-logo]');if(modalLogo)modalLogo.src=theme==='dark'?'../assets/logo1.png':'../assets/logo2.png';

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

/* Dashboard initialisation */

async function initDashboard() {
  prepareWelcomeGreeting();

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

    await Promise.all([
      loadDashboardData(sb, user),
      loadDailyVerse(sb).then(async () => {
        await Promise.all([loadDailyVerseLikes(sb), loadDashboardVerseActionCounts(sb)]);
      }),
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
