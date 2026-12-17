(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.AttendancePage = {
    mount: function (container, ctx) {
      let alive = true;
      let dateFilter = DW.todayPlanChapter().date;
      let loadedDate = dateFilter;
      let recordSearch = '';

      let allMembers = [];
      let attendanceRows = [];
      let attendanceProfiles = new Map();
      let selectedRecordIds = new Set();
      let loadingRecords = false;
      let loadToken = 0;

      function memberDisplayName(item) {
        return item.full_name || item.username || item.email || 'Member';
      }

      function memberMatchesQuery(item, q) {
        if (!q) return true;
        return [item.full_name, item.username, item.email, item.id]
          .join(' ')
          .toLowerCase()
          .includes(q);
      }

      function getFilteredRecords() {
        const q = recordSearch.trim().toLowerCase();
        return attendanceRows.filter(function (r) {
          const p = attendanceProfiles.get(r.user_id) || { id: r.user_id };
          return [p.full_name, p.username, p.email, r.user_id].join(' ').toLowerCase().includes(q);
        });
      }

      function formatDateHeading(dateStr) {
        if (!dateStr) return 'All dates';
        const plan = typeof DW.studyPlanForDate === 'function' ? DW.studyPlanForDate(dateStr) : null;
        if (plan) {
          return `${DW.MONTHS[plan.mi]} ${plan.d}, ${DW.PLAN_YEAR} · Day ${plan.dayNumber} (${plan.chapter})`;
        }
        const parsed = new Date(`${dateStr}T00:00:00Z`);
        if (!Number.isNaN(parsed.getTime())) {
          return parsed.toLocaleDateString(undefined, {
            timeZone: 'UTC',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });
        }
        return dateStr;
      }

      function syncDateSelects() {
        const monthEl = document.getElementById('dw-att-month');
        const dayEl = document.getElementById('dw-att-day');
        if (!monthEl || !dayEl) return;

        const plan = dateFilter ? DW.studyPlanForDate(dateFilter) : null;
        if (!plan) {
          monthEl.value = '';
          dayEl.innerHTML = `<option value="">—</option>`;
          dayEl.disabled = true;
          return;
        }

        const month = plan.mi + 1;
        const day = plan.d;
        const daysCount = DW.daysInPlanMonth(month);
        monthEl.value = String(month);
        dayEl.disabled = false;
        dayEl.innerHTML = Array.from({ length: daysCount }, function (_, i) {
          const d = i + 1;
          return `<option value="${d}" ${d === day ? 'selected' : ''}>${d}</option>`;
        }).join('');
      }

      function renderDailyBreakdown() {
        if (!alive) return;
        const wrap = document.getElementById('dw-att-breakdown');
        if (!wrap) return;

        if (!loadedDate) {
          wrap.innerHTML = `
            <div class="border-b border-[#F1E7DF] pb-3 dark:border-[#23262F] sm:pb-4">
              <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">Daily attendance breakdown</h3>
              <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:mt-1 sm:text-sm">
                Select a month and day above to automatically view who marked attendance and who did not mark for that day.
              </p>
            </div>
          `;
          return;
        }

        if (loadingRecords) {
          wrap.innerHTML = `
            <div class="border-b border-[#F1E7DF] pb-3 dark:border-[#23262F] sm:pb-4">
              <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">Daily attendance breakdown</h3>
              <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:mt-1 sm:text-sm">${DW.escapeHtml(formatDateHeading(loadedDate))}</p>
            </div>
            <p class="mt-3 rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF] sm:text-sm">
              Loading members and attendance for ${DW.escapeHtml(formatDateHeading(loadedDate))}…
            </p>
          `;
          return;
        }

        const recordByUser = new Map();
        attendanceRows.forEach(function (r) {
          if (r.user_id && !recordByUser.has(r.user_id)) {
            recordByUser.set(r.user_id, r);
          }
        });

        const membersPool = allMembers.slice();
        const knownIds = new Set(membersPool.map(function (m) { return m.id; }));
        attendanceRows.forEach(function (r) {
          if (r.user_id && !knownIds.has(r.user_id)) {
            knownIds.add(r.user_id);
            const p = attendanceProfiles.get(r.user_id) || {};
            membersPool.push({
              id: r.user_id,
              full_name: p.full_name || '',
              username: p.username || '',
              email: p.email || '',
            });
          }
        });

        membersPool.sort(function (a, b) {
          return memberDisplayName(a).localeCompare(memberDisplayName(b));
        });

        const allMarked = [];
        const allMissed = [];
        membersPool.forEach(function (m) {
          const rec = recordByUser.get(m.id);
          if (rec) {
            allMarked.push({ member: m, record: rec });
          } else {
            allMissed.push(m);
          }
        });

        const q = recordSearch.trim().toLowerCase();
        const filteredMarked = allMarked.filter(function (entry) {
          return memberMatchesQuery(entry.member, q);
        });
        const filteredMissed = allMissed.filter(function (m) {
          return memberMatchesQuery(m, q);
        });

        wrap.innerHTML = `
          <div class="flex flex-col gap-2 border-b border-[#F1E7DF] pb-3 dark:border-[#23262F] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pb-4">
            <div class="min-w-0">
              <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                Attendance review · ${DW.escapeHtml(formatDateHeading(loadedDate))}
              </h3>
              <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:mt-1 sm:text-sm">
                Members who marked vs. did not mark attendance on ${DW.escapeHtml(loadedDate)}.
              </p>
            </div>
            <div class="grid grid-cols-3 gap-2 sm:flex sm:items-center">
              <div class="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] px-2.5 py-1.5 text-center dark:border-[#10B981]/25 dark:bg-[#10B981]/10 sm:px-3">
                <p class="text-[10px] font-semibold uppercase tracking-wide text-[#166534] dark:text-[#6EE7B7]">Marked</p>
                <p class="font-display text-sm font-bold tabular-nums text-[#15803D] dark:text-[#6EE7B7] sm:text-base">${allMarked.length}</p>
              </div>
              <div class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-center dark:border-[#EF4444]/25 dark:bg-[#EF4444]/10 sm:px-3">
                <p class="text-[10px] font-semibold uppercase tracking-wide text-[#B91C1C] dark:text-[#FCA5A5]">Missed</p>
                <p class="font-display text-sm font-bold tabular-nums text-[#B91C1C] dark:text-[#FCA5A5] sm:text-base">${allMissed.length}</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] px-2.5 py-1.5 text-center dark:border-[#262932] dark:bg-[#101115] sm:px-3">
                <p class="text-[10px] font-semibold uppercase tracking-wide text-[#756358] dark:text-[#9CA3AF]">Total</p>
                <p class="font-display text-sm font-bold tabular-nums text-[#542407] dark:text-[#F4F5F7] sm:text-base">${membersPool.length}</p>
              </div>
            </div>
          </div>

          <div class="mt-3 grid grid-cols-1 gap-3 sm:mt-4 lg:grid-cols-2 lg:gap-4">
            <div class="flex flex-col rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/40 dark:border-[#262932] dark:bg-[#101115]/60">
              <div class="flex items-center justify-between gap-2 border-b border-[#EFE5DD] px-3 py-2.5 dark:border-[#23262F] sm:px-4">
                <div class="flex items-center gap-2">
                  ${DW.icon('check-circle-2', 'h-4 w-4 text-[#15803D] dark:text-[#6EE7B7]')}
                  <span class="text-xs font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-sm">Marked attendance</span>
                </div>
                <span class="rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]">
                  ${q ? `${filteredMarked.length} / ${allMarked.length}` : allMarked.length}
                </span>
              </div>
              <div class="max-h-80 divide-y divide-[#F1E7DF] overflow-y-auto dark:divide-[#23262F]">
                ${
                  filteredMarked.length === 0
                    ? `<p class="px-3 py-6 text-center text-xs text-[#756358] dark:text-[#9CA3AF]">${
                        allMarked.length === 0
                          ? 'No members marked attendance on this date.'
                          : 'No marked members match this search.'
                      }</p>`
                    : filteredMarked
                        .map(function (entry) {
                          const m = entry.member;
                          const r = entry.record;
                          return `
                            <div class="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
                              <div class="min-w-0">
                                <p class="truncate text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                                  ${DW.escapeHtml(memberDisplayName(m))}
                                </p>
                                <p class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                                  @${DW.escapeHtml(m.username || 'no-username')}${m.email ? ` · ${DW.escapeHtml(m.email)}` : ''}
                                </p>
                              </div>
                              <div class="shrink-0 text-right">
                                <span class="inline-block rounded-md bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-semibold text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]">
                                  Marked
                                </span>
                                <p class="mt-0.5 text-[10px] tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                                  ${DW.escapeHtml(DW.formatShortDate(r.created_at))}
                                </p>
                              </div>
                            </div>
                          `;
                        })
                        .join('')
                }
              </div>
            </div>

            <div class="flex flex-col rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/40 dark:border-[#262932] dark:bg-[#101115]/60">
              <div class="flex items-center justify-between gap-2 border-b border-[#EFE5DD] px-3 py-2.5 dark:border-[#23262F] sm:px-4">
                <div class="flex items-center gap-2">
                  ${DW.icon('user-x', 'h-4 w-4 text-[#B91C1C] dark:text-[#FCA5A5]')}
                  <span class="text-xs font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-sm">Did not mark attendance</span>
                </div>
                <span class="rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#B91C1C] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]">
                  ${q ? `${filteredMissed.length} / ${allMissed.length}` : allMissed.length}
                </span>
              </div>
              <div class="max-h-80 divide-y divide-[#F1E7DF] overflow-y-auto dark:divide-[#23262F]">
                ${
                  filteredMissed.length === 0
                    ? `<p class="px-3 py-6 text-center text-xs text-[#756358] dark:text-[#9CA3AF]">${
                        allMissed.length === 0
                          ? 'Every registered member marked attendance on this date.'
                          : 'No missed members match this search.'
                      }</p>`
                    : filteredMissed
                        .map(function (m) {
                          return `
                            <div class="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
                              <div class="min-w-0">
                                <p class="truncate text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                                  ${DW.escapeHtml(memberDisplayName(m))}
                                </p>
                                <p class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                                  @${DW.escapeHtml(m.username || 'no-username')}${m.email ? ` · ${DW.escapeHtml(m.email)}` : ''}
                                </p>
                              </div>
                              <div class="flex shrink-0 items-center gap-1.5">
                                <span class="hidden rounded-md bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5] sm:inline-block">
                                  Missed
                                </span>
                                <button
                                  type="button"
                                  data-uid="${DW.escapeHtml(m.id)}"
                                  class="dw-att-mark-btn inline-flex h-7 items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2 text-[11px] font-semibold text-[#15803D] transition-colors hover:bg-[#DCFCE7] disabled:opacity-50 dark:border-[#10B981]/30 dark:bg-[#10B981]/12 dark:text-[#6EE7B7] dark:hover:bg-[#10B981]/20"
                                >
                                  ${DW.icon('check', 'h-3 w-3')}
                                  <span>Mark present</span>
                                </button>
                              </div>
                            </div>
                          `;
                        })
                        .join('')
                }
              </div>
            </div>
          </div>
        `;
        DW.renderIcons();

        wrap.querySelectorAll('.dw-att-mark-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const uid = btn.getAttribute('data-uid');
            const member = membersPool.find(function (m) { return m.id === uid; });
            if (member) handleMarkPresent(member, btn);
          });
        });
      }

      function renderRecordsTable() {
        if (!alive) return;
        const filteredRecords = getFilteredRecords();
        const allChecked =
          filteredRecords.length > 0 &&
          filteredRecords.every(function (r) { return selectedRecordIds.has(r.id); });

        const countEl = document.getElementById('dw-att-records-shown');
        const selCountEl = document.getElementById('dw-att-records-selected');
        const allCheckEl = document.getElementById('dw-att-records-all');
        const delSelBtn = document.getElementById('dw-att-del-selected');
        const delDateBtn = document.getElementById('dw-att-del-date');
        const tbody = document.getElementById('dw-att-records-tbody');
        const mobileList = document.getElementById('dw-att-records-mobile');

        if (countEl) countEl.textContent = `${filteredRecords.length} shown`;
        if (selCountEl) selCountEl.textContent = `${selectedRecordIds.size} selected`;
        if (allCheckEl) allCheckEl.checked = allChecked;
        if (delSelBtn) delSelBtn.disabled = selectedRecordIds.size === 0;
        if (delDateBtn) delDateBtn.disabled = !dateFilter;

        if (!tbody || !mobileList) return;
        if (loadingRecords) {
          tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading attendance records…</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-5 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading attendance records…</p>`;
          return;
        }
        if (filteredRecords.length === 0) {
          tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">No attendance records match these filters.</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-5 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">No attendance records match these filters.</p>`;
          return;
        }

        mobileList.innerHTML = filteredRecords
          .map(function (r) {
            const p = attendanceProfiles.get(r.user_id);
            const checked = selectedRecordIds.has(r.id);
            return `
              <label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/45 p-2.5 transition-colors dark:border-[#262932] dark:bg-[#101115]/60">
                <input
                  type="checkbox"
                  data-rid="${DW.escapeHtml(r.id)}"
                  ${checked ? 'checked' : ''}
                  aria-label="Select attendance record for ${DW.escapeHtml(r.study_date)}"
                  class="dw-att-rec-cb mt-0.5 h-4 w-4 shrink-0 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
                />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <p class="truncate text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                      ${DW.escapeHtml((p && (p.full_name || p.username || p.email)) || 'Member')}
                    </p>
                    <span class="shrink-0 rounded-md bg-[#FDF0E7] px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                      ${DW.escapeHtml(r.study_date)}
                    </span>
                  </div>
                  <p class="mt-0.5 truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                    ${DW.escapeHtml((p && (p.email || p.username)) || r.user_id)}
                  </p>
                  <div class="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span class="truncate font-medium text-[#542407] dark:text-[#F4F5F7]">
                      ${DW.escapeHtml(r.chapter_reference || '—')}
                    </span>
                    <span class="shrink-0 tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                      ${DW.escapeHtml(DW.formatShortDate(r.created_at))}
                    </span>
                  </div>
                </div>
              </label>
            `;
          })
          .join('');

        tbody.innerHTML = filteredRecords
          .map(function (r) {
            const p = attendanceProfiles.get(r.user_id);
            const checked = selectedRecordIds.has(r.id);
            return `
              <tr class="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]">
                <td class="px-4 py-3">
                  <input
                    type="checkbox"
                    data-rid="${DW.escapeHtml(r.id)}"
                    ${checked ? 'checked' : ''}
                    aria-label="Select attendance record for ${DW.escapeHtml(r.study_date)}"
                    class="dw-att-rec-cb h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
                  />
                </td>
                <td class="px-4 py-3">
                  <p class="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                    ${DW.escapeHtml((p && (p.full_name || p.username || p.email)) || 'Member')}
                  </p>
                  <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                    ${DW.escapeHtml((p && (p.email || p.username)) || r.user_id)}
                  </p>
                </td>
                <td class="px-4 py-3 font-mono text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">
                  ${DW.escapeHtml(r.study_date)}
                </td>
                <td class="px-4 py-3 font-medium text-[#542407] dark:text-[#F4F5F7]">
                  ${DW.escapeHtml(r.chapter_reference || '—')}
                </td>
                <td class="px-4 py-3 text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                  ${DW.escapeHtml(DW.formatShortDate(r.created_at))}
                </td>
              </tr>
            `;
          })
          .join('');

        container.querySelectorAll('.dw-att-rec-cb').forEach(function (cb) {
          cb.addEventListener('change', function (e) {
            const rid = cb.getAttribute('data-rid');
            if (e.target.checked) selectedRecordIds.add(rid);
            else selectedRecordIds.delete(rid);
            renderRecordsTable();
          });
        });
      }

      async function loadRecords(overrideDate) {
        const token = ++loadToken;
        const activeDate = overrideDate !== undefined ? overrideDate : dateFilter;
        loadedDate = activeDate;
        loadingRecords = true;
        renderDailyBreakdown();
        renderRecordsTable();

        try {
          const results = await Promise.all([
            DW.adminFetch('list_attendance', { study_date: activeDate || null }),
            DW.adminFetch('list_users'),
            DW.sb.from('profiles').select('id,full_name,username'),
          ]);

          if (!alive || token !== loadToken) return;

          const attData = results[0];
          const usersRes = results[1];
          const profilesRes = results[2];

          if (profilesRes.error) throw profilesRes.error;

          const records = (attData && attData.records) || [];
          const users = (usersRes && usersRes.users) || [];
          const profilesList = profilesRes.data || [];

          const profileById = new Map(profilesList.map(function (p) { return [p.id, p]; }));
          const emails = new Map(users.map(function (u) { return [u.id, u.email || '']; }));

          const mergedMembers = [];
          const seenMemberIds = new Set();
          users.forEach(function (u) {
            if (!u.id || seenMemberIds.has(u.id)) return;
            seenMemberIds.add(u.id);
            const p = profileById.get(u.id) || {};
            mergedMembers.push({
              id: u.id,
              full_name: p.full_name || '',
              username: p.username || '',
              email: u.email || '',
            });
          });
          profilesList.forEach(function (p) {
            if (!p.id || seenMemberIds.has(p.id)) return;
            seenMemberIds.add(p.id);
            mergedMembers.push({
              id: p.id,
              full_name: p.full_name || '',
              username: p.username || '',
              email: emails.get(p.id) || '',
            });
          });

          const profileMap = new Map();
          mergedMembers.forEach(function (m) {
            profileMap.set(m.id, m);
          });
          records.forEach(function (r) {
            if (r.user_id && !profileMap.has(r.user_id)) {
              profileMap.set(r.user_id, {
                id: r.user_id,
                full_name: '',
                username: '',
                email: emails.get(r.user_id) || '',
              });
            }
          });

          const validIds = new Set(records.map(function (r) { return r.id; }));
          allMembers = mergedMembers;
          attendanceRows = records;
          attendanceProfiles = profileMap;
          selectedRecordIds = new Set([...selectedRecordIds].filter(function (id) { return validIds.has(id); }));

          if (attData && attData.truncated) {
            ctx.onNotice(
              'Showing the most recent 20,000 records. Choose a month and day to narrow the list.',
              true
            );
          }
        } catch (err) {
          if (alive && token === loadToken) {
            ctx.onNotice(
              `Attendance records could not be loaded: ${err instanceof Error ? err.message : 'Error'}`,
              true
            );
          }
        } finally {
          if (alive && token === loadToken) {
            loadingRecords = false;
            renderDailyBreakdown();
            renderRecordsTable();
          }
        }
      }

      function requireDate() {
        if (!dateFilter) throw new Error('Select a month and day first.');
        return dateFilter;
      }

      function handleDeleteSelected() {
        const ids = [...selectedRecordIds];
        if (!ids.length) return;
        ctx.onAskConfirm({
          title: 'Delete selected attendance?',
          message: `You are about to permanently delete ${ids.length} attendance record(s). This cannot be undone.`,
          acceptLabel: 'Delete selected',
          onConfirm: async function () {
            let deleted = 0;
            for (let i = 0; i < ids.length; i += 1000) {
              const result = await DW.adminFetch('delete_attendance', {
                record_ids: ids.slice(i, i + 1000),
              });
              deleted += (result && result.deleted) || 0;
            }
            selectedRecordIds = new Set();
            ctx.onNotice(`${deleted} attendance record(s) deleted.`);
            await loadRecords();
          },
        });
      }

      async function handleMarkPresent(member, btn) {
        if (!loadedDate || !member || !member.id) return;
        const plan = typeof DW.studyPlanForDate === 'function' ? DW.studyPlanForDate(loadedDate) : null;
        const chapterRef = (plan && plan.chapter) || '';
        const originalHtml = btn ? btn.innerHTML : '';
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = '<span>Saving…</span>';
        }
        try {
          const { data: existing, error: checkErr } = await DW.sb
            .from('attendance')
            .select('id')
            .eq('user_id', member.id)
            .eq('study_date', loadedDate)
            .limit(1);
          if (checkErr) throw checkErr;
          if (existing && existing.length > 0) {
            ctx.onNotice(`${memberDisplayName(member)} is already marked present for ${loadedDate}.`);
            await loadRecords(loadedDate);
            return;
          }

          const { error } = await DW.sb.from('attendance').insert({
            user_id: member.id,
            study_date: loadedDate,
            chapter_reference: chapterRef,
          });
          if (error) {
            if (String(error.code || '') === '23505') {
              ctx.onNotice(`${memberDisplayName(member)} is already marked present for ${loadedDate}.`);
              await loadRecords(loadedDate);
              return;
            }
            const msg = `${error.code || ''} ${error.message || ''}`;
            if (/42501|permission denied|row-level security/i.test(msg)) {
              ctx.onNotice(
                'Database policy blocked marking attendance directly. Add an admin INSERT policy on public.attendance in Supabase to enable manual attendance marking.',
                true
              );
              return;
            }
            throw error;
          }
          ctx.onNotice(`Marked ${memberDisplayName(member)} present for ${loadedDate}.`);
          await loadRecords(loadedDate);
        } catch (err) {
          ctx.onNotice(
            `Could not mark attendance: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        } finally {
          if (alive && btn && document.body.contains(btn)) {
            btn.disabled = false;
            btn.innerHTML = originalHtml;
            DW.renderIcons();
          }
        }
      }

      function handleExportCsv() {
        const filteredRecords = getFilteredRecords();
        if (!filteredRecords.length) {
          ctx.onNotice('No attendance records to export for the current filter.', true);
          return;
        }
        const headers = ['Member Name', 'Username', 'Email', 'User ID', 'Study Date', 'Chapter', 'Recorded'];
        const rows = filteredRecords.map(function (r) {
          const p = attendanceProfiles.get(r.user_id) || {};
          return [
            p.full_name || '',
            p.username || '',
            p.email || '',
            r.user_id || '',
            r.study_date || '',
            r.chapter_reference || '',
            r.created_at || '',
          ];
        });
        const suffix = loadedDate || 'all-dates';
        DW.downloadCsv(`attendance-${suffix}.csv`, headers, rows);
        ctx.onNotice(`Exported ${filteredRecords.length} attendance record(s).`);
      }

      function handleDeleteAllForDate() {
        let studyDate = '';
        try {
          studyDate = requireDate();
        } catch (err) {
          ctx.onNotice(err instanceof Error ? err.message : 'Select a month and day.', true);
          return;
        }
        ctx.onAskConfirm({
          title: 'Delete all attendance for this date?',
          message: `Permanently delete every member attendance record for ${studyDate}? This affects each affected member's streak and history. This cannot be undone.`,
          acceptLabel: 'Delete all for date',
          onConfirm: async function () {
            const result = await DW.adminFetch('delete_attendance_by_date', {
              study_date: studyDate,
            });
            selectedRecordIds = new Set();
            ctx.onNotice(`${(result && result.deleted) || 0} attendance record(s) deleted for ${studyDate}.`);
            await loadRecords();
          },
        });
      }

      container.innerHTML = `
        <div class="space-y-4 sm:space-y-6">
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex items-start justify-between gap-2.5 border-b border-[#F1E7DF] pb-3 dark:border-[#23262F] sm:flex-wrap sm:gap-4 sm:pb-4">
              <div class="min-w-0">
                <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">Manage attendance records</h2>
                <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:mt-1 sm:text-sm">
                  Select a ${DW.PLAN_YEAR} month and day to automatically review who marked attendance, who missed it, and manage existing records.
                </p>
              </div>
              <span id="dw-att-records-shown" class="shrink-0 text-[11px] font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF] sm:text-xs">0 shown</span>
            </div>

            <div class="mt-3 grid grid-cols-2 items-end gap-2.5 sm:mt-4 sm:grid-cols-6 sm:gap-3 lg:grid-cols-12">
              <label class="col-span-2 space-y-1 sm:col-span-6 sm:space-y-1.5 lg:col-span-5">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Search member</span>
                <div class="relative">
                  ${DW.icon('search', 'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]')}
                  <input type="search" id="dw-att-rec-search" placeholder="Name, username or email" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm" />
                </div>
              </label>

              <label class="col-span-1 space-y-1 sm:col-span-3 sm:space-y-1.5 lg:col-span-3">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Month (${DW.PLAN_YEAR})</span>
                <select id="dw-att-month" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm">
                  <option value="">All dates</option>
                  ${DW.MONTHS.map(function (m, idx) {
                    return `<option value="${idx + 1}">${DW.escapeHtml(m)}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="col-span-1 space-y-1 sm:col-span-2 sm:space-y-1.5 lg:col-span-2">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Day</span>
                <select id="dw-att-day" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm"></select>
              </label>

              <div class="col-span-2 sm:col-span-1 lg:col-span-2">
                <button type="button" id="dw-att-clear" class="inline-flex h-9 w-full items-center justify-center rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10">Clear</button>
              </div>
            </div>
          </section>

          <section id="dw-att-breakdown" class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6"></section>

          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="border-b border-[#F1E7DF] pb-3 dark:border-[#23262F] sm:pb-4">
              <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">Existing attendance records</h3>
              <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:mt-1 sm:text-sm">
                Delete individual records, selected records, or every attendance record for the chosen date.
              </p>
            </div>

            <div class="mt-3 flex flex-col gap-2.5 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115] sm:mt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3">
              <div class="flex items-center justify-between gap-2 sm:flex-wrap sm:justify-start sm:gap-4">
                <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                  <input type="checkbox" id="dw-att-records-all" class="h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                  <span>Select all shown</span>
                </label>
                <span id="dw-att-records-selected" class="text-[11px] font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF] sm:text-xs">0 selected</span>
              </div>
              <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <button type="button" id="dw-att-export-csv" class="col-span-2 inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-[11px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-9 sm:px-3.5 sm:text-xs">
                  ${DW.icon('download', 'h-3.5 w-3.5 shrink-0')}
                  <span>Export CSV</span>
                </button>
                <button type="button" id="dw-att-del-selected" disabled class="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] sm:h-9 sm:px-3.5 sm:text-xs">
                  ${DW.icon('trash-2', 'h-3.5 w-3.5 shrink-0')}
                  <span>Delete selected</span>
                </button>
                <button type="button" id="dw-att-del-date" class="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-2.5 text-[11px] font-semibold text-white hover:bg-[#991B1B] disabled:opacity-45 dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] sm:h-9 sm:px-3.5 sm:text-xs">
                  ${DW.icon('trash-2', 'h-3.5 w-3.5 shrink-0')}
                  <span class="truncate sm:hidden">Delete all for date</span>
                  <span class="hidden sm:inline">Delete all for this date</span>
                </button>
              </div>
            </div>

            <p class="mt-2.5 text-[11px] text-[#B45309] dark:text-[#FCD34D] sm:mt-3 sm:text-xs">
              Deleting attendance is permanent. It changes affected members' streaks and attendance history, but does not delete their accounts.
            </p>

            <div id="dw-att-records-mobile" class="mt-3 space-y-2 sm:hidden"></div>

            <div class="mt-4 hidden overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932] sm:block">
              <table class="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr class="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                    <th class="w-12 px-4 py-3">Select</th>
                    <th class="px-4 py-3">Member</th>
                    <th class="px-4 py-3">Attendance date</th>
                    <th class="px-4 py-3">Chapter</th>
                    <th class="px-4 py-3">Recorded</th>
                  </tr>
                </thead>
                <tbody id="dw-att-records-tbody" class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]"></tbody>
              </table>
            </div>
          </section>
        </div>
      `;
      DW.renderIcons();
      syncDateSelects();

      document.getElementById('dw-att-rec-search').addEventListener('input', function (e) {
        recordSearch = e.target.value;
        renderDailyBreakdown();
        renderRecordsTable();
      });

      document.getElementById('dw-att-month').addEventListener('change', function (e) {
        const val = e.target.value;
        if (!val) {
          dateFilter = '';
          syncDateSelects();
          loadRecords('');
          return;
        }
        const nextMonth = Number(val);
        const cur = dateFilter ? DW.studyPlanForDate(dateFilter) : null;
        const maxDay = DW.daysInPlanMonth(nextMonth);
        const clampedDay = Math.min(cur ? cur.d : 1, maxDay);
        dateFilter = `${DW.PLAN_YEAR}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
        syncDateSelects();
        loadRecords(dateFilter);
      });

      document.getElementById('dw-att-day').addEventListener('change', function (e) {
        const nextDay = Number(e.target.value);
        if (!nextDay) return;
        const cur = dateFilter ? DW.studyPlanForDate(dateFilter) : null;
        const month = cur ? cur.mi + 1 : 1;
        const clampedDay = Math.min(nextDay, DW.daysInPlanMonth(month));
        dateFilter = `${DW.PLAN_YEAR}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
        syncDateSelects();
        loadRecords(dateFilter);
      });

      document.getElementById('dw-att-clear').addEventListener('click', function () {
        recordSearch = '';
        dateFilter = '';
        document.getElementById('dw-att-rec-search').value = '';
        syncDateSelects();
        loadRecords('');
      });

      document.getElementById('dw-att-records-all').addEventListener('change', function (e) {
        const filtered = getFilteredRecords();
        if (e.target.checked) {
          filtered.forEach(function (r) { selectedRecordIds.add(r.id); });
        } else {
          filtered.forEach(function (r) { selectedRecordIds.delete(r.id); });
        }
        renderRecordsTable();
      });
      document.getElementById('dw-att-export-csv').addEventListener('click', handleExportCsv);
      document.getElementById('dw-att-del-selected').addEventListener('click', handleDeleteSelected);
      document.getElementById('dw-att-del-date').addEventListener('click', handleDeleteAllForDate);

      loadRecords();

      return {
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
