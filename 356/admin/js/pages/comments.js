(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.CommentsPage = {
    mount: function (container, ctx) {
      let alive = true;
      const lagosToday = DW.adminLagosToday();
      const showDec2026Testing = lagosToday < '2027-01-01';
      let dayFilter =
        showDec2026Testing && lagosToday >= '2026-12-01'
          ? lagosToday
          : DW.todayPlanChapter().date;
      let activeDate = dayFilter;
      let searchQuery = '';
      let comments = [];
      let selectedIds = new Set();
      let bulkBusy = false;
      let loading = false;
      let loadToken = 0;

      function daysInMonth(year, month) {
        return new Date(Date.UTC(year, month, 0)).getUTCDate();
      }

      function parseDateParts(dateStr) {
        if (!dateStr) return null;
        const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return null;
        const year = Number(m[1]);
        const month = Number(m[2]);
        const day = Number(m[3]);
        if (!year || month < 1 || month > 12) return null;
        const maxDay = daysInMonth(year, month);
        return {
          year: year,
          month: month,
          day: Math.max(1, Math.min(maxDay, day)),
        };
      }

      function isDec2026Enabled() {
        return DW.adminLagosToday() < '2027-01-01';
      }

      function formatDateHeading(dateStr) {
        if (!dateStr) return 'Recent comments (all dates)';
        const plan = typeof DW.studyPlanForDate === 'function' ? DW.studyPlanForDate(dateStr) : null;
        if (plan) {
          return `${DW.MONTHS[plan.mi]} ${plan.d}, ${DW.PLAN_YEAR} · Day ${plan.dayNumber} (${plan.chapter})`;
        }
        const parts = parseDateParts(dateStr);
        if (parts) {
          return `${DW.MONTHS[parts.month - 1]} ${parts.day}, ${parts.year} (Testing)`;
        }
        return dateStr;
      }

      function syncDateSelects() {
        const monthEl = document.getElementById('dw-com-month');
        const dayEl = document.getElementById('dw-com-day');
        if (!monthEl || !dayEl) return;

        const allow2026 = isDec2026Enabled();
        const decOpt = monthEl.querySelector('option[value="2026-12"]');
        if (!allow2026 && decOpt) {
          decOpt.remove();
          if (dayFilter && dayFilter.startsWith('2026-')) {
            dayFilter = DW.todayPlanChapter().date;
          }
        }

        const parts = parseDateParts(dayFilter);
        if (!parts || (!allow2026 && parts.year < DW.PLAN_YEAR)) {
          monthEl.value = '';
          dayEl.innerHTML = `<option value="">—</option>`;
          dayEl.disabled = true;
          return;
        }

        const ym = `${parts.year}-${String(parts.month).padStart(2, '0')}`;
        const daysCount = daysInMonth(parts.year, parts.month);
        monthEl.value = ym;
        dayEl.disabled = false;
        dayEl.innerHTML = Array.from({ length: daysCount }, function (_, i) {
          const d = i + 1;
          return `<option value="${d}" ${d === parts.day ? 'selected' : ''}>${d}</option>`;
        }).join('');
      }

      function getFilteredComments() {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return comments;
        return comments.filter(function (c) {
          return [c.authorName, c.authorUsername, c.content, c.verse_reference, c.verse_date]
            .join(' ')
            .toLowerCase()
            .includes(q);
        });
      }

      function handleBulkDelete() {
        const ids = [...selectedIds];
        if (!ids.length || bulkBusy) return;
        ctx.onAskConfirm({
          title: 'Delete selected comments?',
          message: `This permanently removes ${ids.length} comment(s) and their associated likes.`,
          acceptLabel: 'Delete selected',
          onConfirm: async function () {
            bulkBusy = true;
            renderTable();
            try {
              const { error } = await DW.sb.from('daily_verse_comments').delete().in('id', ids);
              if (error) throw error;
              selectedIds = new Set();
              ctx.onNotice(`${ids.length} comment(s) deleted.`);
              await loadComments(activeDate);
            } finally {
              bulkBusy = false;
              if (alive) renderTable();
            }
          },
        });
      }

      function renderTable() {
        if (!alive) return;
        const filtered = getFilteredComments();
        const allChecked =
          filtered.length > 0 &&
          filtered.every(function (c) { return selectedIds.has(c.id); });

        const countEl = document.getElementById('dw-com-count');
        const subtitleEl = document.getElementById('dw-com-subtitle');
        const selCountEl = document.getElementById('dw-com-selected-count');
        const allCheckEl = document.getElementById('dw-com-select-all');
        const bulkDelBtn = document.getElementById('dw-com-bulk-delete');
        const tbody = document.getElementById('dw-com-tbody');
        const mobileList = document.getElementById('dw-com-mobile');

        if (countEl) countEl.textContent = `${filtered.length} comment${filtered.length === 1 ? '' : 's'}`;
        if (subtitleEl) {
          subtitleEl.textContent = `${formatDateHeading(activeDate)} · Comments, authors and individual comment likes.`;
        }
        if (selCountEl) selCountEl.textContent = `${selectedIds.size} selected`;
        if (allCheckEl) allCheckEl.checked = allChecked;
        if (bulkDelBtn) bulkDelBtn.disabled = selectedIds.size === 0 || bulkBusy;
        if (!tbody || !mobileList) return;

        if (loading) {
          tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading comments…</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading comments…</p>`;
          return;
        }
        if (filtered.length === 0) {
          const emptyMsg = activeDate
            ? `No comments recorded for ${formatDateHeading(activeDate)}.`
            : 'No comments for this selection.';
          tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(emptyMsg)}</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">${DW.escapeHtml(emptyMsg)}</p>`;
          return;
        }

        mobileList.innerHTML = filtered
          .map(function (c) {
            const checked = selectedIds.has(c.id);
            return `
              <article class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/50 p-3 dark:border-[#262932] dark:bg-[#101115]/70">
                <div class="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    data-cid="${DW.escapeHtml(c.id)}"
                    ${checked ? 'checked' : ''}
                    aria-label="Select comment by ${DW.escapeHtml(c.authorName)}"
                    class="dw-com-cb mt-0.5 h-4 w-4 shrink-0 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex min-w-0 items-center gap-1.5">
                        <span class="truncate text-xs font-semibold text-[#542407] dark:text-[#F4F5F7]">
                          ${DW.escapeHtml(c.authorName)}
                        </span>
                        <span class="shrink-0 rounded-md bg-[#FDF0E7] px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                          ${DW.escapeHtml(c.verse_date || '—')}
                        </span>
                      </div>
                      <span class="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                        ${DW.icon('heart', 'h-3 w-3')}
                        <span>${c.likesCount}</span>
                      </span>
                    </div>
                    ${
                      c.authorUsername
                        ? `<p class="mt-0.5 truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">@${DW.escapeHtml(c.authorUsername)}</p>`
                        : ''
                    }
                    <p class="mt-1.5 break-words text-xs leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">
                      ${DW.escapeHtml(c.content)}
                    </p>
                    <div class="mt-2.5 flex items-center justify-between gap-2 border-t border-[#EFE5DD]/80 pt-2 dark:border-[#23262F]">
                      <span class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                        ${DW.escapeHtml(c.verse_reference || 'Daily verse')}
                      </span>
                      <button
                        type="button"
                        data-cid="${DW.escapeHtml(c.id)}"
                        class="dw-com-del-btn inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
                      >
                        ${DW.icon('trash-2', 'h-3 w-3')}
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            `;
          })
          .join('');

        tbody.innerHTML = filtered
          .map(function (c) {
            const checked = selectedIds.has(c.id);
            return `
              <tr class="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]">
                <td class="px-4 py-3">
                  <input
                    type="checkbox"
                    data-cid="${DW.escapeHtml(c.id)}"
                    ${checked ? 'checked' : ''}
                    aria-label="Select comment by ${DW.escapeHtml(c.authorName)}"
                    class="dw-com-cb h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
                  />
                </td>
                <td class="px-4 py-3">
                  <p class="font-medium text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(c.authorName)}</p>
                  ${
                    c.authorUsername
                      ? `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">@${DW.escapeHtml(c.authorUsername)}</p>`
                      : ''
                  }
                </td>
                <td class="max-w-md px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">${DW.escapeHtml(c.content)}</td>
                <td class="px-4 py-3">
                  <p class="font-mono text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">${DW.escapeHtml(c.verse_date || '—')}</p>
                  ${c.verse_reference ? `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(c.verse_reference)}</p>` : ''}
                </td>
                <td class="px-4 py-3 text-right tabular-nums text-[#756358] dark:text-[#9CA3AF]">${c.likesCount}</td>
                <td class="px-4 py-3 text-right">
                  <button
                    type="button"
                    data-cid="${DW.escapeHtml(c.id)}"
                    class="dw-com-del-btn inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
                  >
                    ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                    <span>Delete</span>
                  </button>
                </td>
              </tr>
            `;
          })
          .join('');
        DW.renderIcons();

        container.querySelectorAll('.dw-com-cb').forEach(function (cb) {
          cb.addEventListener('change', function (e) {
            const id = cb.getAttribute('data-cid');
            if (e.target.checked) selectedIds.add(id);
            else selectedIds.delete(id);
            renderTable();
          });
        });

        container.querySelectorAll('.dw-com-del-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const id = btn.getAttribute('data-cid');
            ctx.onAskConfirm({
              title: 'Delete this comment?',
              message: 'This removes the comment and its associated likes.',
              acceptLabel: 'Delete comment',
              onConfirm: async function () {
                const { error } = await DW.sb.from('daily_verse_comments').delete().eq('id', id);
                if (error) throw error;
                ctx.onNotice('Comment deleted.');
                await loadComments(activeDate);
              },
            });
          });
        });
      }

      async function loadComments(overrideDate) {
        const token = ++loadToken;
        const targetDate = overrideDate !== undefined ? overrideDate : dayFilter;
        activeDate = targetDate || '';
        loading = true;
        renderTable();

        try {
          let q = DW.sb
            .from('daily_verse_comments')
            .select('id,user_id,content,verse_date,verse_reference,created_at')
            .order('created_at', { ascending: false })
            .limit(150);
          if (activeDate) q = q.eq('verse_date', activeDate);

          const { data, error } = await q;
          if (error) throw error;
          if (!alive || token !== loadToken) return;

          const rows = data || [];
          const userIds = [...new Set(rows.map(function (x) { return x.user_id; }).filter(Boolean))];
          const commentIds = rows.map(function (x) { return x.id; });

          const results = await Promise.all([
            userIds.length
              ? DW.sb.from('profiles').select('id,username,full_name').in('id', userIds)
              : Promise.resolve({ data: [], error: null }),
            commentIds.length
              ? DW.sb.from('daily_verse_comment_likes').select('comment_id').in('comment_id', commentIds)
              : Promise.resolve({ data: [], error: null }),
          ]);

          if (!alive || token !== loadToken) return;

          const profilesRes = results[0];
          const likesRes = results[1];
          if (profilesRes.error) throw profilesRes.error;
          if (likesRes.error) throw likesRes.error;

          const profileMap = new Map(
            (profilesRes.data || []).map(function (p) {
              return [p.id, p];
            })
          );
          const likes = new Map();
          (likesRes.data || []).forEach(function (l) {
            likes.set(l.comment_id, (likes.get(l.comment_id) || 0) + 1);
          });

          comments = rows.map(function (x) {
            const p = profileMap.get(x.user_id) || {};
            return Object.assign({}, x, {
              authorName: p.full_name || p.username || x.user_id || 'Reader',
              authorUsername: p.username || '',
              likesCount: likes.get(x.id) || 0,
            });
          });
          const validIds = new Set(comments.map(function (c) { return c.id; }));
          selectedIds = new Set([...selectedIds].filter(function (id) { return validIds.has(id); }));
        } catch (err) {
          if (alive && token === loadToken) {
            ctx.onNotice(err instanceof Error ? err.message : 'Unable to load comments.', true);
          }
        } finally {
          if (alive && token === loadToken) {
            loading = false;
            renderTable();
          }
        }
      }

      container.innerHTML = `
        <div class="space-y-3.5 sm:space-y-5">
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="grid grid-cols-2 items-end gap-2.5 sm:grid-cols-6 sm:gap-3 lg:grid-cols-12">
              <label class="col-span-2 space-y-1 sm:col-span-6 sm:space-y-1.5 lg:col-span-5">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Search member or comment</span>
                <div class="relative">
                  ${DW.icon('search', 'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]')}
                  <input type="search" id="dw-com-search" placeholder="Name, username or verse text" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm" />
                </div>
              </label>

              <label class="col-span-1 space-y-1 sm:col-span-3 sm:space-y-1.5 lg:col-span-3">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">${showDec2026Testing ? 'Month' : `Month (${DW.PLAN_YEAR})`}</span>
                <select id="dw-com-month" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm">
                  <option value="">All dates</option>
                  ${showDec2026Testing ? `<option value="2026-12">December 2026 (Testing)</option>` : ''}
                  ${DW.MONTHS.map(function (m, idx) {
                    const ym = `${DW.PLAN_YEAR}-${String(idx + 1).padStart(2, '0')}`;
                    return `<option value="${ym}">${DW.escapeHtml(m)} ${DW.PLAN_YEAR}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="col-span-1 space-y-1 sm:col-span-2 sm:space-y-1.5 lg:col-span-2">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Day</span>
                <select id="dw-com-day" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm"></select>
              </label>

              <div class="col-span-2 sm:col-span-1 lg:col-span-2">
                <button type="button" id="dw-com-clear" class="inline-flex h-9 w-full items-center justify-center rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10">All dates</button>
              </div>
            </div>
          </section>

          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex items-start justify-between gap-2 border-b border-[#F1E7DF] pb-3 dark:border-[#23262F] sm:flex-wrap sm:items-center sm:border-b-0 sm:pb-4">
              <div class="min-w-0">
                <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">Daily verse discussion</h2>
                <p id="dw-com-subtitle" class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:mt-1 sm:text-sm">Comments, authors and individual comment likes.</p>
              </div>
              <span id="dw-com-count" class="shrink-0 text-[11px] font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF] sm:text-xs">0 comments</span>
            </div>

            <div class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] px-3 py-2.5 dark:border-[#262932] dark:bg-[#101115]">
              <div class="flex items-center gap-3">
                <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                  <input type="checkbox" id="dw-com-select-all" class="h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                  <span>Select all shown</span>
                </label>
                <span id="dw-com-selected-count" class="text-xs font-medium tabular-nums text-[#756358] dark:text-[#9CA3AF]">0 selected</span>
              </div>
              <button type="button" id="dw-com-bulk-delete" disabled class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">
                ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                <span>Delete selected</span>
              </button>
            </div>

            <div id="dw-com-mobile" class="mt-3 space-y-2.5 sm:hidden"></div>

            <div class="hidden overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932] sm:block">
              <table class="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr class="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                    <th class="w-10 px-4 py-3">Sel</th>
                    <th class="px-4 py-3">Member</th>
                    <th class="px-4 py-3">Comment</th>
                    <th class="px-4 py-3">Verse date</th>
                    <th class="px-4 py-3 text-right">Likes</th>
                    <th class="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody id="dw-com-tbody" class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]"></tbody>
              </table>
            </div>
          </section>
        </div>
      `;
      DW.renderIcons();
      syncDateSelects();

      document.getElementById('dw-com-select-all').addEventListener('change', function (e) {
        const filtered = getFilteredComments();
        if (e.target.checked) {
          filtered.forEach(function (c) { selectedIds.add(c.id); });
        } else {
          filtered.forEach(function (c) { selectedIds.delete(c.id); });
        }
        renderTable();
      });
      document.getElementById('dw-com-bulk-delete').addEventListener('click', handleBulkDelete);

      document.getElementById('dw-com-search').addEventListener('input', function (e) {
        searchQuery = e.target.value;
        renderTable();
      });

      document.getElementById('dw-com-month').addEventListener('change', function (e) {
        const val = e.target.value;
        if (!val) {
          dayFilter = '';
          syncDateSelects();
          loadComments('');
          return;
        }
        const m = val.match(/^(\d{4})-(\d{2})$/);
        if (!m) return;
        const year = Number(m[1]);
        const month = Number(m[2]);
        const cur = parseDateParts(dayFilter);
        const maxDay = daysInMonth(year, month);
        const clampedDay = Math.min(cur ? cur.day : 1, maxDay);
        dayFilter = `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
        syncDateSelects();
        loadComments(dayFilter);
      });

      document.getElementById('dw-com-day').addEventListener('change', function (e) {
        const nextDay = Number(e.target.value);
        if (!nextDay) return;
        const cur = parseDateParts(dayFilter);
        const year = cur ? cur.year : isDec2026Enabled() ? 2026 : DW.PLAN_YEAR;
        const month = cur ? cur.month : isDec2026Enabled() ? 12 : 1;
        const clampedDay = Math.min(nextDay, daysInMonth(year, month));
        dayFilter = `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
        syncDateSelects();
        loadComments(dayFilter);
      });

      document.getElementById('dw-com-clear').addEventListener('click', function () {
        searchQuery = '';
        dayFilter = '';
        document.getElementById('dw-com-search').value = '';
        syncDateSelects();
        loadComments('');
      });

      loadComments(dayFilter);

      return {
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
