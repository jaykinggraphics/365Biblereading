(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.EngagementPage = {
    mount: function (container, ctx) {
      let alive = true;
      let date =
        (typeof ctx.getStudyDate === 'function' && ctx.getStudyDate()) ||
        (typeof DW.todayPlanChapter === 'function' && DW.todayPlanChapter().date) ||
        `${DW.PLAN_YEAR}-01-01`;
      let loading = false;
      let counts = { likes: 0, shares: 0, comments: 0, commentLikes: 0 };
      let loadedOnce = false;
      let rows = [];
      let loadSeq = 0;

      function dateParts() {
        const m = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
        const currentMonth = Number(m[2]) || 1;
        const currentDay = Number(m[3]) || 1;
        const daysCount = DW.daysInPlanMonth(currentMonth);
        const plan = DW.studyPlanForDate(date);
        const assignedChapter = (plan && plan.chapter) || 'Genesis 1';
        return { currentMonth, currentDay, daysCount, assignedChapter };
      }

      function syncPlannerControls() {
        const { currentMonth, currentDay, daysCount, assignedChapter } = dateParts();
        const mSel = document.getElementById('dw-eng-month');
        const dSel = document.getElementById('dw-eng-day');
        const cSel = document.getElementById('dw-eng-chapter');
        const prevBtn = document.getElementById('dw-eng-date-prev');
        const nextBtn = document.getElementById('dw-eng-date-next');
        const dateLabelEl = document.getElementById('dw-eng-bottom-label');

        if (mSel) mSel.value = String(currentMonth);
        if (dSel) {
          dSel.innerHTML = Array.from({ length: daysCount }, function (_, i) {
            return `<option value="${i + 1}" ${i + 1 === currentDay ? 'selected' : ''}>Day ${i + 1}</option>`;
          }).join('');
        }
        if (cSel) {
          cSel.innerHTML = `<option value="${DW.escapeHtml(assignedChapter)}">${DW.escapeHtml(assignedChapter)}</option>`;
        }
        if (prevBtn) prevBtn.disabled = date === `${DW.PLAN_YEAR}-01-01`;
        if (nextBtn) nextBtn.disabled = date === `${DW.PLAN_YEAR}-12-31`;
        if (dateLabelEl) {
          dateLabelEl.textContent = `${DW.MONTHS[currentMonth - 1]} ${currentDay} · ${assignedChapter}`;
        }
      }

      function renderView() {
        if (!alive) return;
        const { currentMonth, currentDay, assignedChapter } = dateParts();

        const kpiMap = {
          likes: counts.likes,
          shares: counts.shares,
          comments: counts.comments,
          commentLikes: counts.commentLikes,
        };
        Object.keys(kpiMap).forEach(function (k) {
          const el = document.getElementById(`dw-eng-kpi-${k}`);
          if (el) el.textContent = loadedOnce && !loading ? kpiMap[k].toLocaleString() : '—';
        });

        const summaryEl = document.getElementById('dw-eng-summary');
        if (summaryEl) {
          summaryEl.textContent = loading
            ? `Loading ${DW.MONTHS[currentMonth - 1]} Day ${currentDay} (${assignedChapter})…`
            : `${rows.length} ${rows.length === 1 ? 'activity' : 'activities'} on ${DW.MONTHS[currentMonth - 1]} ${currentDay} · ${assignedChapter}`;
        }

        const tbody = document.getElementById('dw-eng-tbody');
        const mobileEl = document.getElementById('dw-eng-mobile');
        if (!tbody || !mobileEl) return;

        if (loading) {
          tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading engagement…</td></tr>`;
          mobileEl.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading engagement…</p>`;
          return;
        }
        if (rows.length === 0) {
          const emptyMsg = `No engagement recorded for ${DW.MONTHS[currentMonth - 1]} Day ${currentDay} (${assignedChapter}).`;
          tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(emptyMsg)}</td></tr>`;
          mobileEl.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">${DW.escapeHtml(emptyMsg)}</p>`;
          return;
        }

        mobileEl.innerHTML = rows
          .map(function (r) {
            return `
              <article class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/65 p-3.5 dark:border-[#262932] dark:bg-[#101115]">
                <div class="flex items-start justify-between gap-2">
                  <p class="truncate text-sm font-bold text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(r.memberName)}</p>
                  <span class="shrink-0 font-mono text-[11px] tabular-nums text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(r.verse_date || date)}</span>
                </div>
                <p class="mt-1.5 break-words text-xs leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">${DW.escapeHtml(r.kind)}</p>
                <div class="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE5DD]/80 pt-2 text-[11px] text-[#756358] dark:border-[#23262F] dark:text-[#9CA3AF]">
                  <span>${DW.escapeHtml(r.verse_reference || assignedChapter)}</span>
                  <span class="tabular-nums">${DW.escapeHtml(DW.formatShortDate(r.created_at))}</span>
                </div>
              </article>
            `;
          })
          .join('');

        tbody.innerHTML = rows
          .map(function (r) {
            return `
              <tr class="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]">
                <td class="px-4 py-3 font-semibold text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(r.memberName)}</td>
                <td class="max-w-md px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">${DW.escapeHtml(r.kind)}</td>
                <td class="px-4 py-3 font-mono text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(r.verse_date || date)}</td>
                <td class="px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">${DW.escapeHtml(r.verse_reference || assignedChapter)}</td>
                <td class="px-4 py-3 text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(DW.formatShortDate(r.created_at))}</td>
              </tr>
            `;
          })
          .join('');
      }

      async function loadEngagement(targetDate) {
        const activeDate = targetDate || date;
        if (!activeDate) return;
        const seq = ++loadSeq;
        loading = true;
        renderView();
        try {
          const results = await Promise.all([
            DW.sb
              .from('daily_verse_likes')
              .select('id,user_id,verse_date,verse_reference,created_at')
              .eq('verse_date', activeDate)
              .order('created_at', { ascending: false }),
            DW.sb
              .from('daily_verse_shares')
              .select('id,user_id,verse_date,verse_reference,created_at')
              .eq('verse_date', activeDate)
              .order('created_at', { ascending: false }),
            DW.sb
              .from('daily_verse_comments')
              .select('id,user_id,verse_date,verse_reference,created_at,content')
              .eq('verse_date', activeDate)
              .order('created_at', { ascending: false }),
          ]);
          for (let i = 0; i < results.length; i++) {
            if (results[i].error) throw results[i].error;
          }
          if (loadSeq !== seq || !alive) return;

          const likesRes = results[0];
          const sharesRes = results[1];
          const commentsRes = results[2];

          const commentIds = (commentsRes.data || []).map(function (x) { return x.id; });
          const commentLikesRes = commentIds.length
            ? await DW.sb
                .from('daily_verse_comment_likes')
                .select('comment_id')
                .in('comment_id', commentIds)
            : { data: [], error: null };
          if (commentLikesRes.error) throw commentLikesRes.error;
          if (loadSeq !== seq || !alive) return;

          const merged = []
            .concat(
              (likesRes.data || []).map(function (x) {
                return Object.assign({}, x, { kind: 'Liked the verse' });
              }),
              (sharesRes.data || []).map(function (x) {
                return Object.assign({}, x, { kind: 'Shared the verse' });
              }),
              (commentsRes.data || []).map(function (x) {
                return Object.assign({}, x, {
                  kind: `Commented: ${String(x.content || '').slice(0, 160)}`,
                });
              })
            )
            .sort(function (a, b) {
              return String(b.created_at || '').localeCompare(String(a.created_at || ''));
            });

          const userIds = [...new Set(merged.map(function (x) { return x.user_id; }).filter(Boolean))];
          const profilesRes = userIds.length
            ? await DW.sb.from('profiles').select('id,full_name,username').in('id', userIds)
            : { data: [], error: null };
          if (profilesRes.error) throw profilesRes.error;
          if (loadSeq !== seq || !alive) return;

          const names = new Map(
            (profilesRes.data || []).map(function (p) {
              return [p.id, p.username || p.full_name || p.id];
            })
          );

          counts = {
            likes: (likesRes.data || []).length,
            shares: (sharesRes.data || []).length,
            comments: (commentsRes.data || []).length,
            commentLikes: (commentLikesRes.data || []).length,
          };
          rows = merged.map(function (x) {
            return Object.assign({}, x, {
              memberName: names.get(x.user_id) || (x.user_id ? 'Member' : 'Guest'),
            });
          });
          loadedOnce = true;
        } catch (err) {
          if (loadSeq === seq && alive) {
            ctx.onNotice(
              `Engagement could not load: ${err instanceof Error ? err.message : 'Error'}`,
              true
            );
          }
        } finally {
          if (loadSeq === seq && alive) {
            loading = false;
            renderView();
          }
        }
      }

      function selectDate(nextDate) {
        if (!nextDate || nextDate === date) return;
        date = nextDate;
        if (typeof ctx.onSelectDate === 'function') ctx.onSelectDate(nextDate);
        syncPlannerControls();
        loadEngagement(nextDate);
      }

      function stepDay(delta) {
        const d = new Date(`${date}T00:00:00Z`);
        if (Number.isNaN(d.getTime())) return;
        d.setUTCDate(d.getUTCDate() + delta);
        if (d.getUTCFullYear() === DW.PLAN_YEAR) {
          selectDate(d.toISOString().slice(0, 10));
        }
      }

      const { currentMonth, currentDay, daysCount, assignedChapter } = dateParts();

      const kpiConfigs = [
        { key: 'likes', label: 'Verse likes', icon: 'heart' },
        { key: 'shares', label: 'Verse shares', icon: 'share-2' },
        { key: 'comments', label: 'Comments', icon: 'message-square' },
        { key: 'commentLikes', label: 'Comment likes', icon: 'thumbs-up' },
      ];

      container.innerHTML = `
        <div class="space-y-4 sm:space-y-5">
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5 lg:p-6">
            <div class="border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:pb-5">
              <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                Daily verse engagement by day
              </h2>
              <p class="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
                Choose a month and day to automatically view verse likes, shares, comments, and member activity for the assigned chapter.
              </p>
            </div>

            <div class="mt-4 grid grid-cols-[1.2fr_0.85fr_1.15fr] gap-2 sm:mt-5 sm:grid-cols-3 sm:gap-4">
              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Choose month</span>
                <select id="dw-eng-month" class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:pl-3 sm:text-sm">
                  ${DW.MONTHS.map(function (m, idx) {
                    return `<option value="${idx + 1}" ${idx + 1 === currentMonth ? 'selected' : ''}>${DW.escapeHtml(m)}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Choose day</span>
                <select id="dw-eng-day" class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-2 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:pl-3 sm:text-sm">
                  ${Array.from({ length: daysCount }, function (_, i) {
                    return `<option value="${i + 1}" ${i + 1 === currentDay ? 'selected' : ''}>Day ${i + 1}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Assigned chapter</span>
                <select id="dw-eng-chapter" disabled class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#F3ECE7] px-2.5 text-xs font-semibold text-[#542407] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] sm:h-10 sm:px-3 sm:text-sm">
                  <option value="${DW.escapeHtml(assignedChapter)}">${DW.escapeHtml(assignedChapter)}</option>
                </select>
              </label>
            </div>

            <div class="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:gap-4 lg:grid-cols-4">
              ${kpiConfigs
                .map(function (item) {
                  return `
                    <article class="flex h-full flex-col justify-between rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115] sm:p-4">
                      <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9">
                        ${DW.icon(item.icon, 'h-4 w-4 sm:h-[18px] sm:w-[18px]')}
                      </span>
                      <div class="mt-3 sm:mt-4">
                        <p class="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">${DW.escapeHtml(item.label)}</p>
                        <p id="dw-eng-kpi-${item.key}" class="mt-0.5 font-display text-xl font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1 sm:text-2xl">—</p>
                      </div>
                    </article>
                  `;
                })
                .join('')}
            </div>

            <div class="mt-5">
              <div class="flex flex-wrap items-center justify-between gap-2 pb-3">
                <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">Engagement history</h3>
                <p id="dw-eng-summary" class="text-xs text-[#756358] dark:text-[#9CA3AF]"></p>
              </div>

              <div id="dw-eng-mobile" class="space-y-2.5 sm:hidden"></div>

              <div class="hidden overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932] sm:block">
                <table class="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr class="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                      <th class="px-4 py-3">Member</th>
                      <th class="px-4 py-3">Activity</th>
                      <th class="px-4 py-3">Date</th>
                      <th class="px-4 py-3">Reference</th>
                      <th class="px-4 py-3">Recorded</th>
                    </tr>
                  </thead>
                  <tbody id="dw-eng-tbody" class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]"></tbody>
                </table>
              </div>
            </div>

            <div class="mt-5 flex items-center justify-between gap-2 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F] sm:gap-4">
              <button type="button" id="dw-eng-date-prev" class="inline-flex h-10 min-w-[100px] items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:min-w-[128px] sm:text-sm">
                ${DW.icon('chevron-left', 'h-4 w-4')}
                <span class="sm:hidden">Prev</span>
                <span class="hidden sm:inline">Previous</span>
              </button>

              <span id="dw-eng-bottom-label" class="truncate text-center text-xs font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF] sm:text-sm">
                ${DW.escapeHtml(`${DW.MONTHS[currentMonth - 1]} ${currentDay} · ${assignedChapter}`)}
              </span>

              <button type="button" id="dw-eng-date-next" class="inline-flex h-10 min-w-[100px] items-center justify-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-45 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:min-w-[128px] sm:text-sm">
                <span>Next</span>
                ${DW.icon('chevron-right', 'h-4 w-4')}
              </button>
            </div>
          </section>
        </div>
      `;
      DW.renderIcons();

      document.getElementById('dw-eng-month').addEventListener('change', function (e) {
        const newMonth = Number(e.target.value);
        const { currentDay: curDay } = dateParts();
        const clampedDay = Math.min(DW.daysInPlanMonth(newMonth), Math.max(1, curDay));
        selectDate(`${DW.PLAN_YEAR}-${String(newMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`);
      });

      document.getElementById('dw-eng-day').addEventListener('change', function (e) {
        const newDay = Number(e.target.value);
        const { currentMonth: curMonth } = dateParts();
        selectDate(`${DW.PLAN_YEAR}-${String(curMonth).padStart(2, '0')}-${String(newDay).padStart(2, '0')}`);
      });

      document.getElementById('dw-eng-date-prev').addEventListener('click', function () {
        stepDay(-1);
      });
      document.getElementById('dw-eng-date-next').addEventListener('click', function () {
        stepDay(1);
      });

      syncPlannerControls();
      loadEngagement(date);

      return {
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
