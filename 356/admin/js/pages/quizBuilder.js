(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  function createEmptyQuestion(chapterRef) {
    return {
      question: '',
      options: ['', '', '', ''],
      correct: 0,
      explanation: '',
      reference: chapterRef,
    };
  }

  DW.Pages.QuizBuilderPage = {
    mount: function (container, ctx) {
      let alive = true;
      let quizDate = ctx.getQuizDate() || `${DW.PLAN_YEAR}-01-01`;

      const state = {
        questionCount: 20,
        questions: Array.from({ length: 20 }, function () {
          return createEmptyQuestion('Genesis 1');
        }),
        activeQuestionIndex: 0,
        slideDirection: 1,
        published: false,
        statusLabel: 'Not published',
        savingMode: null,
        loadingQuiz: false,
        monthStats: null,
        monthProgressError: '',
        fullPasteText: '',
        pasteStatus: 'Your existing questions will be replaced when you auto-fill.',
      };

      let quizLoadSeq = 0;
      let savedSnapshot = '';
      let dirtyGuardReady = false;

      function computeQuizSnapshot() {
        return JSON.stringify({
          questionCount: state.questionCount,
          published: Boolean(state.published),
          questions: state.questions.map(function (q) {
            return {
              question: String(q.question || ''),
              options: Array.isArray(q.options) ? q.options.map(function (o) { return String(o || ''); }) : ['', '', '', ''],
              correct: Number(q.correct) || 0,
              explanation: String(q.explanation || ''),
              reference: String(q.reference || ''),
            };
          }),
        });
      }

      function markCleanSnapshot() {
        savedSnapshot = computeQuizSnapshot();
        dirtyGuardReady = true;
      }

      function isQuizDirty() {
        if (!dirtyGuardReady) return false;
        return computeQuizSnapshot() !== savedSnapshot;
      }

      function handleBeforeUnload(e) {
        if (!isQuizDirty()) return;
        e.preventDefault();
        e.returnValue = '';
      }
      window.addEventListener('beforeunload', handleBeforeUnload);

      function guardDiscardChanges(proceedFn) {
        if (!isQuizDirty()) return true;
        ctx.onAskConfirm({
          title: 'Discard unsaved quiz changes?',
          message: 'You have unsaved edits on this Bible quiz. Leaving now will lose those changes.',
          cancelLabel: 'Stay here',
          acceptLabel: 'Discard changes',
          tone: 'danger',
          onConfirm: async function () {
            savedSnapshot = computeQuizSnapshot();
            if (typeof proceedFn === 'function') proceedFn();
          },
        });
        return false;
      }

      function dateParts() {
        const m = quizDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
        const currentMonth = Number(m[2]) || 1;
        const currentDay = Number(m[3]) || 1;
        const daysCount = DW.daysInPlanMonth(currentMonth);
        const plan = DW.studyPlanForDate(quizDate);
        const assignedChapter = (plan && plan.chapter) || 'Genesis 1';
        return { currentMonth, currentDay, daysCount, plan, assignedChapter };
      }

      function resizeQuestions(count, existing, ref) {
        return Array.from({ length: count }, function (_, i) {
          const q = existing[i];
          if (!q) return createEmptyQuestion(ref);
          const opts = Array.isArray(q.options) ? q.options : ['', '', '', ''];
          return {
            question: q.question || '',
            options: [opts[0] || '', opts[1] || '', opts[2] || '', opts[3] || ''],
            correct: [0, 1, 2, 3].includes(Number(q.correct)) ? Number(q.correct) : 0,
            explanation: q.explanation || '',
            reference: q.reference || ref,
          };
        });
      }

      function isQuestionComplete(item) {
        const opts = item.options.map(function (o) { return o.trim(); });
        return Boolean(item.question.trim()) && opts.every(Boolean) && new Set(opts).size === 4;
      }

      function updateQuestionStepperButtons() {
        if (!alive) return;
        const safeIdx = Math.min(state.activeQuestionIndex, state.questions.length - 1);
        const completedCount = state.questions.filter(isQuestionComplete).length;

        const titleEl = document.getElementById('dw-qb-step-title');
        const completedEl = document.getElementById('dw-qb-completed-count');
        const bottomEl = document.getElementById('dw-qb-bottom-step');
        const gridEl = document.getElementById('dw-qb-step-grid');

        if (titleEl) titleEl.textContent = `Question ${safeIdx + 1} of ${state.questionCount}`;
        if (completedEl) completedEl.textContent = `${completedCount} of ${state.questionCount} completed`;
        if (bottomEl) bottomEl.textContent = `Question ${safeIdx + 1} / ${state.questionCount}`;

        if (gridEl) {
          if (gridEl.children.length !== state.questions.length) {
            gridEl.innerHTML = state.questions
              .map(function (_, idx) {
                return `<button type="button" id="dw-qb-step-btn-${idx}" data-q-idx="${idx}" aria-label="Go to question ${idx + 1}" class="dw-qb-step-btn h-8 rounded-lg text-xs font-semibold tabular-nums transition-colors">${idx + 1}</button>`;
              })
              .join('');
            gridEl.querySelectorAll('.dw-qb-step-btn').forEach(function (btn) {
              btn.addEventListener('click', function () {
                goToQuestion(Number(btn.getAttribute('data-q-idx')));
              });
            });
          }
          state.questions.forEach(function (item, idx) {
            const btn = document.getElementById(`dw-qb-step-btn-${idx}`);
            if (!btn) return;
            const active = idx === safeIdx;
            const complete = isQuestionComplete(item);
            btn.className = `dw-qb-step-btn h-8 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
              active
                ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                : complete
                  ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                  : 'border border-[#E7DCD4] bg-white text-[#756358] hover:text-[#23150E] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
            }`;
          });
        }
      }

      function renderActiveQuestionCard(animate) {
        if (!alive) return;
        const { assignedChapter } = dateParts();
        const safeIdx = Math.min(state.activeQuestionIndex, state.questions.length - 1);
        const activeQ = state.questions[safeIdx] || createEmptyQuestion(assignedChapter);

        const prevBtn = document.getElementById('dw-qb-q-prev');
        const nextBtn = document.getElementById('dw-qb-q-next');
        const wrap = document.getElementById('dw-qb-card-wrap');

        if (prevBtn) prevBtn.disabled = safeIdx === 0;
        if (nextBtn) nextBtn.disabled = safeIdx >= state.questionCount - 1;
        updateQuestionStepperButtons();

        if (!wrap) return;
        const animClass = animate ? (state.slideDirection > 0 ? 'dw-anim-slide-next' : 'dw-anim-slide-prev') : '';
        wrap.innerHTML = `
          <fieldset class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115] sm:p-5 ${animClass}">
            <legend class="px-2 font-display text-xs font-bold tracking-wide text-[#8B3A0E] uppercase dark:text-[#FB923C]">
              Question ${safeIdx + 1} of ${state.questionCount}
            </legend>
            <div class="mt-2 space-y-4">
              <label class="block space-y-1">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Question prompt</span>
                <textarea
                  id="dw-qb-prompt"
                  rows="2"
                  placeholder="Enter question ${safeIdx + 1}…"
                  class="w-full rounded-xl border border-[#E7DCD4] bg-white px-3.5 py-2 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                >${DW.escapeHtml(activeQ.question)}</textarea>
              </label>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                ${['A', 'B', 'C', 'D']
                  .map(function (letter, optIdx) {
                    return `
                      <label class="space-y-1">
                        <span class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Option ${letter}</span>
                        <input
                          type="text"
                          data-opt-idx="${optIdx}"
                          value="${DW.escapeHtml(activeQ.options[optIdx] || '')}"
                          placeholder="Option ${letter}"
                          class="dw-qb-opt-input h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                        />
                      </label>
                    `;
                  })
                  .join('')}
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label class="space-y-1">
                  <span class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Correct answer</span>
                  <select id="dw-qb-correct" class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]">
                    ${['A', 'B', 'C', 'D']
                      .map(function (letter, idx) {
                        return `<option value="${idx}" ${Number(activeQ.correct) === idx ? 'selected' : ''}>Option ${letter}</option>`;
                      })
                      .join('')}
                  </select>
                </label>

                <label class="space-y-1 sm:col-span-2">
                  <span class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Bible reference</span>
                  <input
                    type="text"
                    id="dw-qb-ref"
                    value="${DW.escapeHtml(activeQ.reference)}"
                    class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                  />
                </label>
              </div>

              <label class="block space-y-1">
                <span class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Explanation (optional)</span>
                <textarea
                  id="dw-qb-exp"
                  rows="2"
                  placeholder="Optional note explaining why this option is correct"
                  class="w-full rounded-xl border border-[#E7DCD4] bg-white px-3.5 py-2 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                >${DW.escapeHtml(activeQ.explanation || '')}</textarea>
              </label>
            </div>
          </fieldset>
        `;

        const promptEl = document.getElementById('dw-qb-prompt');
        const correctEl = document.getElementById('dw-qb-correct');
        const refEl = document.getElementById('dw-qb-ref');
        const expEl = document.getElementById('dw-qb-exp');

        if (promptEl) {
          promptEl.addEventListener('input', function (e) {
            state.questions[safeIdx].question = e.target.value;
            updateQuestionStepperButtons();
          });
        }
        wrap.querySelectorAll('.dw-qb-opt-input').forEach(function (inp) {
          inp.addEventListener('input', function (e) {
            const optIdx = Number(inp.getAttribute('data-opt-idx'));
            state.questions[safeIdx].options[optIdx] = e.target.value;
            updateQuestionStepperButtons();
          });
        });
        if (correctEl) {
          correctEl.addEventListener('change', function (e) {
            state.questions[safeIdx].correct = Number(e.target.value);
          });
        }
        if (refEl) {
          refEl.addEventListener('input', function (e) {
            state.questions[safeIdx].reference = e.target.value;
          });
        }
        if (expEl) {
          expEl.addEventListener('input', function (e) {
            state.questions[safeIdx].explanation = e.target.value;
          });
        }
      }

      function goToQuestion(nextIndex) {
        const clamped = Math.max(0, Math.min(state.questionCount - 1, nextIndex));
        if (clamped === state.activeQuestionIndex) return;
        state.slideDirection = clamped > state.activeQuestionIndex ? 1 : -1;
        state.activeQuestionIndex = clamped;
        renderActiveQuestionCard(true);
      }

      function renderStatusLabel() {
        const el = document.getElementById('dw-qb-status-badge');
        if (!el) return;
        el.className = `inline-flex items-center gap-1.5 text-xs font-semibold ${
          state.published ? 'text-[#15803D] dark:text-[#6EE7B7]' : 'text-[#8B3A0E] dark:text-[#FB923C]'
        }`;
        el.innerHTML = `${DW.icon('help-circle', 'h-3.5 w-3.5')}<span>${DW.escapeHtml(state.statusLabel)}</span>`;
        DW.renderIcons();
      }

      function renderMonthProgress() {
        const box = document.getElementById('dw-qb-month-progress');
        if (!box) return;
        const { currentMonth } = dateParts();
        if (state.monthProgressError) {
          box.innerHTML = `<p class="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">${DW.escapeHtml(state.monthProgressError)}</p>`;
        } else if (state.monthStats) {
          box.innerHTML = `
            <p class="text-xs text-[#756358] tabular-nums dark:text-[#9CA3AF]">
              <strong class="font-semibold text-[#23150E] dark:text-[#F4F5F7]">${state.monthStats.published} published</strong>
              · ${state.monthStats.drafts} drafts · ${state.monthStats.empty} not prepared ·
              ${state.monthStats.total} days in ${DW.escapeHtml(DW.MONTHS[currentMonth - 1])} (${state.monthStats.percent}% prepared)
            </p>
            <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E7DCD4] dark:bg-[#262932] sm:mt-2.5">
              <div class="h-full rounded-full bg-[#8B3A0E] transition-all duration-300 dark:bg-[#EA6A2C]" style="width: ${state.monthStats.percent}%"></div>
            </div>
          `;
        } else {
          box.innerHTML = `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">Loading ${DW.escapeHtml(DW.MONTHS[currentMonth - 1])} progress…</p>`;
        }
      }

      function renderMetaAndActions() {
        const countSel = document.getElementById('dw-qb-count-select');
        const selDateEl = document.getElementById('dw-qb-selected-date');
        const pubCheck = document.getElementById('dw-qb-publish-check');
        const draftBtn = document.getElementById('dw-qb-save-draft');
        const pubBtn = document.getElementById('dw-qb-publish-btn');

        if (countSel) countSel.value = String(state.questionCount);
        if (selDateEl) {
          selDateEl.innerHTML = `Selected date: <strong class="font-mono text-[#23150E] dark:text-[#F4F5F7]">${DW.escapeHtml(quizDate)}</strong>${state.loadingQuiz ? ' · Loading…' : ''}`;
        }
        if (pubCheck) pubCheck.checked = state.published;
        if (draftBtn) {
          draftBtn.disabled = state.savingMode !== null;
          draftBtn.innerHTML = `${DW.icon('save', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}<span>${state.savingMode === 'draft' ? 'Saving…' : 'Save draft'}</span>`;
        }
        if (pubBtn) {
          pubBtn.disabled = state.savingMode !== null;
          pubBtn.innerHTML = `${DW.icon('send', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}<span>${state.savingMode === 'publish' ? 'Publishing…' : 'Publish'}</span>`;
        }
        DW.renderIcons();
      }

      function syncPlannerControls() {
        const { currentMonth, currentDay, daysCount, assignedChapter } = dateParts();
        const mSel = document.getElementById('dw-qb-month');
        const dSel = document.getElementById('dw-qb-day');
        const cSel = document.getElementById('dw-qb-chapter');
        const prevBtn = document.getElementById('dw-qb-date-prev');
        const nextBtn = document.getElementById('dw-qb-date-next');
        const pasteEl = document.getElementById('dw-qb-paste-area');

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
        if (pasteEl) {
          pasteEl.placeholder = `1. What did God create on the first day?\nA. Stars\nB. Light\nC. Trees\nD. Animals\nAnswer: B\nReference: ${assignedChapter}\nExplanation: Optional explanation...\n\n2. ...`;
        }
      }

      async function loadMonthProgress(monthNum) {
        state.monthProgressError = '';
        state.monthStats = null;
        renderMonthProgress();
        const start = `${DW.PLAN_YEAR}-${String(monthNum).padStart(2, '0')}-01`;
        const total = DW.daysInPlanMonth(monthNum);
        const end = `${DW.PLAN_YEAR}-${String(monthNum).padStart(2, '0')}-${String(total).padStart(2, '0')}`;
        try {
          const { data, error } = await DW.sb
            .from('daily_quizzes')
            .select('quiz_date,published')
            .gte('quiz_date', start)
            .lte('quiz_date', end);
          if (error) throw error;
          if (!alive) return;
          const rows = data || [];
          const publishedCount = rows.filter(function (x) { return x.published; }).length;
          const draftsCount = rows.filter(function (x) { return !x.published; }).length;
          const emptyCount = Math.max(0, total - rows.length);
          const percent = Math.round((rows.length / total) * 100);
          state.monthStats = {
            published: publishedCount,
            drafts: draftsCount,
            empty: emptyCount,
            total: total,
            percent: percent,
          };
          renderMonthProgress();
        } catch (err) {
          if (!alive) return;
          state.monthProgressError = `Month progress could not load: ${err instanceof Error ? err.message : 'Unknown error'}`;
          renderMonthProgress();
        }
      }

      async function loadQuizForDate(date) {
        if (!date) return;
        const reqId = ++quizLoadSeq;
        const d = DW.studyPlanForDate(date);
        const ref = (d && d.chapter) || 'Genesis 1';
        state.loadingQuiz = true;
        renderMetaAndActions();

        try {
          const { data, error } = await DW.sb
            .from('daily_quizzes')
            .select('*')
            .eq('quiz_date', date)
            .maybeSingle();
          if (reqId !== quizLoadSeq || !alive) return;
          if (error) throw error;

          state.fullPasteText = '';
          state.pasteStatus = 'Your existing questions will be replaced when you auto-fill.';
          const pasteArea = document.getElementById('dw-qb-paste-area');
          const pasteStatusEl = document.getElementById('dw-qb-paste-status');
          if (pasteArea) pasteArea.value = '';
          if (pasteStatusEl) pasteStatusEl.textContent = state.pasteStatus;

          if (!data) {
            state.published = false;
            state.statusLabel = 'Not published';
            state.questions = resizeQuestions(state.questionCount, [], ref);
            state.activeQuestionIndex = 0;
            renderStatusLabel();
            renderMetaAndActions();
            renderActiveQuestionCard(false);
            return;
          }

          const nextCount = data.questions && data.questions.length === 20 ? 20 : 10;
          state.questionCount = nextCount;
          state.published = Boolean(data.published);
          state.statusLabel = data.published
            ? data.auto_generated
              ? `Published · AI backup (${date})`
              : `Published · scheduled for ${date}`
            : 'Draft · private';
          state.questions = resizeQuestions(nextCount, data.questions || [], ref);
          state.activeQuestionIndex = 0;
          renderStatusLabel();
          renderMetaAndActions();
          renderActiveQuestionCard(false);
        } catch (err) {
          if (reqId === quizLoadSeq && alive) {
            ctx.onNotice(`Could not load quiz: ${err instanceof Error ? err.message : 'Error'}`, true);
          }
        } finally {
          if (reqId === quizLoadSeq && alive) {
            state.loadingQuiz = false;
            markCleanSnapshot();
            renderMetaAndActions();
          }
        }
      }

      function selectDate(nextDate, forceSwitch) {
        if (!nextDate || nextDate === quizDate) {
          syncPlannerControls();
          return;
        }
        if (!forceSwitch) {
          const ok = guardDiscardChanges(function () {
            selectDate(nextDate, true);
          });
          if (!ok) {
            syncPlannerControls();
            return;
          }
        }
        const prevMonth = dateParts().currentMonth;
        quizDate = nextDate;
        ctx.onSelectDate(nextDate);
        syncPlannerControls();
        loadQuizForDate(nextDate);
        const nextMonth = dateParts().currentMonth;
        if (nextMonth !== prevMonth) loadMonthProgress(nextMonth);
      }

      function applyParsedQuestions(rawText, silentIfInvalid) {
        const { assignedChapter } = dateParts();
        const pasteStatusEl = document.getElementById('dw-qb-paste-status');
        function setStatus(msg) {
          state.pasteStatus = msg;
          if (pasteStatusEl) pasteStatusEl.textContent = msg;
        }
        const trimmed = rawText.trim();
        if (!trimmed) {
          if (!silentIfInvalid) setStatus('Paste your complete list of questions first.');
          return;
        }

        const parsed = DW.parsePastedQuizQuestions(trimmed, assignedChapter);
        const hasRecognizedContent = parsed.questions.some(function (q) {
          return q.question && q.options.some(Boolean);
        });

        if (!parsed.parsedCount || !hasRecognizedContent) {
          if (!silentIfInvalid) {
            setStatus('No formatted questions found. Use numbered questions (1. ...) with options A–D and Answer lines.');
          }
          return;
        }

        const targetCount = parsed.parsedCount > 10 ? 20 : 10;
        state.questionCount = targetCount;
        state.questions = resizeQuestions(targetCount, parsed.questions, assignedChapter);
        state.activeQuestionIndex = 0;
        renderMetaAndActions();
        renderActiveQuestionCard(false);

        const extraNote =
          parsed.incompleteCount > 0
            ? ` ${parsed.incompleteCount} still need missing options.`
            : ' Review the questions below before saving.';

        setStatus(
          `Loaded ${parsed.parsedCount} ${parsed.parsedCount === 1 ? 'question' : 'questions'} (${parsed.detectedAnswersCount} with answers).${extraNote}`
        );
      }

      function getCleanedQuestions() {
        const { assignedChapter } = dateParts();
        return state.questions.map(function (q) {
          return {
            question: q.question.trim(),
            options: q.options.map(function (o) { return o.trim(); }),
            correct: Number(q.correct),
            explanation: (q.explanation || '').trim(),
            reference: (q.reference || assignedChapter).trim(),
          };
        });
      }

      function validateForPublish(cleaned) {
        const firstInvalidIdx = cleaned.findIndex(function (q) {
          return !q.question || q.options.some(function (opt) { return !opt; }) || new Set(q.options).size !== 4;
        });
        if (firstInvalidIdx !== -1) {
          goToQuestion(firstInvalidIdx);
          ctx.onNotice(
            `Before publishing, Question ${firstInvalidIdx + 1} needs a prompt and four different answer options.`,
            true
          );
          return false;
        }
        return true;
      }

      async function saveQuiz(publishNow) {
        const { plan, currentMonth } = dateParts();
        if (!plan || !plan.chapter) {
          ctx.onNotice('Choose a valid date in the 2027 reading plan.', true);
          return;
        }

        const cleaned = getCleanedQuestions();
        if (publishNow && !validateForPublish(cleaned)) return;

        state.savingMode = publishNow ? 'publish' : 'draft';
        renderMetaAndActions();
        try {
          const { error } = await DW.sb.from('daily_quizzes').upsert(
            {
              quiz_date: quizDate,
              chapter_reference: plan.chapter,
              questions: cleaned,
              published: publishNow,
              auto_generated: false,
              updated_by: ctx.adminUserId,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'quiz_date' }
          );
          if (error) throw error;

          state.published = publishNow;
          state.statusLabel = publishNow
            ? `Published · scheduled for ${quizDate}`
            : 'Draft · private';
          markCleanSnapshot();
          renderStatusLabel();
          await loadMonthProgress(currentMonth);
          ctx.onQuizzesChanged();
          ctx.onAskConfirm({
            tone: 'success',
            title: publishNow ? 'Quiz published' : 'Draft saved',
            message: publishNow
              ? `Bible quiz published and scheduled for ${quizDate}.`
              : 'Bible quiz saved as a private draft.',
            hideCancel: true,
            acceptLabel: 'OK',
            onConfirm: function () {},
          });
        } catch (err) {
          ctx.onNotice(
            `Quiz could not be saved: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        } finally {
          state.savingMode = null;
          if (alive) renderMetaAndActions();
        }
      }

      function handleOpenPreview() {
        const { assignedChapter } = dateParts();
        const formattedDate = new Date(`${quizDate}T00:00:00Z`).toLocaleDateString('en-NG', {
          timeZone: 'UTC',
          day: 'numeric',
          month: 'long',
        });
        ctx.onOpenPreview(
          {
            quiz_date: quizDate,
            chapter_reference: assignedChapter,
            questions: getCleanedQuestions(),
            published: state.published,
            auto_generated: false,
          },
          `${formattedDate} · ${assignedChapter}`
        );
      }

      const { currentMonth, currentDay, daysCount, assignedChapter } = dateParts();

      container.innerHTML = `
        <div class="space-y-4 sm:space-y-6">
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5 lg:p-6">
            <div class="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:gap-4 sm:pb-5">
              <div>
                <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                  Prepare a chapter-specific Bible quiz
                </h2>
                <p class="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
                  Choose a month and day to prepare its 10 or 20 multiple-choice questions. Published quizzes remain scheduled for their assigned Africa/Lagos date.
                </p>
              </div>
              <span id="dw-qb-status-badge" class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B3A0E] dark:text-[#FB923C]">
                ${DW.icon('help-circle', 'h-3.5 w-3.5')}
                <span>${DW.escapeHtml(state.statusLabel)}</span>
              </span>
            </div>

            <div class="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:gap-4 lg:grid-cols-4">
              <label class="space-y-1">
                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Choose month</span>
                <select id="dw-qb-month" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:px-3 sm:text-sm">
                  ${DW.MONTHS.map(function (m, idx) {
                    return `<option value="${idx + 1}" ${idx + 1 === currentMonth ? 'selected' : ''}>${DW.escapeHtml(m)}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="space-y-1">
                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Choose day</span>
                <select id="dw-qb-day" class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:px-3 sm:text-sm">
                  ${Array.from({ length: daysCount }, function (_, i) {
                    return `<option value="${i + 1}" ${i + 1 === currentDay ? 'selected' : ''}>Day ${i + 1}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="space-y-1">
                <span class="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Assigned chapter</span>
                <select id="dw-qb-chapter" disabled class="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#F3ECE7] px-2.5 text-xs font-semibold text-[#542407] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] sm:h-10 sm:px-3 sm:text-sm">
                  <option value="${DW.escapeHtml(assignedChapter)}">${DW.escapeHtml(assignedChapter)}</option>
                </select>
              </label>

              <div class="flex items-end gap-1.5 sm:gap-2">
                <button type="button" id="dw-qb-date-prev" class="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-1.5 sm:px-3">
                  ${DW.icon('chevron-left', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                  <span class="sm:hidden">Prev</span>
                  <span class="hidden sm:inline">Previous</span>
                </button>
                <button type="button" id="dw-qb-date-next" class="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-1.5 sm:px-3">
                  <span>Next</span>
                  ${DW.icon('chevron-right', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                </button>
              </div>
            </div>

            <div id="dw-qb-month-progress" class="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115] sm:mt-5 sm:p-4"></div>

            <div class="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115] sm:mt-5 sm:p-5">
              <div>
                <h3 class="text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">Paste full questions</h3>
                <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                  Paste all 10 or 20 questions with options A–D and their answers. Questions and answers will load into the builder below automatically.
                </p>
              </div>
              <textarea
                id="dw-qb-paste-area"
                rows="4"
                class="mt-2.5 h-24 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 py-2 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:mt-3 sm:h-40 sm:px-3.5 sm:py-2.5 sm:text-sm"
              ></textarea>
              <div class="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" id="dw-qb-autofill-btn" class="inline-flex h-9 items-center gap-2 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]">
                  ${DW.icon('wand-2', 'h-3.5 w-3.5')}
                  <span>Auto-fill questions</span>
                </button>
                <span id="dw-qb-paste-status" class="text-xs text-[#756358] dark:text-[#9CA3AF]" aria-live="polite">
                  ${DW.escapeHtml(state.pasteStatus)}
                </span>
              </div>
            </div>

            <form id="dw-qb-form" class="mt-5 space-y-6">
              <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115]">
                <label class="w-full space-y-1.5 sm:w-64">
                  <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Number of questions</span>
                  <select id="dw-qb-count-select" class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]">
                    <option value="10">10 questions</option>
                    <option value="20" selected>20 questions</option>
                  </select>
                </label>
                <div id="dw-qb-selected-date" class="text-xs text-[#756358] tabular-nums dark:text-[#9CA3AF]"></div>
              </div>

              <div class="space-y-4">
                <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115]">
                  <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                    <span id="dw-qb-step-title" class="font-display text-xs font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7]"></span>
                    <span id="dw-qb-completed-count" class="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]"></span>
                  </div>
                  <div id="dw-qb-step-grid" class="grid grid-cols-5 gap-1.5 sm:grid-cols-10"></div>
                </div>

                <div id="dw-qb-card-wrap" class="overflow-hidden"></div>

                <div class="flex items-center justify-between gap-3">
                  <button type="button" id="dw-qb-q-prev" class="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]">
                    ${DW.icon('chevron-left', 'h-4 w-4')}
                    <span>Previous</span>
                  </button>
                  <span id="dw-qb-bottom-step" class="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]"></span>
                  <button type="button" id="dw-qb-q-next" class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-45 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]">
                    <span>Next</span>
                    ${DW.icon('chevron-right', 'h-4 w-4')}
                  </button>
                </div>
              </div>

              <div class="flex flex-col items-stretch justify-between gap-3.5 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F] sm:flex-row sm:items-center sm:gap-4 sm:pt-5">
                <label class="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                  <input type="checkbox" id="dw-qb-publish-check" class="h-4 w-4 rounded border-[#D4C5BA] accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                  <span>Publish this quiz for everyone</span>
                </label>

                <div class="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
                  <button type="button" id="dw-qb-preview-btn" class="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm">
                    ${DW.icon('eye', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                    <span>Preview</span>
                  </button>
                  <button type="button" id="dw-qb-save-draft" class="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm">
                    ${DW.icon('save', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                    <span>Save draft</span>
                  </button>
                  <button type="submit" id="dw-qb-publish-btn" class="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#8B3A0E] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10 sm:gap-2 sm:px-5 sm:text-sm">
                    ${DW.icon('send', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                    <span>Publish</span>
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>
      `;
      DW.renderIcons();

      document.getElementById('dw-qb-month').addEventListener('change', function (e) {
        const newMonth = Number(e.target.value);
        const { currentDay: curDay } = dateParts();
        const clampedDay = Math.min(DW.daysInPlanMonth(newMonth), Math.max(1, curDay));
        selectDate(`${DW.PLAN_YEAR}-${String(newMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`);
      });

      document.getElementById('dw-qb-day').addEventListener('change', function (e) {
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

      document.getElementById('dw-qb-date-prev').addEventListener('click', function () { stepDay(-1); });
      document.getElementById('dw-qb-date-next').addEventListener('click', function () { stepDay(1); });

      const pasteArea = document.getElementById('dw-qb-paste-area');
      pasteArea.addEventListener('input', function (e) {
        state.fullPasteText = e.target.value;
      });
      pasteArea.addEventListener('paste', function (e) {
        const pasted = (e.clipboardData && e.clipboardData.getData('text')) || '';
        if (pasted.trim()) applyParsedQuestions(pasted, true);
      });
      document.getElementById('dw-qb-autofill-btn').addEventListener('click', function () {
        applyParsedQuestions(state.fullPasteText, false);
      });

      document.getElementById('dw-qb-count-select').addEventListener('change', function (e) {
        const nextCount = Number(e.target.value) === 10 ? 10 : 20;
        const { assignedChapter: ch } = dateParts();
        state.questionCount = nextCount;
        state.questions = resizeQuestions(nextCount, state.questions, ch);
        state.activeQuestionIndex = Math.min(state.activeQuestionIndex, nextCount - 1);
        renderActiveQuestionCard(false);
      });

      document.getElementById('dw-qb-q-prev').addEventListener('click', function () {
        goToQuestion(state.activeQuestionIndex - 1);
      });
      document.getElementById('dw-qb-q-next').addEventListener('click', function () {
        goToQuestion(state.activeQuestionIndex + 1);
      });

      document.getElementById('dw-qb-publish-check').addEventListener('change', function (e) {
        state.published = e.target.checked;
      });
      document.getElementById('dw-qb-preview-btn').addEventListener('click', handleOpenPreview);
      document.getElementById('dw-qb-save-draft').addEventListener('click', function () {
        ctx.onAskConfirm({
          tone: 'primary',
          title: 'Save this Bible quiz draft?',
          message:
            'Are you sure you want to save this quiz as a draft? Choose Yes to save it or No to discard this action.',
          cancelLabel: 'No',
          acceptLabel: 'Yes',
          onConfirm: function () {
            return saveQuiz(false);
          },
        });
      });
      document.getElementById('dw-qb-form').addEventListener('submit', function (e) {
        e.preventDefault();
        const { plan } = dateParts();
        if (!plan || !plan.chapter) {
          ctx.onNotice('Choose a valid date in the 2027 reading plan.', true);
          return;
        }
        const cleaned = getCleanedQuestions();
        if (!validateForPublish(cleaned)) return;
        ctx.onAskConfirm({
          tone: 'primary',
          title: 'Publish this Bible quiz?',
          message: `Are you sure you want to publish this quiz for ${quizDate}? Choose Yes to publish it or No to go back.`,
          cancelLabel: 'No',
          acceptLabel: 'Yes',
          onConfirm: function () {
            return saveQuiz(true);
          },
        });
      });

      syncPlannerControls();
      renderMetaAndActions();
      renderActiveQuestionCard(false);
      loadQuizForDate(quizDate);
      loadMonthProgress(currentMonth);

      return {
        canLeave: function (proceedFn) {
          return guardDiscardChanges(proceedFn);
        },
        unmount: function () {
          alive = false;
          window.removeEventListener('beforeunload', handleBeforeUnload);
        },
      };
    },
  };
})(window);
