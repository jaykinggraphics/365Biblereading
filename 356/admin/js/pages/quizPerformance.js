(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.QuizPerformancePage = {
    mount: function (container, ctx) {
      let alive = true;
      let quizDate = ctx.getQuizDate() || `${DW.PLAN_YEAR}-01-01`;
      let summaries = [];
      let loading = false;
      let search = '';
      let statusFilter = '';
      let reviewUserId = null;
      let loadSeq = 0;

      function dateParts() {
        const m = quizDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
        const currentMonth = Number(m[2]) || 1;
        const currentDay = Number(m[3]) || 1;
        const daysCount = DW.daysInPlanMonth(currentMonth);
        const plan = DW.studyPlanForDate(quizDate);
        const assignedChapter = (plan && plan.chapter) || 'Genesis 1';
        return { currentMonth, currentDay, daysCount, assignedChapter };
      }

      function buildSummaries(rawRows) {
        const profileMap = DW.getCachedProfilesMap();
        const sortedRows = [...rawRows].sort(function (a, b) {
          if (a.created_at && b.created_at) {
            return String(a.created_at).localeCompare(String(b.created_at));
          }
          return 0;
        });

        const grouped = new Map();
        sortedRows.forEach(function (row) {
          const list = grouped.get(row.user_id) || [];
          list.push(row);
          grouped.set(row.user_id, list);
        });

        const list = Array.from(grouped.entries()).map(function (entry) {
          const userId = entry[0];
          const attempts = entry[1];
          const prof = profileMap.get(userId);
          const username = (prof && (prof.username || prof.full_name)) || 'Member';
          const fullName = prof && prof.full_name && prof.full_name !== username ? prof.full_name : '';
          return {
            userId: userId,
            username: username,
            fullName: fullName,
            attempts: attempts,
            initialAttempt: attempts[0],
            retakeAttempts: attempts.slice(1),
            latestAttempt: attempts[attempts.length - 1],
          };
        });

        list.sort(function (a, b) { return a.username.localeCompare(b.username); });
        return list;
      }

      function prefetchAdjacentDays(date) {
        const d = new Date(`${date}T00:00:00Z`);
        if (Number.isNaN(d.getTime())) return;
        [-1, 1].forEach(function (delta) {
          const adj = new Date(d.getTime());
          adj.setUTCDate(adj.getUTCDate() + delta);
          if (adj.getUTCFullYear() !== DW.PLAN_YEAR) return;
          const adjDate = adj.toISOString().slice(0, 10);
          if (!DW.getCachedDayAttempts(adjDate)) {
            DW.fetchDayQuizAttempts(adjDate).catch(function () {});
          }
        });
      }

      function getFiltered() {
        const q = search.trim().toLowerCase();
        return summaries.filter(function (item) {
          const matchesQuery =
            !q ||
            item.username.toLowerCase().includes(q) ||
            item.fullName.toLowerCase().includes(q);
          const matchesStatus =
            !statusFilter ||
            (statusFilter === 'passed' && item.latestAttempt.passed) ||
            (statusFilter === 'failed' && !item.latestAttempt.passed) ||
            (statusFilter === 'retaken' && item.retakeAttempts.length > 0);
          return matchesQuery && matchesStatus;
        });
      }

      function syncPlannerControls() {
        const { currentMonth, currentDay, daysCount, assignedChapter } = dateParts();
        const mSel = document.getElementById('dw-qperf-month');
        const dSel = document.getElementById('dw-qperf-day');
        const cSel = document.getElementById('dw-qperf-chapter');
        const prevBtn = document.getElementById('dw-qperf-date-prev');
        const nextBtn = document.getElementById('dw-qperf-date-next');

        if (mSel) mSel.value = String(currentMonth);
        if (dSel) {
          dSel.innerHTML = Array.from({ length: daysCount }, function (_, i) {
            return `<option value="${i + 1}" ${i + 1 === currentDay ? 'selected' : ''}>Day ${i + 1}</option>`;
          }).join('');
        }
        if (cSel) {
          cSel.innerHTML = `<option value="${DW.escapeHtml(assignedChapter)}">${DW.escapeHtml(assignedChapter)}</option>`;
        }
        if (prevBtn) prevBtn.disabled = quizDate === `${DW.PLAN_YEAR}-01-01`;
        if (nextBtn) nextBtn.disabled = quizDate === `${DW.PLAN_YEAR}-12-31`;
      }

      function renderBody() {
        if (!alive) return;
        const { currentMonth, currentDay, assignedChapter } = dateParts();
        const filtered = getFiltered();
        const passedCount = summaries.filter(function (s) { return s.latestAttempt.passed; }).length;
        const retakenMembersCount = summaries.filter(function (s) { return s.retakeAttempts.length > 0; }).length;

        const kpiAtt = document.getElementById('dw-qperf-kpi-attempted');
        const kpiPass = document.getElementById('dw-qperf-kpi-passed');
        const kpiRet = document.getElementById('dw-qperf-kpi-retaken');
        if (kpiAtt) kpiAtt.textContent = String(summaries.length);
        if (kpiPass) kpiPass.textContent = String(passedCount);
        if (kpiRet) kpiRet.textContent = String(retakenMembersCount);

        const countEl = document.getElementById('dw-qperf-count');
        const chapEl = document.getElementById('dw-qperf-chap-label');
        if (countEl) {
          countEl.innerHTML = `${filtered.length} ${filtered.length === 1 ? 'member' : 'members'} on <strong class="font-mono text-[#23150E] dark:text-[#F4F5F7]">${DW.escapeHtml(quizDate)}</strong>`;
        }
        if (chapEl) chapEl.textContent = assignedChapter;

        const tbody = document.getElementById('dw-qperf-tbody');
        const mobileEl = document.getElementById('dw-qperf-mobile');
        if (!tbody || !mobileEl) return;

        if (loading) {
          tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading quiz performance…</td></tr>`;
          mobileEl.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading quiz performance…</p>`;
          return;
        }
        if (filtered.length === 0) {
          const emptyMsg = `No members attempted the quiz for ${DW.MONTHS[currentMonth - 1]} Day ${currentDay}.`;
          tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(emptyMsg)}</td></tr>`;
          mobileEl.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">${DW.escapeHtml(emptyMsg)}</p>`;
          return;
        }

        mobileEl.innerHTML = filtered
          .map(function (item) {
            const hasRetake = item.retakeAttempts.length > 0;
            const retakeStatusHtml = hasRetake
              ? `<span class="text-[#8B3A0E] dark:text-[#FB923C]">Retaken (${item.retakeAttempts.length}×)</span>`
              : item.initialAttempt.passed
                ? `<span class="text-[#756358] dark:text-[#9CA3AF]">No retake needed</span>`
                : `<span class="text-[#B45309] dark:text-[#FCD34D]">Retake pending</span>`;

            const retakeScoresHtml = hasRetake
              ? `<div class="mt-2 space-y-1 border-t border-[#EFE5DD] pt-2 text-[11px] tabular-nums dark:border-[#23262F]">${item.retakeAttempts
                  .map(function (retake, rIdx) {
                    return `<div class="flex items-center justify-between gap-2"><span class="font-medium text-[#756358] dark:text-[#9CA3AF]">Retake ${rIdx + 1}</span><span><strong class="font-semibold text-[#23150E] dark:text-[#F4F5F7]">${retake.score}%</strong> <span class="text-[#756358] dark:text-[#9CA3AF]">(${retake.correct_answers}/${retake.total_questions})</span></span></div>`;
                  })
                  .join('')}</div>`
              : '';

            return `
              <article class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/65 p-3.5 dark:border-[#262932] dark:bg-[#101115]">
                <div class="flex items-start justify-between gap-2.5">
                  <div class="min-w-0">
                    <h3 class="truncate text-sm font-bold text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(item.username)}</h3>
                    ${item.fullName ? `<p class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(item.fullName)}</p>` : ''}
                  </div>
                  <span class="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${
                    item.latestAttempt.passed ? 'text-[#15803D] dark:text-[#6EE7B7]' : 'text-[#B45309] dark:text-[#FCD34D]'
                  }">
                    ${DW.icon(item.latestAttempt.passed ? 'check-circle-2' : 'rotate-ccw', 'h-3.5 w-3.5')}
                    <span>${item.latestAttempt.passed ? `PASSED (${item.latestAttempt.score}%)` : `RETAKE (${item.latestAttempt.score}%)`}</span>
                  </span>
                </div>

                <div class="mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-[#EFE5DD]/80 bg-white px-2.5 py-2 text-xs dark:border-[#23262F] dark:bg-[#16181D]">
                  <div>
                    <p class="text-[10px] font-medium text-[#756358] dark:text-[#9CA3AF]">First score</p>
                    <p class="mt-0.5 font-semibold tabular-nums text-[#23150E] dark:text-[#F4F5F7]">
                      ${item.initialAttempt.score}% <span class="font-normal text-[#756358] dark:text-[#9CA3AF]">(${item.initialAttempt.correct_answers}/${item.initialAttempt.total_questions})</span>
                    </p>
                  </div>
                  <div>
                    <p class="text-[10px] font-medium text-[#756358] dark:text-[#9CA3AF]">Retake status</p>
                    <p class="mt-0.5 text-[11px] font-semibold">${retakeStatusHtml}</p>
                  </div>
                </div>

                ${retakeScoresHtml}

                <div class="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" data-action="view" data-uid="${DW.escapeHtml(item.userId)}" class="dw-qperf-action inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]">
                    ${DW.icon('eye', 'h-3.5 w-3.5')}
                    <span>View</span>
                  </button>
                  <button type="button" data-action="delete" data-uid="${DW.escapeHtml(item.userId)}" class="dw-qperf-action inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20">
                    ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            `;
          })
          .join('');

        tbody.innerHTML = filtered
          .map(function (item) {
            const hasRetake = item.retakeAttempts.length > 0;
            const retakeStatusHtml = hasRetake
              ? `<span class="text-[#8B3A0E] dark:text-[#FB923C]">Retaken (${item.retakeAttempts.length}×)</span>`
              : item.initialAttempt.passed
                ? `<span class="text-[#756358] dark:text-[#9CA3AF]">No retake needed</span>`
                : `<span class="text-[#B45309] dark:text-[#FCD34D]">Retake pending</span>`;

            const retakeScoresHtml = hasRetake
              ? `<div class="space-y-1">${item.retakeAttempts
                  .map(function (retake, rIdx) {
                    return `<div><span class="font-medium text-[#756358] dark:text-[#9CA3AF]">Retake ${rIdx + 1}:</span> <span class="font-semibold text-[#23150E] dark:text-[#F4F5F7]">${retake.score}%</span> <span class="text-[#756358] dark:text-[#9CA3AF]">(${retake.correct_answers}/${retake.total_questions})</span></div>`;
                  })
                  .join('')}</div>`
              : `<span class="text-[#756358] dark:text-[#9CA3AF]">—</span>`;

            return `
              <tr class="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]">
                <td class="px-4 py-3">
                  <p class="font-semibold text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(item.username)}</p>
                  ${item.fullName ? `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(item.fullName)}</p>` : ''}
                </td>
                <td class="px-4 py-3 tabular-nums">
                  <span class="font-semibold text-[#23150E] dark:text-[#F4F5F7]">${item.initialAttempt.score}%</span>
                  <span class="text-xs text-[#756358] dark:text-[#9CA3AF]">(${item.initialAttempt.correct_answers}/${item.initialAttempt.total_questions})</span>
                </td>
                <td class="px-4 py-3 text-xs font-semibold">${retakeStatusHtml}</td>
                <td class="px-4 py-3 text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">${retakeScoresHtml}</td>
                <td class="px-4 py-3">
                  <span class="inline-flex items-center gap-1 text-xs font-semibold ${
                    item.latestAttempt.passed ? 'text-[#15803D] dark:text-[#6EE7B7]' : 'text-[#B45309] dark:text-[#FCD34D]'
                  }">
                    ${DW.icon(item.latestAttempt.passed ? 'check-circle-2' : 'rotate-ccw', 'h-3.5 w-3.5')}
                    <span>${item.latestAttempt.passed ? `PASSED (${item.latestAttempt.score}%)` : `RETAKE (${item.latestAttempt.score}%)`}</span>
                  </span>
                </td>
                <td class="px-4 py-3">
                  <div class="flex items-center justify-end gap-2">
                    <button type="button" data-action="view" data-uid="${DW.escapeHtml(item.userId)}" class="dw-qperf-action inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]">
                      ${DW.icon('eye', 'h-3.5 w-3.5')}
                      <span>View</span>
                    </button>
                    <button type="button" data-action="delete" data-uid="${DW.escapeHtml(item.userId)}" class="dw-qperf-action inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20">
                      ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                      <span>Delete</span>
                    </button>
                  </div>
                </td>
              </tr>
            `;
          })
          .join('');
        DW.renderIcons();

        container.querySelectorAll('.dw-qperf-action').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const action = btn.getAttribute('data-action');
            const uid = btn.getAttribute('data-uid');
            const item = summaries.find(function (s) { return s.userId === uid; });
            if (!item) return;
            if (action === 'view') openReviewModal(item);
            else if (action === 'delete') handleDeleteMemberDay(item);
          });
        });
      }

      async function deleteAttemptIds(ids) {
        const validIds = ids.filter(Boolean);
        if (!validIds.length) throw new Error('No attempt ID found to delete.');
        const { data, error } = await DW.sb
          .from('quiz_attempts')
          .delete()
          .in('id', validIds)
          .select('id');
        if (error) {
          const msg = `${error.code || ''} ${error.message || ''}`;
          if (/42501|permission denied|row-level security/i.test(msg)) {
            DW.Modals.openQuizDeletePolicyModal();
            return false;
          }
          throw error;
        }
        if (!data || data.length === 0) {
          DW.Modals.openQuizDeletePolicyModal();
          return false;
        }
        return true;
      }

      function openReviewModal(item) {
        reviewUserId = item.userId;
        const { assignedChapter } = dateParts();
        DW.Modals.openQuizAttemptDetailModal({
          username: item.username,
          fullName: item.fullName,
          studyDate: quizDate,
          chapterReference: assignedChapter,
          attempts: item.attempts,
          onDeleteAttempt: function (attempt, label) {
            handleDeleteSingleAttempt(item, attempt, label);
          },
        });
      }

      function handleDeleteMemberDay(item) {
        const count = item.attempts.length;
        ctx.onAskConfirm({
          title: count === 1 ? 'Delete quiz attempt?' : 'Delete quiz attempts?',
          message: `This permanently removes ${
            count === 1 ? 'the quiz attempt' : `all ${count} quiz attempts`
          } for ${item.username} on ${quizDate}.`,
          acceptLabel: 'Delete',
          tone: 'danger',
          onConfirm: async function () {
            const deleted = await deleteAttemptIds(item.attempts.map(function (a) { return a.id; }));
            if (!deleted) return;
            DW.invalidateDayAttempts(quizDate);
            if (reviewUserId === item.userId) reviewUserId = null;
            ctx.onNotice(count === 1 ? 'Quiz attempt deleted.' : `${count} quiz attempts deleted.`);
            await loadDayPerformance(quizDate, true);
          },
        });
      }

      function handleDeleteSingleAttempt(item, attempt, label) {
        ctx.onAskConfirm({
          title: `Delete ${label.toLowerCase()}?`,
          message: `This permanently removes ${label.toLowerCase()} (${attempt.score}%) for ${item.username} on ${quizDate}.`,
          acceptLabel: 'Delete',
          tone: 'danger',
          onConfirm: async function () {
            const deleted = await deleteAttemptIds([attempt.id]);
            if (!deleted) return;
            DW.invalidateDayAttempts(quizDate);
            ctx.onNotice(`${label} deleted.`);
            await loadDayPerformance(quizDate, true);
          },
        });
      }

      async function loadDayPerformance(date, force) {
        const seq = ++loadSeq;
        const cachedRows = DW.getCachedDayAttempts(date);
        if (cachedRows && !force) {
          summaries = buildSummaries(cachedRows);
        }
        loading = !cachedRows || Boolean(force);
        renderBody();

        try {
          const results = await Promise.all([
            DW.fetchDayQuizAttempts(date),
            DW.ensureProfilesWarm(false),
          ]);
          if (loadSeq !== seq || !alive) return;

          const rawRows = results[0];
          const userIds = rawRows.map(function (x) { return x.user_id; }).filter(Boolean);
          await DW.ensureMissingProfiles(userIds);
          if (loadSeq !== seq || !alive) return;

          summaries = buildSummaries(rawRows);
          prefetchAdjacentDays(date);
        } catch (err) {
          if (loadSeq !== seq || !alive) return;
          ctx.onNotice(
            `Quiz performance could not load: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        } finally {
          if (loadSeq === seq && alive) {
            loading = false;
            renderBody();
          }
        }
      }

      function selectDate(nextDate) {
        quizDate = nextDate;
        ctx.onSelectDate(nextDate);
        syncPlannerControls();
        loadDayPerformance(nextDate, false);
      }

      const { currentMonth, currentDay, daysCount, assignedChapter } = dateParts();

      container.innerHTML = `
        <div class="space-y-4 sm:space-y-5">
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5 lg:p-6">
            <div class="border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:pb-5">
              <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                Bible quiz performance by day
              </h2>
              <p class="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
                Select a month and day to review every member who attempted the quiz, their initial score, and any retake scores.
              </p>
            </div>

            <div class="mt-4 grid grid-cols-[1.25fr_0.9fr_1.15fr] gap-2 sm:mt-5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Choose month</span>
                <select id="dw-qperf-month" class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:pl-3 sm:text-sm">
                  ${DW.MONTHS.map(function (m, idx) {
                    return `<option value="${idx + 1}" ${idx + 1 === currentMonth ? 'selected' : ''}>${DW.escapeHtml(m)}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Choose day</span>
                <select id="dw-qperf-day" class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-2 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:pl-3 sm:text-sm">
                  ${Array.from({ length: daysCount }, function (_, i) {
                    return `<option value="${i + 1}" ${i + 1 === currentDay ? 'selected' : ''}>Day ${i + 1}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Assigned chapter</span>
                <select id="dw-qperf-chapter" disabled class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#F3ECE7] px-2.5 text-xs font-semibold text-[#542407] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] sm:h-10 sm:px-3 sm:text-sm">
                  <option value="${DW.escapeHtml(assignedChapter)}">${DW.escapeHtml(assignedChapter)}</option>
                </select>
              </label>

              <div class="col-span-3 flex items-center justify-between gap-2 pt-0.5 sm:col-span-1 sm:items-end sm:pt-0">
                <button type="button" id="dw-qperf-date-prev" class="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:flex-1 sm:gap-1.5 sm:px-3">
                  ${DW.icon('chevron-left', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                  <span class="sm:hidden">Prev</span>
                  <span class="hidden sm:inline">Previous</span>
                </button>
                <button type="button" id="dw-qperf-date-next" class="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:flex-1 sm:gap-1.5 sm:px-3">
                  <span>Next</span>
                  ${DW.icon('chevron-right', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                </button>
              </div>
            </div>

            <div class="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:gap-4">
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-2.5 dark:border-[#262932] dark:bg-[#101115] sm:p-4">
                <div class="flex items-center justify-between gap-1">
                  <span class="truncate text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">Attempted</span>
                  ${DW.icon('users', 'hidden h-4 w-4 shrink-0 text-[#E86324] dark:text-[#FB923C] sm:block')}
                </div>
                <p id="dw-qperf-kpi-attempted" class="mt-1 font-display text-lg font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1.5 sm:text-2xl">0</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-2.5 dark:border-[#262932] dark:bg-[#101115] sm:p-4">
                <div class="flex items-center justify-between gap-1">
                  <span class="truncate text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">Passed</span>
                  ${DW.icon('trophy', 'hidden h-4 w-4 shrink-0 text-[#15803D] dark:text-[#6EE7B7] sm:block')}
                </div>
                <p id="dw-qperf-kpi-passed" class="mt-1 font-display text-lg font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1.5 sm:text-2xl">0</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-2.5 dark:border-[#262932] dark:bg-[#101115] sm:p-4">
                <div class="flex items-center justify-between gap-1">
                  <span class="truncate text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">Retaken</span>
                  ${DW.icon('rotate-ccw', 'hidden h-4 w-4 shrink-0 text-[#B45309] dark:text-[#FCD34D] sm:block')}
                </div>
                <p id="dw-qperf-kpi-retaken" class="mt-1 font-display text-lg font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1.5 sm:text-2xl">0</p>
              </div>
            </div>

            <div class="mt-4 grid grid-cols-1 gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-3">
              <label class="space-y-1.5">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Search username</span>
                <div class="relative">
                  ${DW.icon('search', 'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]')}
                  <input type="search" id="dw-qperf-search" placeholder="Search by username or name…" class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:text-sm" />
                </div>
              </label>

              <label class="min-w-0 space-y-1.5">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Filter by result</span>
                <select id="dw-qperf-status" class="h-10 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:text-sm">
                  <option value="">All attempts</option>
                  <option value="passed">Passed</option>
                  <option value="failed">Retake needed</option>
                  <option value="retaken">Retaken (multiple attempts)</option>
                </select>
              </label>
            </div>

            <div class="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
              <span id="dw-qperf-count"></span>
              <div class="flex items-center gap-2.5">
                <span id="dw-qperf-chap-label" class="shrink-0"></span>
                <button
                  type="button"
                  id="dw-qperf-export"
                  class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                >
                  ${DW.icon('download', 'h-3.5 w-3.5 shrink-0')}
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div id="dw-qperf-mobile" class="mt-3 space-y-2.5 sm:hidden"></div>

            <div class="mt-3 hidden overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932] sm:block">
              <table class="w-full min-w-[840px] border-collapse text-left text-sm">
                <thead>
                  <tr class="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                    <th class="px-4 py-3">Username</th>
                    <th class="px-4 py-3">First score</th>
                    <th class="px-4 py-3">Retake status</th>
                    <th class="px-4 py-3">Retake scores</th>
                    <th class="px-4 py-3">Final status</th>
                    <th class="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody id="dw-qperf-tbody" class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]"></tbody>
              </table>
            </div>
          </section>
        </div>
      `;
      DW.renderIcons();

      document.getElementById('dw-qperf-month').addEventListener('change', function (e) {
        const newMonth = Number(e.target.value);
        const { currentDay: curDay } = dateParts();
        const clampedDay = Math.min(DW.daysInPlanMonth(newMonth), Math.max(1, curDay));
        selectDate(`${DW.PLAN_YEAR}-${String(newMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`);
      });
      document.getElementById('dw-qperf-day').addEventListener('change', function (e) {
        const newDay = Number(e.target.value);
        const { currentMonth: curMonth } = dateParts();
        selectDate(`${DW.PLAN_YEAR}-${String(curMonth).padStart(2, '0')}-${String(newDay).padStart(2, '0')}`);
      });

      function stepDay(delta) {
        const d = new Date(`${quizDate}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + delta);
        if (d.getUTCFullYear() === DW.PLAN_YEAR) {
          selectDate(d.toISOString().slice(0, 10));
        }
      }

      document.getElementById('dw-qperf-date-prev').addEventListener('click', function () { stepDay(-1); });
      document.getElementById('dw-qperf-date-next').addEventListener('click', function () { stepDay(1); });

      document.getElementById('dw-qperf-search').addEventListener('input', function (e) {
        search = e.target.value;
        renderBody();
      });
      document.getElementById('dw-qperf-status').addEventListener('change', function (e) {
        statusFilter = e.target.value;
        renderBody();
      });
      document.getElementById('dw-qperf-export').addEventListener('click', function () {
        const filtered = getFiltered();
        if (!filtered.length) {
          ctx.onNotice('No quiz performance records to export for this day and filter.', true);
          return;
        }
        const { assignedChapter } = dateParts();
        const headers = [
          'Date',
          'Chapter',
          'Username',
          'Full Name',
          'First Score %',
          'First Correct',
          'Total Questions',
          'Retakes Count',
          'Latest Score %',
          'Final Status',
        ];
        const rows = filtered.map(function (item) {
          return [
            quizDate,
            assignedChapter,
            item.username || '',
            item.fullName || '',
            item.initialAttempt.score,
            item.initialAttempt.correct_answers,
            item.initialAttempt.total_questions,
            item.retakeAttempts.length,
            item.latestAttempt.score,
            item.latestAttempt.passed ? 'Passed' : 'Retake needed',
          ];
        });
        DW.downloadCsv(`quiz-performance-${quizDate}.csv`, headers, rows);
        ctx.onNotice(`Exported ${filtered.length} quiz performance row(s) for ${quizDate}.`);
      });

      syncPlannerControls();
      loadDayPerformance(quizDate, false);

      return {
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
