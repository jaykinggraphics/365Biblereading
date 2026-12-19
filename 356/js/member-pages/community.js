
/* =========================================================
   DAILY WORD — COMMUNITY
   File: js/features/community.js
   ========================================================= */

import {
  getSupabase,
  readCachedAuthSession,
  signOutMember
} from '../supabase.js';

import {
  toast,
  friendlyAuthError,
  escapeHTML,
  escapeAttribute,
  readPageCache,
  writePageCache,
  markPageHydrated,
  syncThemeLogos
} from '../helpers.js';

import {
  MONTHS,
  PLAN_YEAR,
  getLagosDate,
  getLagosDayBounds,
  getPlanDayNumber,
  getPlanDateFromDayNumber,
  isTestAccess,
  matchesChapterReference,
  todayPlanReference
} from '../bible/reading-plan.js';


let currentUser = null;
let communityModalItems = [];
let communityModalIndex = 0;
let activeArchiveFilter = null;

const COMMUNITY_HEART_ICON = '<svg class="community-action-icon community-action-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg>';
const COMMUNITY_COPY_ICON = '<svg class="community-action-icon community-action-copy" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const COMMUNITY_SHARE_ICON = '<svg class="community-action-icon community-action-share" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 3.5 10.5 14.5"/><path d="m21.5 3.5-6.5 17-4.5-6-6-4.5 17-6.5Z"/></svg>';
const COMMUNITY_PREV_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
const COMMUNITY_NEXT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';


/* =========================================================
   HELPERS
   ========================================================= */

function getElement(id) {
  return document.getElementById(id);
}


async function getCommunityUser() {
  const sb = await getSupabase();

  const { data, error } = await sb.auth.getSession();

  if (error) throw error;

  const user = data?.session?.user || null;

  if (!user) {
    throw new Error('Please log in to continue.');
  }

  currentUser = user;

  return {
    sb,
    user
  };
}


function getVisitorLikeId() {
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


function getShareText(item) {
  return `${item.username || 'Reader'}: ${item.content}

${item.chapter_reference || 'Bible reflection'}`;
}


/* =========================================================
   COMMUNITY STYLES
   ========================================================= */

function ensureCommunityStyles() {
  if (getElement('communityFeatureStyles')) return;

  const style = document.createElement('style');

  style.id = 'communityFeatureStyles';

  style.textContent = `
    .community-entry {
      padding: 18px;
      margin: 0;
      border: 1px solid var(--line);
      border-radius: 15px;
      background: var(--bg);
      color: var(--ink);
    }

    .community-author-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
    }

    .community-author-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex-wrap: wrap;
    }

    .community-author-avatar {
      width: 34px;
      height: 34px;
      flex: 0 0 34px;
      border-radius: 50%;
      object-fit: cover;
      border: 1px solid var(--line);
      background: var(--surface);
    }

    .community-author-avatar-fallback {
      display: grid;
      place-items: center;
      color: var(--blue);
      background: var(--blue-pale);
    }

    .community-author-avatar-fallback svg {
      width: 17px;
      height: 17px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .community-author {
      display: inline-flex;
      align-items: center;
      width: fit-content;
      max-width: 100%;
      padding: 4px 10px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--blue-pale);
      color: var(--blue);
      font-size: 13px;
      font-weight: 800;
      line-height: 1.35;
    }

    .community-author-caption {
      font-size: 12px;
      color: var(--muted);
      font-weight: 500;
    }

    .community-date,
    .community-modal-meta {
      font-size: 12px;
      color: var(--muted);
      flex: 0 0 auto;
    }

    .community-preview {
      font-size: 14px;
      line-height: 1.75;
      margin: 6px 0 0;
      color: var(--ink);
      overflow-wrap: anywhere;
    }

    .community-reference {
      display: inline-block;
      width: fit-content;
      margin: 12px 0 2px;
      padding: 5px 11px;
      border: 1px solid var(--line);
      border-radius: 30px;
      background: var(--blue-pale);
      color: var(--blue-dark);
      font-size: 12px;
      font-weight: 750;
    }

    .community-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
    }

    .community-action,
    .community-open {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--blue-dark);
      border-radius: 9px;
      padding: 8px 13px;
      font: inherit;
      font-size: 12px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      transition: background .16s ease, border-color .16s ease, color .16s ease;
    }

    .community-action svg {
      width: 15px;
      height: 15px;
      flex: none;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .community-action.active .community-action-heart {
      fill: currentColor;
    }

    .community-action-count {
      font-variant-numeric: tabular-nums;
    }

    .community-action:hover {
      background: var(--blue-pale);
      border-color: var(--blue);
      color: var(--blue-dark);
    }

    .community-action.active {
      background: var(--burnt);
      border-color: var(--burnt);
      color: #fffaf2;
    }

    .community-open {
      margin-top: 12px;
      background: var(--blue-pale);
      color: var(--blue-dark);
      border-color: var(--line);
      font-weight: 750;
    }

    .community-open:hover {
      background: var(--burnt);
      border-color: var(--burnt);
      color: #fffaf2;
    }

    .community-modal {
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: rgba(22,12,7,.62);
      backdrop-filter: blur(5px);
      -webkit-backdrop-filter: blur(5px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }

    .community-modal.show {
      display: flex;
    }

    .community-modal-panel {
      position: relative;
      width: min(640px,100%);
      max-height: 85dvh;
      overflow-y: auto;
      overflow-x: hidden;
      touch-action: pan-y;
      background: var(--surface);
      color: var(--ink);
      border: 1px solid var(--line);
      border-radius: 19px;
      box-shadow: var(--shadow);
      padding: 24px;
    }

    .community-modal-stage {
      will-change: transform, opacity;
      transition: transform .22s cubic-bezier(.22, 1, .36, 1), opacity .22s ease;
    }

    .community-modal-stage.is-dragging {
      transition: none;
    }

    .community-modal-author-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 10px 0 6px;
    }

    .community-modal-close {
      position: absolute;
      right: 14px;
      top: 10px;
      width: 34px;
      height: 34px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--bg);
      color: var(--ink);
      font-size: 22px;
      line-height: 1;
      cursor: pointer;
    }

    #communityModalAuthor {
      margin: 0;
      font-size: 15px;
    }

    .community-modal-content {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      line-height: 1.8;
      margin: 14px 0 12px;
      color: var(--ink);
    }

    .community-modal-nav {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-top: 20px;
    }

    .community-modal-nav .secondary-btn svg {
      width: 16px;
      height: 16px;
      flex: none;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .community-modal-owner-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }

    .community-edit {
      color: var(--blue);
    }

    .community-delete {
      color: var(--danger);
      border-color: color-mix(in srgb, var(--danger) 35%, var(--line));
    }

    html.modal-open,
    body.modal-open {
      overflow: hidden !important;
    }

    html[data-theme="dark"] .community-action.active,
    html[data-theme="dark"] .community-open:hover {
      background: #a85a2b;
      border-color: #c17b4c;
      color: #fff8ef;
    }

    .community-dialog {
      position: fixed;
      inset: 0;
      z-index: 100001;
      background: rgba(22,12,7,.68);
      backdrop-filter: blur(5px);
      -webkit-backdrop-filter: blur(5px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }

    .community-dialog.show {
      display: flex;
    }

    .community-dialog-card {
      position: relative;
      width: min(480px, 100%);
      max-height: 88dvh;
      overflow-y: auto;
      background: var(--surface);
      color: var(--ink);
      border: 1px solid var(--line);
      border-radius: 19px;
      box-shadow: var(--shadow);
      padding: 24px;
    }

    .community-dialog-card h3 {
      margin: 0 36px 8px 0;
      font-size: 19px;
      font-weight: 800;
      color: var(--ink);
    }

    .community-dialog-copy {
      margin: 0 0 18px;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.65;
    }

    .community-dialog-icon {
      width: 50px;
      height: 50px;
      margin: 0 0 14px;
      display: grid;
      place-items: center;
      border-radius: 14px;
      background: var(--danger-bg);
      color: var(--danger);
      font-size: 24px;
      font-weight: 800;
    }

    .community-dialog-form {
      display: grid;
      gap: 12px;
    }

    .community-dialog-label {
      display: grid;
      gap: 6px;
      font-size: 12px;
      font-weight: 700;
      color: var(--muted);
    }

    .community-dialog-form input,
    .community-dialog-form textarea {
      width: 100%;
      min-width: 0;
      padding: 12px 13px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--bg);
      color: var(--ink);
      font: inherit;
    }

    .community-dialog-form textarea {
      min-height: 140px;
      resize: vertical;
      line-height: 1.7;
    }

    .community-dialog-form input:focus,
    .community-dialog-form textarea:focus {
      outline: none;
      border-color: var(--blue);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--blue) 18%, transparent);
    }

    .community-dialog-error {
      margin: 0;
      font-size: 13px;
      color: var(--danger);
      font-weight: 600;
    }

    .community-dialog-error[hidden] {
      display: none;
    }

    .community-dialog-actions {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 18px;
    }

    .community-dialog-danger-btn {
      background: var(--danger);
      color: #fffaf2;
      border: 1px solid var(--danger);
    }

    html[data-theme="dark"] .community-dialog-danger-btn {
      background: #9f3c28;
      border-color: #c25b45;
      color: #fff8f2;
    }

    .community-archive-bar {
      margin: 16px 0 0;
    }

    .community-archive-bar[hidden],
    .community-archive-active[hidden] {
      display: none !important;
    }

    .community-archive-trigger {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      padding: 12px 16px;
      border: 1px dashed var(--blue);
      border-radius: 13px;
      background: var(--blue-pale);
      color: var(--blue-dark);
      font: inherit;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: background .16s ease, border-color .16s ease, transform .16s ease;
    }

    .community-archive-trigger:hover {
      border-style: solid;
      background: color-mix(in srgb, var(--blue-pale) 80%, var(--blue) 12%);
    }

    .community-archive-trigger svg,
    .community-archive-active-copy svg {
      width: 17px;
      height: 17px;
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .community-archive-active {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin: 0 0 16px;
      padding: 12px 14px;
      border: 1px solid var(--line);
      border-radius: 13px;
      background: var(--blue-pale);
      color: var(--blue-dark);
    }

    .community-archive-active-copy {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 700;
      line-height: 1.4;
      min-width: 0;
    }

    .community-archive-active-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .community-archive-active-actions .secondary-btn,
    .community-archive-active-actions .primary-btn {
      padding: 8px 13px;
      font-size: 12px;
      min-height: 36px;
    }

    .community-dialog-form select {
      width: 100%;
      min-width: 0;
      padding: 12px 13px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--bg);
      color: var(--ink);
      font: inherit;
      cursor: pointer;
    }

    .community-dialog-form select:focus {
      outline: none;
      border-color: var(--blue);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--blue) 18%, transparent);
    }

    .community-archive-hint {
      margin: 2px 0 0;
      font-size: 12px;
      line-height: 1.5;
      color: var(--muted);
    }

    @media(max-width:520px) {
      .community-modal {
        padding: 8px;
      }

      .community-modal-panel {
        padding: 18px;
      }

      .community-dialog {
        padding: 10px;
      }

      .community-dialog-card {
        padding: 20px 16px;
      }

      .community-author-row {
        align-items: flex-start;
      }
    }
  `;

  document.head.appendChild(style);
}

function renderCommunityPosts(list, posts, authorsList, likesList, viewerId, emptyMessage = '') {
  if (!list) return;

  if (!posts?.length) {
    const fallback = activeArchiveFilter
      ? `No public reflections were shared for ${formatArchiveLabel(activeArchiveFilter)}.`
      : `No public reflections have been shared for ${todayPlanReference()} today yet. Be the first to share what stood out in your reading.`;
    list.innerHTML = `
      <div class="empty-inline">
        ${escapeHTML(emptyMessage || fallback)}
      </div>
    `;
    return;
  }

  const authors = new Map(
    (authorsList || []).map(author => [author.id, author])
  );
  const likes = likesList || [];
  const visitorId = getVisitorLikeId();

  list.innerHTML = posts.map(post => {
    const author = authors.get(post.user_id) || {};
    const username = author.username || 'Reader';
    const avatarUrl = author.avatar_url || '';
    const avatar = avatarUrl
      ? `<img class="community-author-avatar" src="${escapeAttribute(avatarUrl)}" alt="" loading="lazy">`
      : `<span class="community-author-avatar community-author-avatar-fallback" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg></span>`;

    const postLikes = likes.filter(
      like => like.reflection_id === post.id
    );

    const liked = viewerId
      ? postLikes.some(like => like.user_id === viewerId)
      : postLikes.some(like => like.visitor_id === visitorId);

    const preview = post.content.length > 140
      ? post.content.slice(0, 140) + '…'
      : post.content;

    return `
      <article
        class="community-entry"
        data-reflection-id="${escapeAttribute(post.id)}"
        data-user-id="${escapeAttribute(post.user_id)}"
        data-username="${escapeAttribute(username)}"
        data-content="${escapeAttribute(post.content)}"
        data-reference="${escapeAttribute(post.chapter_reference || 'Bible reflection')}"
        data-like-count="${postLikes.length}"
        data-liked="${liked ? 'true' : 'false'}"
      >

        <div class="community-author-row">
          <div class="community-author-meta">
            ${avatar}
            <b class="community-author">${escapeHTML(username)}</b>
          </div>

          <small class="community-date">
            ${new Date(post.created_at).toLocaleDateString()}
          </small>
        </div>

        <p class="community-preview">
          ${escapeHTML(preview)}
        </p>

        <span class="community-reference">
          ${escapeHTML(post.chapter_reference || 'Bible reflection')}
        </span>

        <div class="community-actions">

          <button
            class="community-action ${liked ? 'active' : ''}"
            data-community-action="like"
            type="button"
            aria-label="Like reflection"
            aria-pressed="${liked ? 'true' : 'false'}"
          >
            ${COMMUNITY_HEART_ICON}<span class="community-action-count">${postLikes.length}</span>
          </button>

          <button
            class="community-action"
            data-community-action="copy"
            type="button"
          >
            ${COMMUNITY_COPY_ICON}<span>Copy</span>
          </button>

          <button
            class="community-action"
            data-community-action="share"
            type="button"
          >
            ${COMMUNITY_SHARE_ICON}<span>Share</span>
          </button>

        </div>

        <button
          class="community-open"
          data-community-open
          type="button"
        >
          Read full reflection
        </button>

      </article>
    `;
  }).join('');
}


/* =========================================================
   DAILY HEADER & ARCHIVE HELPERS
   ========================================================= */

function formatShortDate(monthIndex, day) {
  const shortMonth = (MONTHS[monthIndex] || '').slice(0, 3);
  return `${shortMonth} ${day}`;
}

function formatArchiveLabel(filter) {
  if (!filter) return '';
  const monthName = MONTHS[filter.monthIndex] || 'January';
  return `${monthName} ${filter.day}, ${PLAN_YEAR} · ${filter.chapter}`;
}

function syncCommunityHeader() {
  const titleEl = getElement('communityListTitle');
  const badgeEl = getElement('communityDayBadge');
  const archiveBar = getElement('communityArchiveBar');
  const activeBar = getElement('communityArchiveActive');
  const summaryEl = getElement('communityArchiveSummary');

  const lagosToday = getLagosDate();
  const todayChapter = todayPlanReference();

  if (activeArchiveFilter) {
    if (titleEl) titleEl.textContent = 'Previous reflections';
    if (badgeEl) {
      badgeEl.textContent = `${formatShortDate(activeArchiveFilter.monthIndex, activeArchiveFilter.day)} · ${activeArchiveFilter.chapter}`;
    }
    if (archiveBar) archiveBar.hidden = true;
    if (activeBar) activeBar.hidden = false;
    if (summaryEl) {
      summaryEl.textContent = `Showing: ${formatArchiveLabel(activeArchiveFilter)}`;
    }
    return;
  }

  if (titleEl) titleEl.textContent = 'Today\'s reflections';
  if (badgeEl) {
    badgeEl.textContent = `${formatShortDate(lagosToday.month - 1, lagosToday.day)} · ${todayChapter}`;
  }
  if (archiveBar) archiveBar.hidden = false;
  if (activeBar) activeBar.hidden = true;
}

function prefillTodayReference() {
  const refInput = getElement('communityReference');
  if (!refInput) return;
  if (!refInput.value.trim()) {
    refInput.value = todayPlanReference();
  }
}

function getDefaultArchiveSelection() {
  if (activeArchiveFilter) {
    return {
      monthIndex: activeArchiveFilter.monthIndex,
      day: activeArchiveFilter.day
    };
  }

  const lagosToday = getLagosDate();
  if (lagosToday.year === PLAN_YEAR) {
    const todayDayNum = getPlanDayNumber(lagosToday.year, lagosToday.month, lagosToday.day);
    const targetDayNum = todayDayNum > 1 ? todayDayNum - 1 : 1;
    const planDate = getPlanDateFromDayNumber(targetDayNum);
    return {
      monthIndex: planDate.monthIndex,
      day: planDate.day
    };
  }

  return { monthIndex: 0, day: 1 };
}

function getMaxAllowedArchiveDayNumber() {
  if (isTestAccess(currentUser?.email)) return 365;
  const lagosToday = getLagosDate();
  if (lagosToday.year > PLAN_YEAR) return 365;
  if (lagosToday.year < PLAN_YEAR) return 1;
  return Math.max(1, Math.min(365, getPlanDayNumber(lagosToday.year, lagosToday.month, lagosToday.day)));
}

function openPreviousReflectionsPopup() {
  ensureCommunityStyles();
  let dialog = getElement('communityArchiveDialog');
  if (dialog) dialog.remove();

  const maxDayNumber = getMaxAllowedArchiveDayNumber();
  const isTester = isTestAccess(currentUser?.email);
  const initial = getDefaultArchiveSelection();

  dialog = document.createElement('div');
  dialog.id = 'communityArchiveDialog';
  dialog.className = 'community-dialog show';
  dialog.innerHTML = `
    <section class="community-dialog-card" role="dialog" aria-modal="true" aria-labelledby="communityArchiveTitle">
      <button class="community-modal-close" type="button" data-dialog-close aria-label="Close">×</button>
      <h3 id="communityArchiveTitle">Previous reflections</h3>
      <p class="community-dialog-copy">Select a month and day. The Bible chapter for that day is chosen automatically.</p>
      <form class="community-dialog-form" id="communityArchiveForm">
        <label class="community-dialog-label">
          <span>Month</span>
          <select id="archiveMonthSelect" aria-label="Select month"></select>
        </label>
        <label class="community-dialog-label">
          <span>Day</span>
          <select id="archiveDaySelect" aria-label="Select day"></select>
        </label>
        <p class="community-archive-hint" id="archiveSelectionHint"></p>
        <div class="community-dialog-actions">
          <button class="secondary-btn" type="button" data-dialog-close>Cancel</button>
          <button class="primary-btn" type="submit" id="archiveApplyBtn">View reflections</button>
        </div>
      </form>
    </section>
  `;
  document.body.appendChild(dialog);

  const monthSelect = dialog.querySelector('#archiveMonthSelect');
  const daySelect = dialog.querySelector('#archiveDaySelect');
  const hintEl = dialog.querySelector('#archiveSelectionHint');
  const form = dialog.querySelector('#communityArchiveForm');

  const closeDialog = () => {
    dialog.classList.remove('show');
    dialog.remove();
  };

  dialog.addEventListener('community-dialog-cancel', closeDialog);
  dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target.closest('[data-dialog-close]')) {
      closeDialog();
    }
  });

  // Populate months
  monthSelect.innerHTML = MONTHS.map((name, index) => {
    const firstDayNum = getPlanDayNumber(PLAN_YEAR, index + 1, 1);
    const disabled = firstDayNum > maxDayNumber;
    return `<option value="${index}" ${disabled ? 'disabled' : ''}>${escapeHTML(name)} ${PLAN_YEAR}</option>`;
  }).join('');

  function populateDays(monthIndex, desiredDay = 1) {
    const daysInMonth = new Date(PLAN_YEAR, monthIndex + 1, 0).getDate();
    let firstValidDay = 1;
    let clampedDay = desiredDay;
    const rows = [];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dayNum = getPlanDayNumber(PLAN_YEAR, monthIndex + 1, d);
      const disabled = dayNum > maxDayNumber;
      if (!disabled && d < firstValidDay) firstValidDay = d;
      rows.push(`<option value="${d}" ${disabled ? 'disabled' : ''}>Day ${d}</option>`);
    }
    daySelect.innerHTML = rows.join('');

    const desiredDayNum = getPlanDayNumber(PLAN_YEAR, monthIndex + 1, Math.min(daysInMonth, Math.max(1, desiredDay)));
    if (desiredDayNum > maxDayNumber) {
      const maxDate = getPlanDateFromDayNumber(maxDayNumber);
      clampedDay = maxDate.monthIndex === monthIndex ? maxDate.day : firstValidDay;
    } else {
      clampedDay = Math.min(daysInMonth, Math.max(1, desiredDay));
    }
    daySelect.value = String(clampedDay);
  }

  function syncFromMonthDay(monthIndex, day) {
    const clampedMonth = Math.max(0, Math.min(11, Number(monthIndex) || 0));
    monthSelect.value = String(clampedMonth);
    populateDays(clampedMonth, Number(day) || 1);
    const chosenDay = Number(daySelect.value) || 1;
    const dayNum = getPlanDayNumber(PLAN_YEAR, clampedMonth + 1, chosenDay);
    const planDate = getPlanDateFromDayNumber(dayNum);
    if (hintEl) {
      hintEl.innerHTML = isTester && getLagosDate().year < PLAN_YEAR
        ? `Bible chapter: <b>${escapeHTML(planDate.chapter)}</b> (${escapeHTML(MONTHS[planDate.monthIndex])} ${planDate.day}, ${PLAN_YEAR} · test access enabled)`
        : `Bible chapter: <b>${escapeHTML(planDate.chapter)}</b> (${escapeHTML(MONTHS[planDate.monthIndex])} ${planDate.day}, ${PLAN_YEAR})`;
    }
  }

  syncFromMonthDay(initial.monthIndex, initial.day);

  monthSelect.addEventListener('change', () => {
    syncFromMonthDay(Number(monthSelect.value), Number(daySelect.value) || 1);
  });

  daySelect.addEventListener('change', () => {
    syncFromMonthDay(Number(monthSelect.value), Number(daySelect.value) || 1);
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const chosenMonth = Math.max(0, Math.min(11, Number(monthSelect.value) || 0));
    const chosenDay = Number(daySelect.value) || 1;
    const dayNum = getPlanDayNumber(PLAN_YEAR, chosenMonth + 1, chosenDay);
    const planDate = getPlanDateFromDayNumber(dayNum);
    activeArchiveFilter = {
      monthIndex: planDate.monthIndex,
      day: planDate.day,
      dateISO: planDate.dateISO,
      chapter: planDate.chapter
    };
    closeDialog();
    await loadCommunity({ showCached: false });
  });
}


/* =========================================================
   LOAD PUBLIC REFLECTIONS (TODAY OR SELECTED ARCHIVE DAY)
   ========================================================= */

export async function loadCommunity({ showCached = false } = {}) {
  const list = getElement('communityList');

  if (!list) return;

  ensureCommunityStyles();
  syncCommunityHeader();

  const lagosToday = getLagosDate();
  const todayBounds = getLagosDayBounds(lagosToday);
  const cacheKey = activeArchiveFilter ? `archive-${activeArchiveFilter.dateISO}` : `day-${todayBounds.dateISO}`;

  const cached = !activeArchiveFilter && showCached
    ? readPageCache('community', cacheKey)?.data
    : null;
  if (cached?.posts) {
    renderCommunityPosts(
      list,
      cached.posts,
      cached.authors,
      cached.likes,
      currentUser?.id || null
    );
  } else {
    list.textContent = activeArchiveFilter
      ? 'Loading previous reflections...'
      : 'Loading today\'s reflections...';
  }

  try {
    const sb = await getSupabase();
    let posts = [];

    if (activeArchiveFilter) {
      const archiveBounds = getLagosDayBounds(activeArchiveFilter.dateISO);
      const [dateResult, chapterCandidatesResult] = await Promise.all([
        sb
          .from('reflections')
          .select('id,user_id,content,chapter_reference,created_at')
          .eq('is_public', true)
          .gte('created_at', archiveBounds.startISO)
          .lt('created_at', archiveBounds.endISO)
          .order('created_at', { ascending: false })
          .limit(100),
        sb
          .from('reflections')
          .select('id,user_id,content,chapter_reference,created_at')
          .eq('is_public', true)
          .order('created_at', { ascending: false })
          .limit(400)
      ]);

      if (dateResult.error) throw dateResult.error;
      if (chapterCandidatesResult.error) throw chapterCandidatesResult.error;

      const merged = new Map();
      (dateResult.data || []).forEach(post => merged.set(post.id, post));
      (chapterCandidatesResult.data || []).forEach(post => {
        if (matchesChapterReference(post.chapter_reference, activeArchiveFilter.chapter)) {
          merged.set(post.id, post);
        }
      });

      posts = [...merged.values()].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    } else {
      const {
        data: todayPosts,
        error
      } = await sb
        .from('reflections')
        .select('id,user_id,content,chapter_reference,created_at')
        .eq('is_public', true)
        .gte('created_at', todayBounds.startISO)
        .lt('created_at', todayBounds.endISO)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      posts = todayPosts || [];
    }

    if (!posts.length) {
      if (!activeArchiveFilter) {
        writePageCache('community', cacheKey, { posts: [], authors: [], likes: [] });
      }
      renderCommunityPosts(list, [], [], [], currentUser?.id || null);
      return;
    }

    const ids = posts.map(post => post.id);

    const userIds = [
      ...new Set(posts.map(post => post.user_id))
    ];

    const [
      authorsResult,
      likesResult,
      sessionResult
    ] = await Promise.all([

      sb.from('profiles')
        .select('id,username,avatar_url')
        .in('id', userIds),

      sb.from('reflection_likes')
        .select('id,reflection_id,user_id,visitor_id')
        .in('reflection_id', ids),

      sb.auth.getSession()

    ]);

    if (authorsResult.error) throw authorsResult.error;
    if (likesResult.error) throw likesResult.error;

    currentUser = sessionResult.data?.session?.user || currentUser || null;

    if (!activeArchiveFilter) {
      writePageCache('community', cacheKey, {
        posts,
        authors: authorsResult.data || [],
        likes: likesResult.data || []
      });
    }

    renderCommunityPosts(
      list,
      posts,
      authorsResult.data || [],
      likesResult.data || [],
      currentUser?.id || null
    );

  } catch (error) {
    console.error('Community loading:', error);
    list.textContent = friendlyAuthError(error);
  }
}


/* =========================================================
   PUBLISH A REFLECTION
   ========================================================= */

export async function publishReflection() {
  const button = getElement('publishReflection');

  const content =
    getElement('communityContent')?.value.trim() || '';

  const reference =
    getElement('communityReference')?.value.trim() || '';

  if (!content || !reference) {
    toast('Enter your reflection and its Bible reference.');
    return;
  }

  if (button) {
    button.disabled = true;
    button.textContent = 'Publishing...';
  }

  try {
    const { sb, user } = await getCommunityUser();

    const { error } = await sb
      .from('reflections')
      .insert({
        user_id: user.id,
        content,
        chapter_reference: reference,
        is_public: true
      });

    if (error) throw error;

    getElement('communityContent').value = '';
    const refInput = getElement('communityReference');
    if (refInput) refInput.value = todayPlanReference();

    activeArchiveFilter = null;
    toast('Your reflection has been shared.');

    await loadCommunity({ showCached: false });

  } catch (error) {
    toast(friendlyAuthError(error));

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = 'Share reflection';
    }
  }
}


/* =========================================================
   COMMUNITY REFLECTION MODAL
   ========================================================= */

let isCommunityModalTransitioning = false;

function navigateCommunityReflection(targetIndex, direction = 0) {
  if (
    targetIndex < 0 ||
    targetIndex >= communityModalItems.length ||
    targetIndex === communityModalIndex
  ) {
    return;
  }

  const modal = getElement('communityReflectionModal');
  const stage = modal?.querySelector('#communityModalStage');

  if (!stage || !direction) {
    showCommunityReflection(targetIndex);
    return;
  }

  if (isCommunityModalTransitioning) return;
  isCommunityModalTransitioning = true;

  const outOffset = direction > 0 ? '-38px' : '38px';
  const inOffset = direction > 0 ? '38px' : '-38px';

  stage.classList.remove('is-dragging');
  stage.style.transform = `translateX(${outOffset})`;
  stage.style.opacity = '0';

  window.setTimeout(() => {
    showCommunityReflection(targetIndex);
    const panel = modal.querySelector('.community-modal-panel');
    if (panel) panel.scrollTop = 0;

    stage.classList.add('is-dragging');
    stage.style.transform = `translateX(${inOffset})`;
    stage.style.opacity = '0';

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        stage.classList.remove('is-dragging');
        stage.style.transform = 'translateX(0)';
        stage.style.opacity = '1';
        window.setTimeout(() => {
          stage.style.transform = '';
          stage.style.opacity = '';
          isCommunityModalTransitioning = false;
        }, 230);
      });
    });
  }, 150);
}

function bindCommunityModalEvents(modal) {
  if (!modal || modal.dataset.communityModalEventsBound === 'true') return;
  modal.dataset.communityModalEventsBound = 'true';

  modal.querySelector('.community-modal-close')
    ?.addEventListener('click', closeCommunityReflection);

  modal.addEventListener('click', event => {
    if (event.target === modal) closeCommunityReflection();
  });

  modal.addEventListener('click', handleCommunityAction);

  modal.querySelector('#communityPrev')
    ?.addEventListener('click', () => {
      navigateCommunityReflection(Math.max(0, communityModalIndex - 1), -1);
    });

  modal.querySelector('#communityNext')
    ?.addEventListener('click', () => {
      navigateCommunityReflection(
        Math.min(communityModalItems.length - 1, communityModalIndex + 1),
        1
      );
    });

  const panel = modal.querySelector('.community-modal-panel');
  const stage = modal.querySelector('#communityModalStage');
  if (!panel) return;

  let dragStartX = 0;
  let dragStartY = 0;
  let dragDx = 0;
  let dragAxis = null;
  let isPointerDragging = false;

  const resetStage = () => {
    if (!stage) return;
    stage.classList.remove('is-dragging');
    stage.style.transform = '';
    stage.style.opacity = '';
  };

  const startDrag = (x, y) => {
    dragStartX = x;
    dragStartY = y;
    dragDx = 0;
    dragAxis = null;
  };

  const moveDrag = (x, y) => {
    const dx = x - dragStartX;
    const dy = y - dragStartY;

    if (!dragAxis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      dragAxis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
    }

    if (dragAxis !== 'x') return;

    const atStart = communityModalIndex === 0 && dx > 0;
    const atEnd = communityModalIndex >= communityModalItems.length - 1 && dx < 0;
    const damped = (atStart || atEnd) ? dx * 0.28 : Math.max(-140, Math.min(140, dx));
    dragDx = dx;

    if (stage) {
      stage.classList.add('is-dragging');
      stage.style.transform = `translateX(${damped}px)`;
      stage.style.opacity = String(Math.max(0.55, 1 - Math.abs(damped) / 360));
    }
  };

  const endDrag = () => {
    if (dragAxis === 'x' && Math.abs(dragDx) > 45) {
      const direction = dragDx < 0 ? 1 : -1;
      const targetIndex = communityModalIndex + direction;
      if (targetIndex >= 0 && targetIndex < communityModalItems.length) {
        dragAxis = null;
        dragDx = 0;
        navigateCommunityReflection(targetIndex, direction);
        return;
      }
    }
    dragAxis = null;
    dragDx = 0;
    resetStage();
  };

  panel.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) return;
    startDrag(event.touches[0].clientX, event.touches[0].clientY);
  }, { passive: true });

  panel.addEventListener('touchmove', event => {
    if (event.touches.length !== 1) return;
    moveDrag(event.touches[0].clientX, event.touches[0].clientY);
  }, { passive: true });

  panel.addEventListener('touchend', endDrag, { passive: true });
  panel.addEventListener('touchcancel', () => {
    dragAxis = null;
    dragDx = 0;
    resetStage();
  }, { passive: true });

  panel.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    if (event.target.closest('button, a, input, textarea, select')) return;
    isPointerDragging = true;
    startDrag(event.clientX, event.clientY);
  });

  panel.addEventListener('pointermove', event => {
    if (!isPointerDragging || event.pointerType === 'touch') return;
    moveDrag(event.clientX, event.clientY);
  });

  const stopPointerDrag = event => {
    if (!isPointerDragging || event.pointerType === 'touch') return;
    isPointerDragging = false;
    endDrag();
  };

  panel.addEventListener('pointerup', stopPointerDrag);
  panel.addEventListener('pointercancel', () => {
    isPointerDragging = false;
    dragAxis = null;
    dragDx = 0;
    resetStage();
  });

  if (!document.body.dataset.communityKeyNavBound) {
    document.body.dataset.communityKeyNavBound = 'true';
    document.addEventListener('keydown', event => {
      const activeDialog = document.querySelector('.community-dialog.show');
      if (activeDialog) {
        if (event.key === 'Escape') {
          activeDialog.dispatchEvent(new CustomEvent('community-dialog-cancel'));
        }
        return;
      }
      const activeModal = getElement('communityReflectionModal');
      if (!activeModal?.classList.contains('show')) return;
      if (event.key === 'ArrowLeft') {
        navigateCommunityReflection(Math.max(0, communityModalIndex - 1), -1);
      } else if (event.key === 'ArrowRight') {
        navigateCommunityReflection(
          Math.min(communityModalItems.length - 1, communityModalIndex + 1),
          1
        );
      } else if (event.key === 'Escape') {
        closeCommunityReflection();
      }
    });
  }
}

function createCommunityModal() {
  let modal = getElement('communityReflectionModal');

  if (modal) {
    bindCommunityModalEvents(modal);
    return modal;
  }

  modal = document.createElement('div');

  modal.id = 'communityReflectionModal';
  modal.className = 'community-modal';

  modal.innerHTML = `
    <section
      class="community-modal-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Community reflection"
    >

      <button
        class="community-modal-close"
        type="button"
        aria-label="Close"
      >
        ×
      </button>

      <div class="community-modal-stage" id="communityModalStage">
        <div
          class="community-modal-meta"
          id="communityModalCounter"
        ></div>

        <div class="community-modal-author-row">
          <h2 id="communityModalAuthor" class="community-author"></h2>
        </div>

        <div
          class="community-modal-content"
          id="communityModalText"
        ></div>

        <span
          class="community-reference"
          id="communityModalReference"
        ></span>

        <div
          class="community-actions"
          id="communityModalActions"
        ></div>

        <div
          class="community-modal-owner-actions"
          id="communityModalOwnerActions"
        ></div>
      </div>

      <div class="community-modal-nav">

        <button
          class="secondary-btn"
          id="communityPrev"
          type="button"
        >
          ${COMMUNITY_PREV_ICON}<span>Previous</span>
        </button>

        <button
          class="secondary-btn"
          id="communityNext"
          type="button"
        >
          <span>Next</span>${COMMUNITY_NEXT_ICON}
        </button>

      </div>

    </section>
  `;

  document.body.appendChild(modal);
  bindCommunityModalEvents(modal);

  return modal;
}


function openCommunityReflection(entry) {
  const all = [
    ...document.querySelectorAll(
      '.community-entry[data-reflection-id]'
    )
  ];

  const index = all.indexOf(entry);

  if (index < 0) return;

  communityModalItems = all;

  const modal = createCommunityModal();
  const stage = modal.querySelector('#communityModalStage');
  const panel = modal.querySelector('.community-modal-panel');
  if (stage) {
    stage.classList.remove('is-dragging');
    stage.style.transform = '';
    stage.style.opacity = '';
  }
  if (panel) panel.scrollTop = 0;
  isCommunityModalTransitioning = false;

  showCommunityReflection(index);

  modal.classList.add('show');

  document.documentElement.classList.add('modal-open');
  document.body.classList.add('modal-open');
}


function closeCommunityReflection() {
  isCommunityModalTransitioning = false;
  const modal = getElement('communityReflectionModal');

  if (modal) {
    modal.classList.remove('show');
    const stage = modal.querySelector('#communityModalStage');
    if (stage) {
      stage.classList.remove('is-dragging');
      stage.style.transform = '';
      stage.style.opacity = '';
    }
  }

  document.documentElement.classList.remove('modal-open');
  document.body.classList.remove('modal-open');
}


function showCommunityReflection(index) {
  communityModalIndex = index;

  const entry = communityModalItems[index];

  const modal = getElement('communityReflectionModal');

  if (!entry || !modal) return;

  modal.querySelector('#communityModalCounter').textContent =
    `Reflection ${index + 1} of ${communityModalItems.length}`;

  const modalAuthor = modal.querySelector('#communityModalAuthor');
  modalAuthor.textContent = entry.dataset.username || 'Reader';
  modalAuthor.classList.add('community-author');

  const modalRef = modal.querySelector('#communityModalReference');
  modalRef.textContent = entry.dataset.reference;
  modalRef.classList.add('community-reference');

  modal.querySelector('#communityModalText').textContent =
    entry.dataset.content;

  modal.querySelector('#communityPrev').disabled = index === 0;

  modal.querySelector('#communityNext').disabled =
    index === communityModalItems.length - 1;

  const actions = modal.querySelector('#communityModalActions');

  actions.dataset.reflectionId = entry.dataset.reflectionId;
  actions.classList.add('community-actions');

  const likeCount = Number(entry.dataset.likeCount || 0);
  const liked = entry.dataset.liked === 'true';

  actions.innerHTML = `
    <button
      class="community-action ${liked ? 'active' : ''}"
      data-community-action="like"
      type="button"
      aria-label="Like reflection"
      aria-pressed="${liked ? 'true' : 'false'}"
    >
      ${COMMUNITY_HEART_ICON}<span class="community-action-count">${likeCount}</span>
    </button>

    <button class="community-action" data-community-action="copy" type="button">
      ${COMMUNITY_COPY_ICON}<span>Copy</span>
    </button>

    <button class="community-action" data-community-action="share" type="button">
      ${COMMUNITY_SHARE_ICON}<span>Share</span>
    </button>
  `;

  const ownerActions = modal.querySelector('#communityModalOwnerActions');

  const isOwner =
    !!currentUser && entry.dataset.userId === currentUser.id;

  ownerActions.dataset.reflectionId = entry.dataset.reflectionId;

  ownerActions.innerHTML = isOwner
    ? `
      <button
        class="community-action community-edit"
        data-community-owner="edit"
        type="button"
      >
        Edit reflection
      </button>

      <button
        class="community-action community-delete"
        data-community-owner="delete"
        type="button"
      >
        Delete reflection
      </button>
    `
    : '';
}


/* =========================================================
   LIKE, COPY AND SHARE
   ========================================================= */

async function handleCommunityAction(event) {
  const ownerButton = event.target.closest('[data-community-owner]');

  if (ownerButton) {
    event.stopPropagation();
    await handleCommunityOwnerAction(ownerButton);
    return;
  }

  const openButton = event.target.closest('[data-community-open]');

  if (openButton) {
    const entry = openButton.closest('.community-entry');

    if (entry) openCommunityReflection(entry);

    return;
  }

  const button = event.target.closest('[data-community-action]');

  if (!button) return;

  const modalActions = button.closest('#communityModalActions');

  const entry = button.closest('.community-entry');

  const id =
    modalActions?.dataset.reflectionId ||
    entry?.dataset.reflectionId;

  if (!id) return;

  const source = entry || communityModalItems.find(
    item => item.dataset.reflectionId === id
  );

  if (!source) return;

  event.stopPropagation();

  const action = button.dataset.communityAction;

  const shareText = getShareText({
    username: source.dataset.username,
    content: source.dataset.content,
    chapter_reference: source.dataset.reference
  });


  if (action === 'copy') {
    try {
      await navigator.clipboard.writeText(shareText);
      toast('Reflection copied.');
    } catch {
      toast('Copy is unavailable in this browser.');
    }

    return;
  }


  if (action === 'share') {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Bible reflection',
          text: shareText
        });
      } catch (error) {
        if (error.name !== 'AbortError') {
          window.open(
            `https://wa.me/?text=${encodeURIComponent(shareText)}`,
            '_blank',
            'noopener'
          );
        }
      }
    } else {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(shareText)}`,
        '_blank',
        'noopener'
      );
    }

    return;
  }


  if (action === 'like') {
    await toggleReflectionLike(id);
  }
}


async function toggleReflectionLike(reflectionId) {
  try {
    const sb = await getSupabase();

    const { data: sessionData, error: sessionError } =
      await sb.auth.getSession();

    if (sessionError) throw sessionError;

    const user = sessionData.session?.user || null;

    const visitorId = getVisitorLikeId();

    let query = sb
      .from('reflection_likes')
      .select('id')
      .eq('reflection_id', reflectionId);

    query = user
      ? query.eq('user_id', user.id)
      : query.eq('visitor_id', visitorId);

    const {
      data: existing,
      error: findError
    } = await query.maybeSingle();

    if (findError) throw findError;

    if (existing) {
      const { error } = await sb
        .from('reflection_likes')
        .delete()
        .eq('id', existing.id);

      if (error) throw error;

    } else {
      const { error } = await sb
        .from('reflection_likes')
        .insert(
          user
            ? {
                reflection_id: reflectionId,
                user_id: user.id,
                visitor_id: null
              }
            : {
                reflection_id: reflectionId,
                user_id: null,
                visitor_id: visitorId
              }
        );

      if (error) throw error;
    }

    await loadCommunity({ showCached: false });

    if (
      getElement('communityReflectionModal')
        ?.classList.contains('show')
    ) {
      communityModalItems = [
        ...document.querySelectorAll(
          '.community-entry[data-reflection-id]'
        )
      ];

      const index = communityModalItems.findIndex(
        item => item.dataset.reflectionId === reflectionId
      );

      if (index >= 0) showCommunityReflection(index);
      else closeCommunityReflection();
    }

  } catch (error) {
    toast(friendlyAuthError(error));
  }
}


/* =========================================================
   EDIT AND DELETE OWN REFLECTIONS
   ========================================================= */

function openDeleteReflectionPopup({ onConfirm }) {
  ensureCommunityStyles();
  let dialog = getElement('communityDeleteDialog');
  if (dialog) dialog.remove();

  dialog = document.createElement('div');
  dialog.id = 'communityDeleteDialog';
  dialog.className = 'community-dialog show';
  dialog.innerHTML = `
    <section class="community-dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="communityDeleteTitle">
      <button class="community-modal-close" type="button" data-dialog-close aria-label="Close">×</button>
      <div class="community-dialog-icon" aria-hidden="true">!</div>
      <h3 id="communityDeleteTitle">Delete reflection?</h3>
      <p class="community-dialog-copy">Are you sure you want to delete this reflection? This action cannot be undone.</p>
      <p class="community-dialog-error" id="communityDeleteError" hidden></p>
      <div class="community-dialog-actions">
        <button class="secondary-btn" type="button" data-dialog-close>Cancel</button>
        <button class="primary-btn community-dialog-danger-btn" type="button" id="communityConfirmDeleteBtn">Delete reflection</button>
      </div>
    </section>
  `;
  document.body.appendChild(dialog);

  const closeDialog = () => {
    dialog.classList.remove('show');
    dialog.remove();
  };

  dialog.addEventListener('community-dialog-cancel', closeDialog);
  dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target.closest('[data-dialog-close]')) {
      closeDialog();
    }
  });

  const confirmBtn = dialog.querySelector('#communityConfirmDeleteBtn');
  const errorEl = dialog.querySelector('#communityDeleteError');

  confirmBtn?.addEventListener('click', async () => {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Deleting...';
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = '';
    }
    try {
      await onConfirm();
      closeDialog();
    } catch (error) {
      if (errorEl) {
        errorEl.textContent = friendlyAuthError(error);
        errorEl.hidden = false;
      } else {
        toast(friendlyAuthError(error));
      }
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Delete reflection';
    }
  });
}

function openEditReflectionPopup({ reference, content, onSave }) {
  ensureCommunityStyles();
  let dialog = getElement('communityEditDialog');
  if (dialog) dialog.remove();

  dialog = document.createElement('div');
  dialog.id = 'communityEditDialog';
  dialog.className = 'community-dialog show';
  dialog.innerHTML = `
    <section class="community-dialog-card" role="dialog" aria-modal="true" aria-labelledby="communityEditTitle">
      <button class="community-modal-close" type="button" data-dialog-close aria-label="Close">×</button>
      <h3 id="communityEditTitle">Edit reflection</h3>
      <p class="community-dialog-copy">Update your Bible reference or reflection message below.</p>
      <form class="community-dialog-form" id="communityEditForm">
        <label class="community-dialog-label">
          <span>Bible reference</span>
          <input id="communityEditReference" type="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" required placeholder="e.g. John 10:1–20" value="${escapeAttribute(reference || '')}">
        </label>
        <label class="community-dialog-label">
          <span>Reflection</span>
          <textarea id="communityEditContent" rows="5" autocapitalize="sentences" autocorrect="on" spellcheck="true" required placeholder="Write your reflection...">${escapeHTML(content || '')}</textarea>
        </label>
        <p class="community-dialog-error" id="communityEditError" hidden></p>
        <div class="community-dialog-actions">
          <button class="secondary-btn" type="button" data-dialog-close>Cancel</button>
          <button class="primary-btn" type="submit" id="communitySaveEditBtn">Save changes</button>
        </div>
      </form>
    </section>
  `;
  document.body.appendChild(dialog);

  const closeDialog = () => {
    dialog.classList.remove('show');
    dialog.remove();
  };

  dialog.addEventListener('community-dialog-cancel', closeDialog);
  dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target.closest('[data-dialog-close]')) {
      closeDialog();
    }
  });

  const form = dialog.querySelector('#communityEditForm');
  const refInput = dialog.querySelector('#communityEditReference');
  const contentInput = dialog.querySelector('#communityEditContent');
  const saveBtn = dialog.querySelector('#communitySaveEditBtn');
  const errorEl = dialog.querySelector('#communityEditError');

  refInput?.focus();

  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const nextReference = refInput?.value.trim() || '';
    const nextContent = contentInput?.value.trim() || '';

    if (!nextReference || !nextContent) {
      if (errorEl) {
        errorEl.textContent = 'Both the Bible reference and reflection are required.';
        errorEl.hidden = false;
      }
      return;
    }

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
    }
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = '';
    }

    try {
      await onSave({ reference: nextReference, content: nextContent });
      closeDialog();
    } catch (error) {
      if (errorEl) {
        errorEl.textContent = friendlyAuthError(error);
        errorEl.hidden = false;
      } else {
        toast(friendlyAuthError(error));
      }
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save changes';
      }
    }
  });
}

async function handleCommunityOwnerAction(button) {
  const action = button.dataset.communityOwner;

  const modal = getElement('communityReflectionModal');

  const id = modal
    ?.querySelector('#communityModalOwnerActions')
    ?.dataset.reflectionId;

  const entry =
    communityModalItems.find(item => item.dataset.reflectionId === id) ||
    [...document.querySelectorAll('.community-entry[data-reflection-id]')].find(
      item => item.dataset.reflectionId === id
    );

  const sb = await getSupabase();
  const { data: sessionData } = await sb.auth.getSession();
  const sessionUser = sessionData?.session?.user || currentUser;
  if (sessionUser) currentUser = sessionUser;

  if (
    !entry ||
    !currentUser ||
    entry.dataset.userId !== currentUser.id
  ) {
    toast('You can only manage your own reflections.');
    return;
  }

  if (action === 'delete') {
    openDeleteReflectionPopup({
      onConfirm: async () => {
        const { data, error } = await sb
          .from('reflections')
          .delete()
          .eq('id', id)
          .eq('user_id', currentUser.id)
          .select('id');

        if (error) throw error;
        if (!data?.length) {
          throw new Error('Could not delete this reflection. Please refresh and try again.');
        }

        closeCommunityReflection();
        toast('Your reflection has been deleted.');
        await loadCommunity({ showCached: false });
      }
    });
    return;
  }

  if (action === 'edit') {
    openEditReflectionPopup({
      reference: entry.dataset.reference,
      content: entry.dataset.content,
      onSave: async ({ reference, content }) => {
        const { data, error } = await sb
          .from('reflections')
          .update({
            chapter_reference: reference,
            content
          })
          .eq('id', id)
          .eq('user_id', currentUser.id)
          .select('id');

        if (error) throw error;
        if (!data?.length) {
          throw new Error('Could not update this reflection. Please refresh and try again.');
        }

        toast('Your reflection has been updated.');
        await loadCommunity({ showCached: false });

        communityModalItems = [
          ...document.querySelectorAll(
            '.community-entry[data-reflection-id]'
          )
        ];

        const index = communityModalItems.findIndex(
          item => item.dataset.reflectionId === id
        );

        if (index >= 0) {
          showCommunityReflection(index);
        } else {
          closeCommunityReflection();
        }
      }
    });
  }
}


/* =========================================================
   INITIALISE COMMUNITY
   ========================================================= */

export function initCommunity({ load = true } = {}) {
  ensureCommunityStyles();

  const list = getElement('communityList');

  if (list && !list.dataset.communityBound) {
    list.dataset.communityBound = 'true';

    list.addEventListener('click', handleCommunityAction);
  }

  const publishButton = getElement('publishReflection');

  if (publishButton && !publishButton.dataset.communityBound) {
    publishButton.dataset.communityBound = 'true';

    publishButton.addEventListener('click', publishReflection);
  }

  const openArchiveBtn = getElement('openPreviousReflectionsBtn');
  if (openArchiveBtn && !openArchiveBtn.dataset.communityBound) {
    openArchiveBtn.dataset.communityBound = 'true';
    openArchiveBtn.addEventListener('click', openPreviousReflectionsPopup);
  }

  const changeArchiveBtn = getElement('changePreviousReflectionsBtn');
  if (changeArchiveBtn && !changeArchiveBtn.dataset.communityBound) {
    changeArchiveBtn.dataset.communityBound = 'true';
    changeArchiveBtn.addEventListener('click', openPreviousReflectionsPopup);
  }

  const backToTodayBtn = getElement('backToTodayReflectionsBtn');
  if (backToTodayBtn && !backToTodayBtn.dataset.communityBound) {
    backToTodayBtn.dataset.communityBound = 'true';
    backToTodayBtn.addEventListener('click', async () => {
      activeArchiveFilter = null;
      await loadCommunity({ showCached: false });
    });
  }

  const modal = getElement('communityReflectionModal');

  if (modal) {
    bindCommunityModalEvents(modal);
  }

  prefillTodayReference();
  syncCommunityHeader();

  if (list && load) loadCommunity();
}


function showCommunityAuthGate() {
  const gate = getElement('communityAuthGate');
  if (!gate) return;
  gate.hidden = false;
  gate.setAttribute('aria-hidden', 'false');
  document.body.classList.add('community-auth-required');
}

function hideCommunityAuthGate() {
  const gate = getElement('communityAuthGate');
  if (!gate) return;
  gate.hidden = true;
  gate.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('community-auth-required');
}

function applyCommunityAccessState(authenticated) {
  document.body.classList.toggle('community-visitor', !authenticated);
  const compose = document.querySelector('.community-compose');
  if (compose) {
    compose.classList.toggle('community-compose-locked', !authenticated);
    compose.querySelectorAll('input, textarea').forEach(field => {
      if (!authenticated) {
        field.readOnly = true;
        field.setAttribute('aria-label', 'Log in to write a reflection');
      } else {
        field.readOnly = false;
        field.removeAttribute('aria-label');
      }
      if (!field.dataset.gateBound) {
        field.dataset.gateBound = 'true';
        field.addEventListener('focus', () => {
          if (!currentUser) showCommunityAuthGate();
        });
        field.addEventListener('click', () => {
          if (!currentUser) showCommunityAuthGate();
        });
      }
    });
  }

  const bottomNav = document.querySelector('.bottom-nav');
  const main = document.querySelector('.main');

  if (authenticated) {
    bottomNav?.removeAttribute('hidden');
    hideCommunityAuthGate();
    main?.removeAttribute('aria-hidden');
    if (main) main.inert = false;
    return;
  }

  bottomNav?.setAttribute('hidden', '');
  main?.setAttribute('aria-hidden', 'true');
  if (main) main.inert = true;
  showCommunityAuthGate();
}

async function setupPageShell() {
  let theme = localStorage.getItem('dw-theme') || 'light';
  const toggle = document.getElementById('themeToggle');
  const applyTheme = value => {
    theme = value;
    document.documentElement.dataset.theme = value;
    localStorage.setItem('dw-theme', value);
    syncThemeLogos(value);
    toggle?.setAttribute('aria-label', value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    toggle?.setAttribute('aria-pressed', String(value === 'dark'));
  };
  applyTheme(theme);
  toggle?.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));

  const menu = document.getElementById('quickActionsMenu');
  const backdrop = document.getElementById('quickActionsBackdrop');
  const button = document.getElementById('quickActionsToggle');
  const close = document.getElementById('quickActionsClose');
  const shut = () => {
    menu?.classList.remove('is-open');
    button?.classList.remove('is-open');
    if (backdrop) backdrop.hidden = true;
    button?.setAttribute('aria-expanded', 'false');
    menu?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('quick-actions-open');
  };
  const open = () => {
    menu?.classList.add('is-open');
    button?.classList.add('is-open');
    if (backdrop) backdrop.hidden = false;
    button?.setAttribute('aria-expanded', 'true');
    menu?.setAttribute('aria-hidden', 'false');
    document.body.classList.add('quick-actions-open');
  };
  button?.addEventListener('click', () => menu?.classList.contains('is-open') ? shut() : open());
  close?.addEventListener('click', shut);
  backdrop?.addEventListener('click', shut);
  menu?.querySelectorAll('a').forEach(link => link.addEventListener('click', shut));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (currentUser) hideCommunityAuthGate();
      shut();
    }
  });

  const logout = document.getElementById('topLogoutButton');
  logout?.addEventListener('click', async () => {
    logout.disabled = true;
    logout.textContent = 'Logging out...';
    try {
      const sb = await getSupabase();
      const { error } = await signOutMember(sb);
      if (error) throw error;
      window.location.replace('../index.html');
    } catch (error) {
      toast(friendlyAuthError(error));
      logout.disabled = false;
      logout.textContent = 'Log out';
    }
  });

function isCommunityUnlockedForUser(user) {
  const today = getLagosDate();
  if (today.year >= 2027) return true;
  return isTestAccess(user?.email);
}

function showCommunityPrelaunchState() {
  const compose = document.querySelector('.community-compose');
  if (compose) compose.hidden = true;
  const archiveBar = getElement('communityArchiveBar');
  if (archiveBar) archiveBar.hidden = true;
  const activeBar = getElement('communityArchiveActive');
  if (activeBar) activeBar.hidden = true;
  const list = getElement('communityList');
  if (list) {
    list.innerHTML = `
      <div class="empty-inline">
        Community reflections open on <strong>January 1, 2027</strong> alongside Genesis 1.
        Come back on Day 1 to read reflections and share yours with fellow readers.
      </div>
    `;
  }
}

  const cachedSession = readCachedAuthSession();
  let authenticated = false;
  try {
    const sb = await getSupabase();
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    currentUser = data?.session?.user || null;
    authenticated = Boolean(currentUser);
  } catch (error) {
    console.warn('Community session check:', error);
    currentUser = cachedSession?.user || null;
    authenticated = Boolean(currentUser);
  }

  applyCommunityAccessState(authenticated);
  if (authenticated) {
    if (!isCommunityUnlockedForUser(currentUser)) {
      showCommunityPrelaunchState();
    } else {
      const compose = document.querySelector('.community-compose');
      if (compose) compose.hidden = false;
      initCommunity({ load: false });
      await loadCommunity({ showCached: false });
    }
  }
  markPageHydrated(currentUser?.email || '');
  return authenticated;
}

setupPageShell();
