/* =========================================================
   DAILY WORD — READING FELLOWSHIP (COMMUNITY PROGRESS)
   Shows members' usernames, streaks, days completed,
   consistency badges, and daily encouragement cheers.
   ========================================================= */

const TOTAL_PLAN_DAYS = 365;
const PREVIEW_LIMIT = 5;

function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function getMilestoneLabel(row) {
  const days = Number(row.days_completed || 0);
  const streak = Number(row.current_streak || 0);
  if (streak >= 30) return '30-Day Steady';
  if (streak >= 14) return '2-Week Faithful';
  if (streak >= 7) return '7-Day Faithful';
  if (days >= 100) return '100+ Days';
  if (streak >= 3) return 'Consistent';
  if (row.completed_today) return 'Read today';
  if (days > 0) return 'In progress';
  return 'Starting out';
}

function buildAvatar(row) {
  const dot = row.completed_today
    ? '<span class="fellowship-today-dot" title="Completed today" aria-label="Completed today"></span>'
    : '';
  if (row.avatar_url) {
    return `<span class="fellowship-avatar"><img src="${escapeHTML(row.avatar_url)}" alt="" loading="lazy">${dot}</span>`;
  }
  return `<span class="fellowship-avatar"><span class="fellowship-avatar-fallback" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span>${dot}</span>`;
}

function buildRankBadge(row) {
  const rank = Number(row.rank_position || 0);
  if (!row.is_visible || rank <= 0) {
    return '<span class="fellowship-rank" title="Hidden from public board">—</span>';
  }
  const topClass = rank === 1 ? ' is-top-1' : rank === 2 ? ' is-top-2' : rank === 3 ? ' is-top-3' : '';
  return `<span class="fellowship-rank${topClass}" aria-label="Rank ${rank}">${rank}</span>`;
}

function buildCheerControl(row) {
  const cheers = Number(row.cheers_count || 0);
  if (row.is_self || !row.is_visible) {
    return `
      <span class="fellowship-cheer-static" title="${cheers} encouragement${cheers === 1 ? '' : 's'} received" aria-label="${cheers} encouragements received">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg>
        <span>${cheers}</span>
      </span>
    `;
  }
  const cheered = Boolean(row.cheered_by_me_today);
  const label = cheered
    ? `Already encouraged ${row.username} today`
    : `Encourage ${row.username}`;
  return `
    <button
      type="button"
      class="fellowship-cheer-btn${cheered ? ' is-cheered' : ''}"
      data-fellowship-cheer="${escapeHTML(row.user_id)}"
      aria-label="${escapeHTML(label)}"
      aria-pressed="${cheered ? 'true' : 'false'}"
      title="${escapeHTML(cheered ? 'Encouraged today' : 'Send encouragement')}"
      ${cheered ? 'disabled' : ''}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg>
      <span>${cheers}</span>
    </button>
  `;
}

function buildMemberRow(row) {
  const days = Math.max(0, Number(row.days_completed || 0));
  const streak = Math.max(0, Number(row.current_streak || 0));
  const percent = Math.min(100, Math.round((days / TOTAL_PLAN_DAYS) * 100));
  const username = String(row.username || 'Reader').trim() || 'Reader';
  const milestone = getMilestoneLabel(row);

  return `
    <div class="fellowship-row${row.is_self ? ' is-self' : ''}" data-fellowship-user="${escapeHTML(row.user_id)}">
      ${buildRankBadge(row)}
      ${buildAvatar(row)}
      <div class="fellowship-info">
        <div class="fellowship-name-row">
          <span class="fellowship-username">${escapeHTML(username)}</span>
          ${row.is_self ? '<span class="fellowship-you-tag">You</span>' : ''}
        </div>
        <div class="fellowship-meta-row">
          <span>${days}/${TOTAL_PLAN_DAYS} days</span>
          <span class="fellowship-streak" title="Current streak">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.4 2.5c.8 2.7-.5 4.6-2.1 6.2-1.4 1.4-2.8 2.9-2.8 5.4a5.5 5.5 0 0 0 11 0c0-2.4-1.2-4.5-2.7-6.3.1 2-.9 3.1-2.1 3.7.3-3.5-.2-6.4-1.3-9Z"/></svg>
            ${streak}d
          </span>
          <span class="fellowship-milestone">${escapeHTML(milestone)}</span>
        </div>
        <div class="fellowship-mini-bar" aria-label="${percent}% complete">
          <i style="width:${percent}%"></i>
        </div>
      </div>
      ${buildCheerControl(row)}
    </div>
  `;
}

function isMissingRpcError(error) {
  const code = String(error?.code || '').toUpperCase();
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    msg.includes('could not find the function') ||
    msg.includes('get_reading_fellowship')
  );
}

function ensureModalElement() {
  let modal = document.getElementById('fellowshipModal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'fellowshipModal';
  modal.className = 'fellowship-modal';
  modal.hidden = true;
  modal.innerHTML = `
    <div class="fellowship-modal-backdrop" data-fellowship-close></div>
    <section class="fellowship-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="fellowshipModalTitle">
      <div class="fellowship-modal-head">
        <div>
          <h3 id="fellowshipModalTitle">Reading Fellowship</h3>
          <p id="fellowshipModalCount">Encourage fellow readers to stay steady in the Word.</p>
        </div>
        <button type="button" class="fellowship-modal-close" data-fellowship-close aria-label="Close Reading Fellowship">&times;</button>
      </div>
      <div class="fellowship-modal-controls">
        <input type="search" id="fellowshipSearchInput" class="fellowship-search" placeholder="Search by username..." autocomplete="off">
        <div class="fellowship-sort-tabs" role="tablist" aria-label="Sort readers">
          <button type="button" class="fellowship-sort-tab is-active" data-fellowship-sort="days" role="tab" aria-selected="true">Most days</button>
          <button type="button" class="fellowship-sort-tab" data-fellowship-sort="streak" role="tab" aria-selected="false">Longest streak</button>
          <button type="button" class="fellowship-sort-tab" data-fellowship-sort="cheers" role="tab" aria-selected="false">Most encouraged</button>
        </div>
      </div>
      <div class="fellowship-modal-list" id="fellowshipModalList"></div>
    </section>
  `;
  document.body.appendChild(modal);
  return modal;
}

export async function initReadingFellowship({
  sb,
  user,
  userAllowed = true,
  isTester = false,
  todayISO = '',
  toast = () => {}
} = {}) {
  const card = document.getElementById('dashboardFellowshipCard');
  const listEl = document.getElementById('dashboardFellowshipList');
  const cheerBanner = document.getElementById('dashboardFellowshipCheerBanner');
  const viewAllBtn = document.getElementById('dashboardFellowshipViewAll');
  const footerNote = document.getElementById('dashboardFellowshipFooter');

  if (!card || !listEl || !sb || !user) return;

  if (!userAllowed && !isTester) {
    if (viewAllBtn) viewAllBtn.hidden = true;
    if (cheerBanner) cheerBanner.hidden = true;
    listEl.innerHTML = `
      <div class="fellowship-empty">
        Reading Fellowship opens on January 1, 2027. You will be able to follow fellow readers' streaks and encourage one another daily.
      </div>
    `;
    return;
  }

  let members = [];
  let sortMode = 'days';
  let searchQuery = '';
  const modal = ensureModalElement();
  const modalList = modal.querySelector('#fellowshipModalList');
  const modalCount = modal.querySelector('#fellowshipModalCount');
  const searchInput = modal.querySelector('#fellowshipSearchInput');

  function getSortedVisibleMembers() {
    const visible = members.filter(m => m.is_visible);
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? visible.filter(m => String(m.username || '').toLowerCase().includes(q))
      : visible.slice();

    filtered.sort((a, b) => {
      if (sortMode === 'streak') {
        return (
          (b.current_streak - a.current_streak) ||
          (b.days_completed - a.days_completed) ||
          String(a.username).localeCompare(String(b.username))
        );
      }
      if (sortMode === 'cheers') {
        return (
          (b.cheers_count - a.cheers_count) ||
          (b.days_completed - a.days_completed) ||
          String(a.username).localeCompare(String(b.username))
        );
      }
      return (
        (a.rank_position || 999999) - (b.rank_position || 999999) ||
        String(a.username).localeCompare(String(b.username))
      );
    });
    return filtered;
  }

  function renderBanner(selfRow) {
    if (!cheerBanner) return;
    const todayCheers = Number(selfRow?.cheers_received_today || 0);
    if (todayCheers <= 0) {
      cheerBanner.hidden = true;
      return;
    }
    const textEl = cheerBanner.querySelector('span');
    if (textEl) {
      textEl.textContent = todayCheers === 1
        ? '1 fellow reader encouraged you today — keep going in the Word!'
        : `${todayCheers} fellow readers encouraged you today — keep going in the Word!`;
    }
    cheerBanner.hidden = false;
  }

  function renderPreview() {
    const visible = members.filter(m => m.is_visible);
    const selfRow = members.find(m => m.is_self) || null;
    renderBanner(selfRow);

    if (!visible.length && !selfRow) {
      if (viewAllBtn) viewAllBtn.hidden = true;
      listEl.innerHTML = `
        <div class="fellowship-empty">
          No readers are listed yet. Complete a study today to start the fellowship board!
        </div>
      `;
      return;
    }

    const topRows = visible.slice(0, PREVIEW_LIMIT);
    const selfInTop = selfRow && topRows.some(r => r.user_id === selfRow.user_id);

    let html = topRows.map(buildMemberRow).join('');
    if (selfRow && !selfInTop) {
      html += `<div class="fellowship-self-divider">${selfRow.is_visible ? 'Your standing' : 'Your progress (hidden)'}</div>`;
      html += buildMemberRow(selfRow);
    }

    listEl.innerHTML = html;

    if (viewAllBtn) {
      viewAllBtn.hidden = visible.length === 0;
      viewAllBtn.textContent = visible.length > PREVIEW_LIMIT ? `View all (${visible.length})` : 'View all';
    }

    if (footerNote) {
      const hiddenMsg = selfRow && !selfRow.is_visible
        ? 'Your username is hidden from others.'
        : 'Only usernames and progress are shared.';
      footerNote.innerHTML = `<span>${escapeHTML(hiddenMsg)}</span><a href="profile.html#fellowshipPrivacyCard">Privacy settings</a>`;
    }
  }

  function renderModal() {
    if (!modalList) return;
    const rows = getSortedVisibleMembers();
    const totalVisible = members.filter(m => m.is_visible).length;
    if (modalCount) {
      modalCount.textContent = `${totalVisible} active reader${totalVisible === 1 ? '' : 's'} — tap the heart to encourage once a day.`;
    }
    if (!rows.length) {
      modalList.innerHTML = `<div class="fellowship-empty">No readers matched "${escapeHTML(searchQuery.trim())}".</div>`;
      return;
    }
    modalList.innerHTML = rows.map(buildMemberRow).join('');
  }

  function openModal() {
    renderModal();
    modal.hidden = false;
    document.body.classList.add('fellowship-modal-open');
    window.setTimeout(() => searchInput?.focus(), 40);
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove('fellowship-modal-open');
  }

  async function handleCheerClick(event) {
    const btn = event.target.closest('[data-fellowship-cheer]');
    if (!btn || btn.disabled) return;
    const targetId = btn.dataset.fellowshipCheer;
    const target = members.find(m => m.user_id === targetId);
    if (!target || target.cheered_by_me_today) return;

    btn.disabled = true;
    try {
      const { data, error } = await sb.rpc('send_reading_cheer', {
        p_target_user_id: targetId
      });
      if (error) throw error;

      target.cheered_by_me_today = true;
      if (typeof data?.cheers_count === 'number') {
        target.cheers_count = data.cheers_count;
      } else {
        target.cheers_count = Number(target.cheers_count || 0) + 1;
      }

      renderPreview();
      if (!modal.hidden) renderModal();

      if (data?.already_cheered) {
        toast(`You already encouraged ${target.username} today.`);
      } else {
        toast(`Encouragement sent to ${target.username}!`);
      }
    } catch (error) {
      console.error('Reading cheer error:', error);
      btn.disabled = false;
      toast(error?.message || 'Unable to send encouragement right now.');
    }
  }

  if (!card.dataset.fellowshipBound) {
    card.dataset.fellowshipBound = 'true';
    listEl.addEventListener('click', handleCheerClick);
    viewAllBtn?.addEventListener('click', openModal);
  }

  if (!modal.dataset.fellowshipBound) {
    modal.dataset.fellowshipBound = 'true';
    modalList?.addEventListener('click', handleCheerClick);
    modal.querySelectorAll('[data-fellowship-close]').forEach(el => {
      el.addEventListener('click', closeModal);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !modal.hidden) closeModal();
    });
    searchInput?.addEventListener('input', () => {
      searchQuery = searchInput.value;
      renderModal();
    });
    modal.querySelectorAll('[data-fellowship-sort]').forEach(tab => {
      tab.addEventListener('click', () => {
        sortMode = tab.dataset.fellowshipSort || 'days';
        modal.querySelectorAll('[data-fellowship-sort]').forEach(t => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        renderModal();
      });
    });
  }

  try {
    const planStart = isTester ? '2026-01-01' : '2027-01-01';
    const { data, error } = await sb.rpc('get_reading_fellowship', {
      p_plan_start: planStart,
      p_today: todayISO || new Date().toISOString().slice(0, 10)
    });
    if (error) throw error;

    members = (data || []).map(row => ({
      ...row,
      username: String(row.username || 'Reader').trim() || 'Reader',
      days_completed: Number(row.days_completed || 0),
      current_streak: Number(row.current_streak || 0),
      cheers_count: Number(row.cheers_count || 0),
      cheers_received_today: Number(row.cheers_received_today || 0),
      rank_position: row.rank_position == null ? null : Number(row.rank_position),
      completed_today: Boolean(row.completed_today),
      cheered_by_me_today: Boolean(row.cheered_by_me_today),
      is_self: Boolean(row.is_self),
      is_visible: row.is_visible !== false
    }));

    renderPreview();
  } catch (error) {
    if (isMissingRpcError(error)) {
      if (viewAllBtn) viewAllBtn.hidden = true;
      listEl.innerHTML = `
        <div class="fellowship-empty">
          Reading Fellowship is ready to activate. Run <code>reading_fellowship_setup.sql</code> in Supabase once to display member progress and daily encouragements.
        </div>
      `;
      return;
    }
    console.error('Reading Fellowship:', error);
    if (viewAllBtn) viewAllBtn.hidden = true;
    listEl.innerHTML = `
      <div class="fellowship-empty">
        Reading Fellowship is temporarily unavailable. Please check back shortly.
      </div>
    `;
  }
}
