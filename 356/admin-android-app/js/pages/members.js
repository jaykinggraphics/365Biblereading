(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.MembersPage = {
    mount: function (container, ctx) {
      let alive = true;
      let members = [];
      let loading = false;
      let loadError = '';
      let search = '';

      let selectedMember = null;
      let formFullName = '';
      let formUsername = '';
      let formEmail = '';
      let saving = false;

      let selectedDate = DW.todayPlanChapter().date;
      let activityLoading = false;
      let activityError = '';
      let memberActivity = null;
      let activityToken = 0;

      function getFiltered() {
        const q = search.trim().toLowerCase();
        return members.filter(function (x) {
          return [x.user.email, x.profile.full_name, x.profile.username]
            .join(' ')
            .toLowerCase()
            .includes(q);
        });
      }

      function toLagosIsoDate(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: DW.PLAN_TIME_ZONE,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(d);
      }

      function matchesPlanChapter(ref, chapter) {
        const a = String(ref || '').trim().toLowerCase();
        const b = String(chapter || '').trim().toLowerCase();
        if (!a || !b) return false;
        return a === b || a.startsWith(b + ':') || a.startsWith(b + ' ');
      }

      function countUnlockedDays() {
        const today = DW.adminLagosToday();
        if (today < '2027-01-01') return 0;
        const endStr = today > '2027-12-31' ? '2027-12-31' : today;
        const parts = endStr.split('-').map(Number);
        const startMs = Date.UTC(DW.PLAN_YEAR, 0, 1);
        const endMs = Date.UTC(parts[0], parts[1] - 1, parts[2]);
        return Math.floor((endMs - startMs) / 86400000) + 1;
      }

      async function fetchMemberAttendance(uid) {
        const direct = await DW.sb
          .from('attendance')
          .select('id,study_date,chapter_reference,created_at')
          .eq('user_id', uid)
          .order('study_date', { ascending: false });
        if (!direct.error) return direct.data || [];

        const viaFn = await DW.adminFetch('list_attendance', { study_date: null });
        const all = (viaFn && viaFn.records) || [];
        return all
          .filter(function (r) { return r.user_id === uid; })
          .sort(function (a, b) { return String(b.study_date || '').localeCompare(String(a.study_date || '')); });
      }

      async function loadMemberActivity(uid) {
        const token = ++activityToken;
        activityLoading = true;
        activityError = '';
        memberActivity = null;
        renderMemberModal();

        try {
          const results = await Promise.all([
            fetchMemberAttendance(uid),
            DW.sb
              .from('quiz_attempts')
              .select(DW.QUIZ_ATTEMPT_SUMMARY_COLUMNS)
              .eq('user_id', uid)
              .order('created_at', { ascending: true }),
            DW.sb
              .from('daily_verse_comments')
              .select('id,content,verse_date,verse_reference,created_at')
              .eq('user_id', uid)
              .order('created_at', { ascending: false })
              .limit(400),
            DW.sb
              .from('reflections')
              .select('id,content,chapter_reference,is_public,created_at')
              .eq('user_id', uid)
              .order('created_at', { ascending: false })
              .limit(400),
          ]);

          if (!alive || token !== activityToken) return;

          const attendanceList = results[0] || [];
          const quizzesRes = results[1];
          const commentsRes = results[2];
          const reflectionsRes = results[3];

          if (quizzesRes.error) throw quizzesRes.error;
          if (commentsRes.error) throw commentsRes.error;
          if (reflectionsRes.error) throw reflectionsRes.error;

          const quizzesList = quizzesRes.data || [];
          const commentsList = commentsRes.data || [];
          const reflectionsList = reflectionsRes.data || [];

          const attendanceMap = new Map();
          attendanceList.forEach(function (a) {
            if (a.study_date && !attendanceMap.has(a.study_date)) {
              attendanceMap.set(a.study_date, a);
            }
          });

          const quizzesByDate = new Map();
          quizzesList.forEach(function (q) {
            const arr = quizzesByDate.get(q.study_date) || [];
            arr.push(q);
            quizzesByDate.set(q.study_date, arr);
          });

          const commentsByDate = new Map();
          commentsList.forEach(function (c) {
            const arr = commentsByDate.get(c.verse_date) || [];
            arr.push(c);
            commentsByDate.set(c.verse_date, arr);
          });

          const today = DW.adminLagosToday();
          const unlockedTotal = countUnlockedDays();
          let markedUnlocked = 0;
          attendanceMap.forEach(function (_val, dateStr) {
            if (dateStr >= '2027-01-01' && dateStr <= today && dateStr <= '2027-12-31') {
              markedUnlocked++;
            }
          });

          memberActivity = {
            attendanceMap: attendanceMap,
            quizzesByDate: quizzesByDate,
            commentsByDate: commentsByDate,
            reflections: reflectionsList,
            markedCount: attendanceMap.size,
            missedCount: Math.max(0, unlockedTotal - markedUnlocked),
            quizDaysCount: quizzesByDate.size,
            commentsCount: commentsList.length,
            reflectionsCount: reflectionsList.length,
          };
        } catch (err) {
          if (!alive || token !== activityToken) return;
          activityError = err instanceof Error ? err.message : 'Unable to load member activity.';
        } finally {
          if (alive && token === activityToken) {
            activityLoading = false;
            renderMemberModal();
          }
        }
      }

      function closeMemberModal() {
        selectedMember = null;
        memberActivity = null;
        activityLoading = false;
        activityError = '';
        activityToken++;
        renderMemberModal();
      }

      function openMemberModal(memberItem) {
        selectedMember = memberItem;
        formFullName = memberItem.profile.full_name || '';
        formUsername = memberItem.profile.username || '';
        formEmail = memberItem.user.email || '';
        selectedDate = DW.todayPlanChapter().date;
        loadMemberActivity(memberItem.user.id);
      }

      function renderDayBreakdownSection() {
        if (activityLoading) {
          return `<p class="py-5 text-center text-xs text-[#756358] dark:text-[#9CA3AF]">Loading member attendance, quizzes, comments, and community activity…</p>`;
        }
        if (activityError) {
          return `<p class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#B91C1C] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">${DW.escapeHtml(activityError)}</p>`;
        }
        if (!memberActivity) return '';

        const plan = DW.studyPlanForDate(selectedDate) || {
          mi: 0,
          d: 1,
          studyDate: '2027-01-01',
          dayNumber: 1,
          chapter: 'Genesis 1',
        };
        const currentMonth = plan.mi + 1;
        const currentDay = plan.d;
        const daysCount = DW.daysInPlanMonth(currentMonth);
        const today = DW.adminLagosToday();
        const isUnlocked =
          plan.studyDate >= '2027-01-01' &&
          plan.studyDate <= '2027-12-31' &&
          plan.studyDate <= today;

        const attRecord = memberActivity.attendanceMap.get(plan.studyDate) || null;
        const dayQuizzes = memberActivity.quizzesByDate.get(plan.studyDate) || [];
        const dayComments = memberActivity.commentsByDate.get(plan.studyDate) || [];
        const dayReflections = memberActivity.reflections.filter(function (r) {
          return (
            matchesPlanChapter(r.chapter_reference, plan.chapter) ||
            toLagosIsoDate(r.created_at) === plan.studyDate
          );
        });

        let attendanceBadge = '';
        let attendanceDetail = '';
        if (attRecord) {
          attendanceBadge = `<span class="rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]">Marked</span>`;
          attendanceDetail = `Marked for ${DW.escapeHtml(attRecord.chapter_reference || plan.chapter)} on ${DW.escapeHtml(DW.formatShortDate(attRecord.created_at))}.`;
        } else if (isUnlocked) {
          attendanceBadge = `<span class="rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]">Missed</span>`;
          attendanceDetail = 'No attendance was marked on this date.';
        } else {
          attendanceBadge = `<span class="rounded-md bg-[#F3ECE7] px-2 py-0.5 text-[11px] font-semibold text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]">Upcoming</span>`;
          attendanceDetail = 'This reading day has not unlocked yet.';
        }

        let quizBadge = '';
        let quizDetailHtml = '';
        if (dayQuizzes.length > 0) {
          const initial = dayQuizzes[0];
          const latest = dayQuizzes[dayQuizzes.length - 1];
          const retakes = dayQuizzes.slice(1);
          quizBadge = latest.passed
            ? `<span class="rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]">Completed · ${latest.score}%</span>`
            : `<span class="rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-[#F59E0B]/15 dark:text-[#FCD34D]">Retake · ${latest.score}%</span>`;

          const retakeLines = retakes
            .map(function (rk, idx) {
              return `<span class="inline-block mr-2">Retake ${idx + 1}: <strong>${rk.score}%</strong> (${rk.correct_answers}/${rk.total_questions})</span>`;
            })
            .join('');

          quizDetailHtml = `
            <p class="text-xs text-[#23150E] dark:text-[#E2E4E9]">
              Initial attempt: <strong class="tabular-nums">${initial.score}%</strong> (${initial.correct_answers}/${initial.total_questions}) · ${DW.escapeHtml(DW.formatShortDate(initial.created_at))}
            </p>
            ${retakeLines ? `<p class="mt-1 text-[11px] tabular-nums text-[#756358] dark:text-[#9CA3AF]">${retakeLines}</p>` : ''}
          `;
        } else if (isUnlocked) {
          quizBadge = `<span class="rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]">Missed quiz</span>`;
          quizDetailHtml = `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">No quiz attempt recorded for this date.</p>`;
        } else {
          quizBadge = `<span class="rounded-md bg-[#F3ECE7] px-2 py-0.5 text-[11px] font-semibold text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]">Upcoming</span>`;
          quizDetailHtml = `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">Quiz has not unlocked yet for this date.</p>`;
        }

        const commentBadge =
          dayComments.length > 0
            ? `<span class="rounded-md bg-[#FDF0E7] px-2 py-0.5 text-[11px] font-semibold text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">${dayComments.length} comment${dayComments.length > 1 ? 's' : ''}</span>`
            : `<span class="rounded-md bg-[#F3ECE7] px-2 py-0.5 text-[11px] font-semibold text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]">None</span>`;

        const communityBadge =
          dayReflections.length > 0
            ? `<span class="rounded-md bg-[#FDF0E7] px-2 py-0.5 text-[11px] font-semibold text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">${dayReflections.length} post${dayReflections.length > 1 ? 's' : ''}</span>`
            : `<span class="rounded-md bg-[#F3ECE7] px-2 py-0.5 text-[11px] font-semibold text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]">None</span>`;

        return `
          <div class="space-y-4">
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/70 p-2.5 dark:border-[#262932] dark:bg-[#101115]">
                <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Marked</p>
                <p class="mt-0.5 font-display text-base font-bold tabular-nums text-[#15803D] dark:text-[#6EE7B7]">${memberActivity.markedCount}</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/70 p-2.5 dark:border-[#262932] dark:bg-[#101115]">
                <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Missed</p>
                <p class="mt-0.5 font-display text-base font-bold tabular-nums text-[#B91C1C] dark:text-[#FCA5A5]">${memberActivity.missedCount}</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/70 p-2.5 dark:border-[#262932] dark:bg-[#101115]">
                <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Quizzes done</p>
                <p class="mt-0.5 font-display text-base font-bold tabular-nums text-[#542407] dark:text-[#F4F5F7]">${memberActivity.quizDaysCount}</p>
              </div>
              <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/70 p-2.5 dark:border-[#262932] dark:bg-[#101115]">
                <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">Comments / Posts</p>
                <p class="mt-0.5 font-display text-base font-bold tabular-nums text-[#542407] dark:text-[#F4F5F7]">${memberActivity.commentsCount} · ${memberActivity.reflectionsCount}</p>
              </div>
            </div>

            <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/70 p-3 dark:border-[#262932] dark:bg-[#101115] sm:p-3.5">
              <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                <div>
                  <h4 class="font-display text-xs font-bold uppercase tracking-wider text-[#542407] dark:text-[#F4F5F7]">
                    Inspect specific date (365 days)
                  </h4>
                  <p class="mt-0.5 text-xs font-semibold text-[#8B3A0E] dark:text-[#FB923C]">
                    Day ${plan.dayNumber} · ${DW.escapeHtml(DW.MONTHS[plan.mi])} ${plan.d}, 2027 · ${DW.escapeHtml(plan.chapter)}
                  </p>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <label class="space-y-1">
                  <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Month</span>
                  <select id="dw-mem-act-month" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]">
                    ${DW.MONTHS.map(function (m, idx) {
                      return `<option value="${idx + 1}" ${idx + 1 === currentMonth ? 'selected' : ''}>${DW.escapeHtml(m)}</option>`;
                    }).join('')}
                  </select>
                </label>

                <label class="space-y-1">
                  <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB]">Day</span>
                  <select id="dw-mem-act-day" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]">
                    ${Array.from({ length: daysCount }, function (_, i) {
                      return `<option value="${i + 1}" ${i + 1 === currentDay ? 'selected' : ''}>${i + 1}</option>`;
                    }).join('')}
                  </select>
                </label>
              </div>
            </div>

            <div class="rounded-xl border border-[#EFE5DD] p-3 dark:border-[#262932]">
              <div class="flex items-center justify-between gap-2 pb-1.5">
                <span class="text-xs font-bold text-[#542407] dark:text-[#F4F5F7]">Attendance</span>
                ${attendanceBadge}
              </div>
              <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">${attendanceDetail}</p>
            </div>

            <div class="rounded-xl border border-[#EFE5DD] p-3 dark:border-[#262932]">
              <div class="flex items-center justify-between gap-2 pb-1.5">
                <span class="text-xs font-bold text-[#542407] dark:text-[#F4F5F7]">Daily quiz</span>
                ${quizBadge}
              </div>
              ${quizDetailHtml}
            </div>

            <div class="rounded-xl border border-[#EFE5DD] p-3 dark:border-[#262932]">
              <div class="flex items-center justify-between gap-2 pb-1.5">
                <span class="text-xs font-bold text-[#542407] dark:text-[#F4F5F7]">Daily comment (${DW.escapeHtml(DW.MONTHS[plan.mi])} ${plan.d})</span>
                ${commentBadge}
              </div>
              ${
                dayComments.length === 0
                  ? `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">No daily verse comment on this date.</p>`
                  : `<div class="space-y-2 pt-1">
                      ${dayComments
                        .map(function (c) {
                          return `
                            <div class="rounded-lg border border-[#EFE5DD] bg-[#FAF6F3]/60 p-2.5 text-xs dark:border-[#262932] dark:bg-[#101115]">
                              <div class="flex items-center justify-between gap-2 text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                                <span class="font-semibold text-[#8B3A0E] dark:text-[#FB923C]">${DW.escapeHtml(c.verse_reference || plan.chapter)}</span>
                                <span>${DW.escapeHtml(DW.formatShortDate(c.created_at))}</span>
                              </div>
                              <p class="mt-1 break-words leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">${DW.escapeHtml(c.content)}</p>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>`
              }
            </div>

            <div class="rounded-xl border border-[#EFE5DD] p-3 dark:border-[#262932]">
              <div class="flex items-center justify-between gap-2 pb-1.5">
                <span class="text-xs font-bold text-[#542407] dark:text-[#F4F5F7]">Community contribution (${DW.escapeHtml(plan.chapter)})</span>
                ${communityBadge}
              </div>
              ${
                dayReflections.length === 0
                  ? `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">No community reflection contributed for this date or chapter.</p>`
                  : `<div class="space-y-2 pt-1">
                      ${dayReflections
                        .map(function (r) {
                          return `
                            <div class="rounded-lg border border-[#EFE5DD] bg-[#FAF6F3]/60 p-2.5 text-xs dark:border-[#262932] dark:bg-[#101115]">
                              <div class="flex items-center justify-between gap-2">
                                <span class="font-semibold text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(r.chapter_reference || plan.chapter)}</span>
                                <span class="rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  r.is_public
                                    ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                                    : 'bg-[#F3ECE7] text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]'
                                }">${r.is_public ? 'Public' : 'Private'}</span>
                              </div>
                              <p class="mt-1 break-words leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">${DW.escapeHtml(r.content)}</p>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>`
              }
            </div>
          </div>
        `;
      }

      function renderMemberModal() {
        const modalRoot = document.getElementById('dw-mem-modal-root');
        if (!modalRoot) return;
        if (!selectedMember) {
          modalRoot.innerHTML = '';
          return;
        }

        const displayName =
          selectedMember.profile.full_name ||
          selectedMember.profile.username ||
          selectedMember.user.email ||
          'Member details';

        modalRoot.innerHTML = `
          <div
            id="dw-mem-modal-backdrop"
            class="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dw-mem-modal-title"
          >
            <div class="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
              <div class="flex items-start justify-between gap-3 border-b border-[#F1E7DF] px-4 py-3.5 dark:border-[#23262F] sm:px-6 sm:py-4">
                <div class="min-w-0">
                  <h3 id="dw-mem-modal-title" class="truncate font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                    ${DW.escapeHtml(displayName)}
                  </h3>
                  <p class="mt-0.5 truncate text-xs text-[#756358] dark:text-[#9CA3AF]">
                    @${DW.escapeHtml(selectedMember.profile.username || 'no-username')} · ${DW.escapeHtml(selectedMember.user.email || '—')} · Joined ${DW.escapeHtml(DW.formatShortDate(selectedMember.user.created_at))}
                  </p>
                  <p class="mt-0.5 truncate font-mono text-[11px] text-[#9A897E] dark:text-[#737B89]">
                    ID: ${DW.escapeHtml(selectedMember.user.id)}
                  </p>
                </div>
                <button
                  type="button"
                  id="dw-mem-modal-close"
                  aria-label="Close member details"
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#756358] hover:bg-[#FAF6F3] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] sm:h-9 sm:w-9"
                >
                  ${DW.icon('x', 'h-4 w-4')}
                </button>
              </div>

              <div class="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
                ${renderDayBreakdownSection()}

                <form id="dw-mem-ed-form" class="space-y-3 rounded-xl border border-[#EFE5DD] p-3.5 dark:border-[#262932] sm:p-4">
                  <h4 class="font-display text-xs font-bold uppercase tracking-wider text-[#542407] dark:text-[#F4F5F7]">
                    Account &amp; profile details
                  </h4>
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label class="space-y-1">
                      <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Full name</span>
                      <input type="text" id="dw-mem-ed-fullname" required value="${DW.escapeHtml(formFullName)}" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm" />
                    </label>
                    <label class="space-y-1">
                      <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Username</span>
                      <input type="text" id="dw-mem-ed-username" required value="${DW.escapeHtml(formUsername)}" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm" />
                    </label>
                    <label class="space-y-1">
                      <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Email address</span>
                      <input type="email" id="dw-mem-ed-email" required value="${DW.escapeHtml(formEmail)}" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm" />
                    </label>
                  </div>

                  <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                    Passwords cannot be viewed here. You can send a password reset email to the member if needed.
                  </p>

                  <div class="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2.5">
                    <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                      <button type="submit" id="dw-mem-ed-save" ${saving ? 'disabled' : ''} class="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10 sm:px-4">
                        ${DW.icon('save', 'h-3.5 w-3.5 shrink-0')}
                        <span>${saving ? 'Saving…' : 'Save profile'}</span>
                      </button>
                      <button type="button" id="dw-mem-ed-reset" class="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:px-4">
                        ${DW.icon('key-round', 'h-3.5 w-3.5 shrink-0')}
                        <span class="truncate">Password reset</span>
                      </button>
                    </div>
                    <button type="button" id="dw-mem-ed-delete" class="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20 sm:h-10 sm:w-auto sm:px-4">
                      ${DW.icon('trash-2', 'h-3.5 w-3.5 shrink-0')}
                      <span>Delete member account</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        `;
        DW.renderIcons();

        const backdrop = document.getElementById('dw-mem-modal-backdrop');
        const closeBtn = document.getElementById('dw-mem-modal-close');
        if (backdrop) {
          backdrop.addEventListener('click', function (e) {
            if (e.target === backdrop) closeMemberModal();
          });
        }
        if (closeBtn) closeBtn.addEventListener('click', closeMemberModal);

        const monthSelect = document.getElementById('dw-mem-act-month');
        const daySelect = document.getElementById('dw-mem-act-day');

        if (monthSelect) {
          monthSelect.addEventListener('change', function (e) {
            const nextMonth = Number(e.target.value);
            const cur = DW.studyPlanForDate(selectedDate) || { d: 1 };
            const maxDay = DW.daysInPlanMonth(nextMonth);
            const clampedDay = Math.min(cur.d, maxDay);
            selectedDate = `${DW.PLAN_YEAR}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
            renderMemberModal();
          });
        }
        if (daySelect) {
          daySelect.addEventListener('change', function (e) {
            const nextDay = Number(e.target.value);
            const cur = DW.studyPlanForDate(selectedDate) || { mi: 0 };
            const month = cur.mi + 1;
            selectedDate = `${DW.PLAN_YEAR}-${String(month).padStart(2, '0')}-${String(nextDay).padStart(2, '0')}`;
            renderMemberModal();
          });
        }

        document.getElementById('dw-mem-ed-fullname').addEventListener('input', function (e) {
          formFullName = e.target.value;
        });
        document.getElementById('dw-mem-ed-username').addEventListener('input', function (e) {
          formUsername = e.target.value;
        });
        document.getElementById('dw-mem-ed-email').addEventListener('input', function (e) {
          formEmail = e.target.value;
        });
        document.getElementById('dw-mem-ed-form').addEventListener('submit', handleSaveProfile);
        document.getElementById('dw-mem-ed-reset').addEventListener('click', handleSendReset);
        document.getElementById('dw-mem-ed-delete').addEventListener('click', handleDeleteAccount);
      }

      function renderTable() {
        if (!alive) return;
        const filtered = getFiltered();
        const countEl = document.getElementById('dw-mem-count');
        const tbody = document.getElementById('dw-mem-tbody');
        const mobileList = document.getElementById('dw-mem-mobile');
        if (countEl) countEl.textContent = `${filtered.length} shown`;
        if (!tbody || !mobileList) return;

        if (loading) {
          tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading members…</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading members…</p>`;
          return;
        }
        if (loadError) {
          tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-8 text-center text-sm text-[#B91C1C] dark:text-[#FCA5A5]">${DW.escapeHtml(loadError)}</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-5 text-center text-xs text-[#B91C1C] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">${DW.escapeHtml(loadError)}</p>`;
          return;
        }
        if (filtered.length === 0) {
          tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">No members found.</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">No members found.</p>`;
          return;
        }

        mobileList.innerHTML = filtered
          .map(function (item) {
            return `
              <article class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/50 p-3 dark:border-[#262932] dark:bg-[#101115]/70">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="truncate text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                      ${DW.escapeHtml(item.profile.full_name || item.profile.username || 'Unnamed member')}
                    </p>
                    <p class="mt-0.5 truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                      @${DW.escapeHtml(item.profile.username || 'no-username')}
                    </p>
                  </div>
                  <span class="shrink-0 text-[11px] tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                    ${DW.escapeHtml(DW.formatShortDate(item.user.created_at))}
                  </span>
                </div>
                <p class="mt-1.5 truncate text-[11px] text-[#23150E] dark:text-[#E2E4E9]">
                  ${DW.escapeHtml(item.user.email || '—')}
                </p>
                <div class="mt-2.5 flex items-center justify-between gap-2 border-t border-[#EFE5DD]/80 pt-2 dark:border-[#23262F]">
                  <span class="min-w-0 truncate font-mono text-[10px] text-[#9A897E] dark:text-[#737B89]">
                    ${DW.escapeHtml(item.user.id)}
                  </span>
                  <button
                    type="button"
                    data-uid="${DW.escapeHtml(item.user.id)}"
                    class="dw-mem-edit-btn inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-[11px] font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
                  >
                    ${DW.icon('eye', 'h-3 w-3')}
                    <span>Review / edit</span>
                  </button>
                </div>
              </article>
            `;
          })
          .join('');

        tbody.innerHTML = filtered
          .map(function (item) {
            return `
              <tr class="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]">
                <td class="px-4 py-3">
                  <p class="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                    ${DW.escapeHtml(item.profile.full_name || item.profile.username || 'Unnamed member')}
                  </p>
                  <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                    @${DW.escapeHtml(item.profile.username || 'no-username')} ·
                    <span class="font-mono text-[11px]">${DW.escapeHtml(item.user.id)}</span>
                  </p>
                </td>
                <td class="px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">
                  ${DW.escapeHtml(item.user.email || '—')}
                </td>
                <td class="px-4 py-3 text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                  ${DW.escapeHtml(DW.formatShortDate(item.user.created_at))}
                </td>
                <td class="px-4 py-3 text-right">
                  <button
                    type="button"
                    data-uid="${DW.escapeHtml(item.user.id)}"
                    class="dw-mem-edit-btn inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
                  >
                    ${DW.icon('eye', 'h-3.5 w-3.5')}
                    <span>Review / edit</span>
                  </button>
                </td>
              </tr>
            `;
          })
          .join('');
        DW.renderIcons();

        container.querySelectorAll('.dw-mem-edit-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const uid = btn.getAttribute('data-uid');
            const found = members.find(function (m) { return m.user.id === uid; });
            if (!found) return;
            openMemberModal(found);
          });
        });
      }

      async function loadMembers() {
        loading = true;
        loadError = '';
        renderTable();
        try {
          const data = await DW.adminFetch('list_users');
          const users = (data && data.users) || [];
          const { data: profiles, error } = await DW.sb
            .from('profiles')
            .select('id,full_name,username,avatar_url,created_at');
          if (error) throw error;
          if (!alive) return;
          const map = new Map((profiles || []).map(function (p) { return [p.id, p]; }));
          members = users.map(function (u) {
            return { user: u, profile: map.get(u.id) || {} };
          });
          if (selectedMember) {
            const refreshed = members.find(function (m) { return m.user.id === selectedMember.user.id; });
            if (refreshed) selectedMember = refreshed;
          }
        } catch (err) {
          if (alive) loadError = err instanceof Error ? err.message : 'Unable to load members.';
        } finally {
          if (alive) {
            loading = false;
            renderTable();
            if (selectedMember) renderMemberModal();
          }
        }
      }

      async function handleSaveProfile(e) {
        e.preventDefault();
        if (!selectedMember) return;
        saving = true;
        const saveBtn = document.getElementById('dw-mem-ed-save');
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.querySelector('span').textContent = 'Saving…';
        }
        try {
          const id = selectedMember.user.id;
          const profile = {
            id: id,
            full_name: formFullName.trim(),
            username: formUsername.trim().toLowerCase(),
            updated_at: new Date().toISOString(),
          };
          const { error } = await DW.sb.from('profiles').upsert(profile, { onConflict: 'id' });
          if (error) throw error;

          const nextEmail = formEmail.trim();
          const prevEmail = (selectedMember.user.email || '').trim();
          const emailChanged = nextEmail.toLowerCase() !== prevEmail.toLowerCase();

          if (emailChanged) {
            await DW.adminFetch('update_email', { user_id: id, email: nextEmail });
            ctx.onNotice(
              'Member profile and email updated. The member may need to confirm the email change depending on Auth settings.'
            );
          } else {
            ctx.onNotice('Member profile updated.');
          }

          await Promise.all([loadMembers(), DW.ensureProfilesWarm(true)]);
        } catch (err) {
          ctx.onNotice(err instanceof Error ? err.message : 'Unable to update member.', true);
        } finally {
          saving = false;
          if (alive && selectedMember) renderMemberModal();
        }
      }

      function handleSendReset() {
        if (!selectedMember) return;
        const targetId = selectedMember.user.id;
        ctx.onAskConfirm({
          title: 'Send password reset?',
          message:
            'A password reset email will be sent to this member. Their existing password cannot be viewed.',
          acceptLabel: 'Send reset',
          onConfirm: async function () {
            await DW.adminFetch('reset_password', { user_id: targetId });
            ctx.onNotice('Password reset email requested.');
          },
        });
      }

      function handleDeleteAccount() {
        if (!selectedMember) return;
        const targetId = selectedMember.user.id;
        ctx.onAskConfirm({
          title: 'Delete this member account?',
          message:
            'This permanently deletes the Auth account. Related rows may be removed by database cascade rules. This cannot be undone.',
          acceptLabel: 'Delete account',
          onConfirm: async function () {
            await DW.adminFetch('delete_user', { user_id: targetId });
            closeMemberModal();
            ctx.onNotice('Member account deleted.');
            await loadMembers();
          },
        });
      }

      function onWindowKeyDown(e) {
        if (e.key !== 'Escape' || !selectedMember) return;
        const confirmBackdrop = document.getElementById('dw-confirm-backdrop');
        if (confirmBackdrop) return;
        closeMemberModal();
      }
      window.addEventListener('keydown', onWindowKeyDown);

      container.innerHTML = `
        <div class="space-y-3.5 sm:space-y-5">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div class="relative w-full min-w-0 sm:max-w-md sm:flex-1">
              ${DW.icon('search', 'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]')}
              <input
                type="search"
                id="dw-mem-search"
                placeholder="Search name, username or email…"
                class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white pl-10 pr-3.5 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:h-10 sm:text-sm"
              />
            </div>
            <button
              type="button"
              id="dw-mem-export"
              class="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:hover:bg-[#1F2229] sm:h-10"
            >
              ${DW.icon('download', 'h-3.5 w-3.5 shrink-0')}
              <span>Export CSV</span>
            </button>
          </div>

          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex items-start justify-between gap-2 border-b border-[#F1E7DF] pb-3 dark:border-[#23262F] sm:flex-wrap sm:items-center sm:border-b-0 sm:pb-4">
              <div class="min-w-0">
                <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">Member accounts</h2>
                <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF] sm:mt-1 sm:text-sm">Review profiles, attendance, quizzes, comments, and community activity.</p>
              </div>
              <span id="dw-mem-count" class="shrink-0 text-[11px] font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF] sm:text-xs">0 shown</span>
            </div>

            <div id="dw-mem-mobile" class="mt-3 space-y-2.5 sm:hidden"></div>

            <div class="hidden overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932] sm:block">
              <table class="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr class="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                    <th class="px-4 py-3">Member</th>
                    <th class="px-4 py-3">Email</th>
                    <th class="px-4 py-3">Joined</th>
                    <th class="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody id="dw-mem-tbody" class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]"></tbody>
              </table>
            </div>
          </section>

          <div id="dw-mem-modal-root"></div>
        </div>
      `;
      DW.renderIcons();

      document.getElementById('dw-mem-search').addEventListener('input', function (e) {
        search = e.target.value;
        renderTable();
      });
      document.getElementById('dw-mem-export').addEventListener('click', function () {
        const filtered = getFiltered();
        if (!filtered.length) {
          ctx.onNotice('No members match the current filter to export.', true);
          return;
        }
        const headers = ['Full Name', 'Username', 'Email', 'User ID', 'Joined'];
        const rows = filtered.map(function (item) {
          return [
            item.profile.full_name || '',
            item.profile.username || '',
            item.user.email || '',
            item.user.id || '',
            item.user.created_at || '',
          ];
        });
        DW.downloadCsv('daily-word-members.csv', headers, rows);
        ctx.onNotice(`Exported ${filtered.length} member(s).`);
      });
      loadMembers();

      return {
        unmount: function () {
          alive = false;
          window.removeEventListener('keydown', onWindowKeyDown);
        },
      };
    },
  };
})(window);
