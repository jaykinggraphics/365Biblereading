(function (global) {
  const DW = (global.DW = global.DW || {});

  const QUIZ_ATTEMPTS_DELETE_POLICY_SQL = `grant delete on public.quiz_attempts to authenticated;

drop policy if exists "Daily Word admins delete quiz attempts" on public.quiz_attempts;
create policy "Daily Word admins delete quiz attempts"
  on public.quiz_attempts
  for delete
  to authenticated
  using (public.is_daily_word_admin());`;

  DW.QUIZ_ATTEMPTS_DELETE_POLICY_SQL = QUIZ_ATTEMPTS_DELETE_POLICY_SQL;

  DW.renderToastHtml = function renderToastHtml(notice) {
    if (!notice) return '';
    const boxClass = notice.bad
      ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]'
      : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]';
    const iconName = notice.bad ? 'alert-circle' : 'check-circle-2';
    return `
      <div
        role="status"
        aria-live="polite"
        class="mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition-all ${boxClass}"
      >
        <div class="flex items-center gap-2.5">
          ${DW.icon(iconName, 'h-4 w-4 shrink-0')}
          <span>${DW.escapeHtml(notice.message)}</span>
        </div>
        <button
          type="button"
          id="dw-toast-dismiss"
          aria-label="Dismiss notification"
          class="rounded-lg p-1 opacity-75 transition-opacity hover:opacity-100"
        >
          ${DW.icon('x', 'h-4 w-4')}
        </button>
      </div>
    `;
  };

  DW.Modals = (function () {
    let activeEscapeHandler = null;
    let confirmBusy = false;
    let currentConfirmModal = null;

    function getModalRoot() {
      return document.getElementById('modal-root');
    }

    function clearEscape() {
      if (activeEscapeHandler) {
        window.removeEventListener('keydown', activeEscapeHandler);
        activeEscapeHandler = null;
      }
    }

    function bindEscape(fn) {
      clearEscape();
      activeEscapeHandler = function (e) {
        if (e.key === 'Escape') fn();
      };
      window.addEventListener('keydown', activeEscapeHandler);
    }

    function closeAll() {
      clearEscape();
      confirmBusy = false;
      currentConfirmModal = null;
      const root = getModalRoot();
      if (root) root.innerHTML = '';
    }

    function openConfirm(modal) {
      currentConfirmModal = modal;
      confirmBusy = false;
      const root = getModalRoot();
      if (!root) return;

      const tone = modal.tone || 'danger';
      const iconStyles =
        tone === 'success'
          ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
          : tone === 'primary'
            ? 'bg-[#FDF0E8] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
            : 'bg-[#FDF0E8] text-[#B45309] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]';

      const buttonStyles =
        tone === 'danger'
          ? 'bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C]'
          : 'bg-[#8B3A0E] hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]';

      const iconName =
        tone === 'success' ? 'check-circle-2' : tone === 'primary' ? 'help-circle' : 'alert-triangle';

      root.innerHTML = `
        <div
          id="dw-confirm-backdrop"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
        >
          <div class="w-full max-w-md rounded-2xl border border-[#E7DCD4] bg-white p-6 shadow-xl dark:border-[#262932] dark:bg-[#16181D]">
            <div class="flex items-start justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyles}">
                  ${DW.icon(iconName, 'h-5 w-5')}
                </div>
                <h3 id="confirm-modal-title" class="font-display text-lg font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                  ${DW.escapeHtml(modal.title)}
                </h3>
              </div>
              <button
                type="button"
                id="dw-confirm-close"
                aria-label="Close dialog"
                class="flex h-9 w-9 items-center justify-center rounded-lg text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
              >
                ${DW.icon('x', 'h-4 w-4')}
              </button>
            </div>
            <p class="mt-3 text-sm leading-relaxed text-[#756358] dark:text-[#9CA3AF]">
              ${DW.escapeHtml(modal.message)}
            </p>
            <div class="mt-6 flex flex-wrap justify-end gap-3">
              ${
                modal.hideCancel
                  ? ''
                  : `<button
                      type="button"
                      id="dw-confirm-cancel"
                      class="h-10 rounded-xl border border-[#E7DCD4] bg-white px-4 text-sm font-medium text-[#23150E] transition-colors hover:bg-[#F8F3EF] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                    >${DW.escapeHtml(modal.cancelLabel || 'Cancel')}</button>`
              }
              <button
                type="button"
                id="dw-confirm-accept"
                class="h-10 rounded-xl px-5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${buttonStyles}"
              >${DW.escapeHtml(modal.acceptLabel || 'Continue')}</button>
            </div>
          </div>
        </div>
      `;
      DW.renderIcons();

      const backdrop = document.getElementById('dw-confirm-backdrop');
      const closeBtn = document.getElementById('dw-confirm-close');
      const cancelBtn = document.getElementById('dw-confirm-cancel');
      const acceptBtn = document.getElementById('dw-confirm-accept');

      function dismissIfIdle() {
        if (!confirmBusy) closeAll();
      }

      if (backdrop) {
        backdrop.addEventListener('click', function (e) {
          if (e.target === backdrop) dismissIfIdle();
        });
      }
      if (closeBtn) closeBtn.addEventListener('click', dismissIfIdle);
      if (cancelBtn) cancelBtn.addEventListener('click', dismissIfIdle);
      bindEscape(dismissIfIdle);

      if (acceptBtn) {
        acceptBtn.addEventListener('click', async function () {
          if (confirmBusy) return;
          const active = currentConfirmModal;
          confirmBusy = true;
          acceptBtn.disabled = true;
          acceptBtn.textContent = 'Processing…';
          if (cancelBtn) cancelBtn.disabled = true;
          if (closeBtn) closeBtn.disabled = true;
          try {
            await active.onConfirm();
            if (currentConfirmModal === active) {
              closeAll();
            }
          } catch (err) {
            DW.App.showNotice(
              err instanceof Error ? err.message : 'Action could not be completed.',
              true
            );
            if (currentConfirmModal === active) {
              closeAll();
            }
          }
        });
      }
    }

    function resolvePosterBackgroundUrl(node, fallbackDayNumber) {
      if (!node || typeof node !== 'object') return '';
      if (node.type === 'image' && (node.backgroundImage || node.previewUrl || node.imageUrl || node.url)) {
        return String(node.backgroundImage || node.previewUrl || node.imageUrl || node.url || '').trim();
      }
      if (node.type === 'svg' && node.scene && global.VerseBG && typeof global.VerseBG.svg === 'function') {
        try {
          const svgOpts = { width: 1080, height: 1350 };
          const dNum = Number(node.dayNumber || fallbackDayNumber || 0);
          if (Number.isFinite(dNum) && dNum >= 1) svgOpts.day = dNum;
          const svg = global.VerseBG.svg(String(node.scene), svgOpts);
          return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        } catch {
          return '';
        }
      }
      return '';
    }

    function openStudyPreview(record, title, opts) {
      if (!record) return;
      const root = getModalRoot();
      if (!root) return;

      const options = opts && typeof opts === 'object' ? opts : {};
      const planForDate = record.study_date && DW.studyPlanForDate
        ? DW.studyPlanForDate(String(record.study_date))
        : null;
      const fallbackDayNumber = planForDate ? planForDate.dayNumber : 0;

      let posterSetting = options.posterSetting && typeof options.posterSetting === 'object' ? options.posterSetting : null;
      if (!posterSetting && global.VerseBG && typeof global.VerseBG.entryForDay === 'function' && fallbackDayNumber >= 1) {
        const autoEntry = global.VerseBG.entryForDay(fallbackDayNumber);
        if (autoEntry && autoEntry.scene) {
          posterSetting = {
            type: 'svg',
            scene: autoEntry.scene,
            dayNumber: fallbackDayNumber,
            layout: {},
          };
        }
      }

      const hasPosterPreview = Boolean(
        typeof global.createDailyVersePoster === 'function' &&
        (posterSetting || (record.key_verse_text && String(record.key_verse_text).trim()))
      );

      const questions = Array.isArray(record.reflection_questions)
        ? record.reflection_questions
        : [];

      const sections = [
        { heading: 'Introduction', body: record.introduction, defaultNumbered: false },
        { heading: 'Biblical Background', body: record.background, defaultNumbered: false },
        {
          heading: 'Key Verse',
          body: [
            record.key_verse_text ? `“${record.key_verse_text}”` : '',
            [record.key_verse_reference, record.key_verse_version].filter(Boolean).join(' · '),
          ]
            .filter(Boolean)
            .join('\n'),
          defaultNumbered: false,
        },
        { heading: 'Study Reflection', body: record.study_reflection, defaultNumbered: false },
        { heading: 'Questions for Reflection', body: questions.join('\n'), defaultNumbered: true },
        { heading: 'Practical Application', body: record.application, defaultNumbered: true },
        { heading: 'Prayer Point', body: record.prayer_point, defaultNumbered: true },
      ].filter(function (s) {
        return Boolean(s.body && String(s.body).trim());
      });

      const posterSectionHtml = hasPosterPreview
        ? `
          <section class="rounded-2xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115]">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <h3 class="text-xs font-semibold tracking-wide text-[#8B3A0E] uppercase dark:text-[#FB923C]">
                  Verse of the Day Poster
                </h3>
                <p class="mt-0.5 text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                  Switch Light and Dark to inspect how this card appears to members.
                </p>
              </div>
              <div class="inline-flex rounded-xl border border-[#E7DCD4] bg-white p-0.5 dark:border-[#262932] dark:bg-[#16181D]">
                <button
                  type="button"
                  id="dw-preview-poster-light"
                  class="rounded-lg px-3 py-1 text-xs font-semibold transition-colors"
                >Light</button>
                <button
                  type="button"
                  id="dw-preview-poster-dark"
                  class="rounded-lg px-3 py-1 text-xs font-semibold transition-colors"
                >Dark</button>
              </div>
            </div>
            <div id="dw-preview-poster-stage" class="mx-auto aspect-[4/5] w-full max-w-[340px] overflow-hidden rounded-[15px] shadow-md"></div>
          </section>
        `
        : '';

      const sectionsHtml =
        sections.length === 0
          ? `<div class="flex flex-col items-center justify-center py-12 text-center">
               ${DW.icon('book-open', 'h-8 w-8 text-[#B0A095]')}
               <p class="mt-3 text-sm text-[#756358] dark:text-[#9CA3AF]">
                 No content entered yet for this daily study.
               </p>
             </div>`
          : sections
              .map(function (section) {
                const bodyHtml = DW.formatStudyBlocksHtml(section.body || '', {
                  defaultNumbered: Boolean(section.defaultNumbered),
                });
                return `
                  <section class="border-b border-[#F1E7DF] pb-5 last:border-b-0 last:pb-0 dark:border-[#23262F]">
                    <h3 class="text-xs font-semibold tracking-wide text-[#8B3A0E] uppercase dark:text-[#FB923C]">
                      ${DW.escapeHtml(section.heading)}
                    </h3>
                    <div class="mt-2.5">${bodyHtml}</div>
                  </section>
                `;
              })
              .join('');

      root.innerHTML = `
        <div
          id="dw-study-preview-backdrop"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="study-preview-title"
        >
          <div class="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
            <div class="flex items-start justify-between gap-4 border-b border-[#E7DCD4] px-6 py-5 dark:border-[#262932]">
              <div class="min-w-0">
                <p class="text-xs font-medium tracking-wide text-[#8B3A0E] dark:text-[#FB923C]">
                  Daily Word · Study Preview
                </p>
                <h2 id="study-preview-title" class="mt-1 truncate font-display text-xl font-bold text-[#23150E] dark:text-[#F4F5F7]">
                  ${DW.escapeHtml(title)}
                </h2>
              </div>
              <button
                type="button"
                id="dw-study-preview-close"
                aria-label="Close preview"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
              >
                ${DW.icon('x', 'h-5 w-5')}
              </button>
            </div>
            <div class="flex-1 space-y-6 overflow-y-auto px-6 py-6">${posterSectionHtml}${sectionsHtml}</div>
          </div>
        </div>
      `;
      DW.renderIcons();

      if (hasPosterPreview) {
        const stage = document.getElementById('dw-preview-poster-stage');
        const lightBtn = document.getElementById('dw-preview-poster-light');
        const darkBtn = document.getElementById('dw-preview-poster-dark');
        if (stage) {
          let previewMode = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
          const modes = {};
          const rawModes = posterSetting && posterSetting.modes && typeof posterSetting.modes === 'object'
            ? posterSetting.modes
            : null;

          const fallbackCss = 'linear-gradient(145deg,#2b180e 0%,#542407 52%,#873b13 100%)';
          ['dark', 'light'].forEach(function (m) {
            const src = rawModes && rawModes[m] ? rawModes[m] : posterSetting;
            if (!src || typeof src !== 'object') return;
            const bgType = src.type === 'image' ? 'image' : src.type === 'color' ? 'color' : 'svg';
            const colorHex = String(src.color || (src.layout && src.layout.bgColor) || (m === 'light' ? '#F3ECE7' : '#542407')).trim();
            const bgImgUrl = bgType === 'color' ? '' : resolvePosterBackgroundUrl(src, fallbackDayNumber);
            const bgCss = bgType === 'color'
              ? `linear-gradient(155deg,${colorHex} 0%,${colorHex} 100%)`
              : fallbackCss;
            modes[m] = {
              type: bgType,
              scene: src.scene || '',
              dayNumber: Number(src.dayNumber || fallbackDayNumber || 0),
              color: colorHex,
              background: bgCss,
              backgroundImage: bgImgUrl,
              layout: src.layout || {},
            };
          });

          const activeCfg = modes[previewMode] || modes.dark || modes.light || {};
          const verseText = String(record.key_verse_text || '').trim() || 'Key verse text will appear here once entered.';
          const refText = [record.key_verse_reference, record.key_verse_version].filter(Boolean).join(' ') || String(title || 'Daily Word');

          const posterEl = global.createDailyVersePoster({
            verse: verseText,
            reference: refText,
            full: true,
            appearance: previewMode,
            background: activeCfg.background || fallbackCss,
            backgroundImage: activeCfg.backgroundImage || '',
            layout: activeCfg.layout || {},
            modes: modes,
            logo: previewMode === 'light' ? 'assets/logo2.png' : 'assets/logo1.png',
            assetPrefix: '',
          });
          stage.innerHTML = '';
          stage.appendChild(posterEl);

          function syncPreviewButtons() {
            const activeCls = 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]';
            const idleCls = 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]';
            if (lightBtn) {
              lightBtn.className = 'rounded-lg px-3 py-1 text-xs font-semibold transition-colors ' + (previewMode === 'light' ? activeCls : idleCls);
            }
            if (darkBtn) {
              darkBtn.className = 'rounded-lg px-3 py-1 text-xs font-semibold transition-colors ' + (previewMode === 'dark' ? activeCls : idleCls);
            }
            if (typeof global.applyDailyVersePosterAppearance === 'function') {
              global.applyDailyVersePosterAppearance(previewMode, posterEl);
            }
            requestAnimationFrame(function () {
              if (typeof global.fitDailyVersePoster === 'function') {
                global.fitDailyVersePoster(posterEl);
              }
            });
          }

          syncPreviewButtons();
          if (lightBtn) {
            lightBtn.addEventListener('click', function () {
              previewMode = 'light';
              syncPreviewButtons();
            });
          }
          if (darkBtn) {
            darkBtn.addEventListener('click', function () {
              previewMode = 'dark';
              syncPreviewButtons();
            });
          }
        }
      }

      const backdrop = document.getElementById('dw-study-preview-backdrop');
      const closeBtn = document.getElementById('dw-study-preview-close');
      if (backdrop) {
        backdrop.addEventListener('click', function (e) {
          if (e.target === backdrop) closeAll();
        });
      }
      if (closeBtn) closeBtn.addEventListener('click', closeAll);
      bindEscape(closeAll);
    }

    function openQuizPreview(record, title) {
      if (!record) return;
      const root = getModalRoot();
      if (!root) return;

      const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
      const questions = Array.isArray(record.questions) ? record.questions : [];
      const statusLabel = record.published ? 'Published' : 'Draft';
      const sourceLabel = record.auto_generated ? 'AI backup' : 'Admin';

      const bodyHtml =
        questions.length === 0
          ? `<div class="flex flex-col items-center justify-center py-12 text-center">
               ${DW.icon('help-circle', 'h-8 w-8 text-[#B0A095]')}
               <p class="mt-3 text-sm text-[#756358] dark:text-[#9CA3AF]">
                 No questions entered yet for this quiz.
               </p>
             </div>`
          : questions
              .map(function (item, idx) {
                const opts = Array.isArray(item.options) ? item.options : [];
                const correctIdx = Number(item.correct);
                const optsHtml = OPTION_LETTERS.map(function (letter, optIdx) {
                  const isCorrect = correctIdx === optIdx;
                  const cls = isCorrect
                    ? 'border-[#86EFAC] bg-[#F0FDF4] font-semibold text-[#166534] dark:border-[#10B981]/35 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                    : 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#E2E4E9]';
                  return `
                    <div class="flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed ${cls}">
                      <span class="min-w-0 break-words">
                        <span class="mr-1.5 font-bold">${letter}.</span>
                        ${DW.escapeHtml(opts[optIdx] || '—')}
                      </span>
                      ${
                        isCorrect
                          ? `<span class="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">
                               ${DW.icon('check-circle-2', 'h-3.5 w-3.5')}
                               <span>Correct</span>
                             </span>`
                          : ''
                      }
                    </div>
                  `;
                }).join('');

                return `
                  <section class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115]">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="text-xs font-semibold tracking-wide text-[#8B3A0E] uppercase tabular-nums dark:text-[#FB923C]">
                        Question ${idx + 1} of ${questions.length}
                      </h3>
                      ${
                        item.reference
                          ? `<span class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(item.reference)}</span>`
                          : ''
                      }
                    </div>
                    <p class="mt-2 text-[15px] font-semibold leading-relaxed text-[#23150E] dark:text-[#F4F5F7]">
                      ${DW.escapeHtml(item.question || 'Untitled question')}
                    </p>
                    <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">${optsHtml}</div>
                    ${
                      item.explanation && item.explanation.trim()
                        ? `<p class="mt-3 border-t border-[#EAE0D8] pt-2.5 text-xs leading-relaxed text-[#756358] dark:border-[#23262F] dark:text-[#9CA3AF]">
                             <strong class="font-semibold text-[#542407] dark:text-[#FB923C]">Explanation:</strong>
                             ${DW.escapeHtml(item.explanation)}
                           </p>`
                        : ''
                    }
                  </section>
                `;
              })
              .join('');

      root.innerHTML = `
        <div
          id="dw-quiz-preview-backdrop"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quiz-preview-title"
        >
          <div class="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
            <div class="flex items-start justify-between gap-4 border-b border-[#E7DCD4] px-6 py-5 dark:border-[#262932]">
              <div class="min-w-0">
                <p class="text-xs font-medium tracking-wide text-[#8B3A0E] dark:text-[#FB923C]">
                  Daily Word · Quiz Preview
                </p>
                <h2 id="quiz-preview-title" class="mt-1 truncate font-display text-xl font-bold text-[#23150E] dark:text-[#F4F5F7]">
                  ${DW.escapeHtml(title)}
                </h2>
                <p class="mt-1 text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
                  ${questions.length} ${questions.length === 1 ? 'question' : 'questions'} ·
                  <span class="${
                    record.published
                      ? 'font-semibold text-[#15803D] dark:text-[#6EE7B7]'
                      : 'font-semibold text-[#B45309] dark:text-[#FCD34D]'
                  }">${statusLabel}</span>
                  · ${sourceLabel}
                </p>
              </div>
              <button
                type="button"
                id="dw-quiz-preview-close"
                aria-label="Close preview"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
              >
                ${DW.icon('x', 'h-5 w-5')}
              </button>
            </div>
            <div class="flex-1 space-y-5 overflow-y-auto px-6 py-6">${bodyHtml}</div>
          </div>
        </div>
      `;
      DW.renderIcons();

      const backdrop = document.getElementById('dw-quiz-preview-backdrop');
      const closeBtn = document.getElementById('dw-quiz-preview-close');
      if (backdrop) {
        backdrop.addEventListener('click', function (e) {
          if (e.target === backdrop) closeAll();
        });
      }
      if (closeBtn) closeBtn.addEventListener('click', closeAll);
      bindEscape(closeAll);
    }

    function openQuizDeletePolicyModal() {
      const root = getModalRoot();
      if (!root) return;

      root.innerHTML = `
        <div
          id="dw-policy-backdrop"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quiz-delete-policy-title"
        >
          <div class="w-full max-w-lg rounded-2xl border border-[#E7DCD4] bg-white p-6 shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
            <div class="flex items-start justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E8] text-[#B45309] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                  ${DW.icon('shield-alert', 'h-5 w-5')}
                </div>
                <div>
                  <h3 id="quiz-delete-policy-title" class="font-display text-lg font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                    Enable quiz attempt deletion in Supabase
                  </h3>
                </div>
              </div>
              <button
                type="button"
                id="dw-policy-close"
                aria-label="Close dialog"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
              >
                ${DW.icon('x', 'h-4 w-4')}
              </button>
            </div>
            <p class="mt-3 text-sm leading-relaxed text-[#756358] dark:text-[#9CA3AF]">
              Your Supabase database currently allows admins to read
              <code class="rounded bg-[#FAF6F3] px-1.5 py-0.5 font-mono text-xs text-[#23150E] dark:bg-[#101115] dark:text-[#FB923C]">public.quiz_attempts</code>
              but has no admin <strong class="text-[#23150E] dark:text-[#F4F5F7]">DELETE</strong>
              policy yet. Run this SQL once in
              <strong class="text-[#23150E] dark:text-[#F4F5F7]">Supabase Dashboard → SQL Editor</strong>:
            </p>
            <pre class="mt-4 overflow-x-auto rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 font-mono text-xs leading-relaxed text-[#23150E] dark:border-[#262932] dark:bg-[#101115] dark:text-[#E2E4E9]">${DW.escapeHtml(QUIZ_ATTEMPTS_DELETE_POLICY_SQL)}</pre>
            <div class="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                id="dw-policy-copy"
                class="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
              >
                ${DW.icon('copy', 'h-4 w-4')}
                <span>Copy SQL</span>
              </button>
              <button
                type="button"
                id="dw-policy-ok"
                class="inline-flex h-10 items-center rounded-xl bg-[#8B3A0E] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
              >OK</button>
            </div>
          </div>
        </div>
      `;
      DW.renderIcons();

      const backdrop = document.getElementById('dw-policy-backdrop');
      const closeBtn = document.getElementById('dw-policy-close');
      const okBtn = document.getElementById('dw-policy-ok');
      const copyBtn = document.getElementById('dw-policy-copy');
      if (backdrop) {
        backdrop.addEventListener('click', function (e) {
          if (e.target === backdrop) closeAll();
        });
      }
      if (closeBtn) closeBtn.addEventListener('click', closeAll);
      if (okBtn) okBtn.addEventListener('click', closeAll);
      if (copyBtn) {
        copyBtn.addEventListener('click', async function () {
          try {
            await navigator.clipboard.writeText(QUIZ_ATTEMPTS_DELETE_POLICY_SQL);
            copyBtn.innerHTML = `${DW.icon('check', 'h-4 w-4 text-[#15803D] dark:text-[#6EE7B7]')}<span>Copied SQL</span>`;
            DW.renderIcons();
            window.setTimeout(function () {
              const btn = document.getElementById('dw-policy-copy');
              if (btn) {
                btn.innerHTML = `${DW.icon('copy', 'h-4 w-4')}<span>Copy SQL</span>`;
                DW.renderIcons();
              }
            }, 2000);
          } catch {
            // ignore clipboard errors
          }
        });
      }
      bindEscape(closeAll);
    }

    function openQuizAttemptDetailModal(opts) {
      const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
      const root = getModalRoot();
      if (!root || !opts || !opts.attempts || opts.attempts.length === 0) return;

      const state = {
        selectedAttemptIdx: 0,
        questionFilter: 'all',
        quizRecord: DW.getCachedDailyQuiz(opts.studyDate),
        detailedAttempts: {},
        loadingQuiz: DW.getCachedDailyQuiz(opts.studyDate) === undefined,
        quizError: '',
        alive: true,
      };

      function parseMaybeJson(value) {
        if (typeof value !== 'string') return value;
        const trimmed = value.trim();
        if (!trimmed || (!trimmed.startsWith('[') && !trimmed.startsWith('{'))) return value;
        try {
          return JSON.parse(trimmed);
        } catch {
          return value;
        }
      }

      function normalizeChoiceToIndex(rawChoice, options) {
        if (rawChoice === null || rawChoice === undefined || rawChoice === '') return null;
        if (typeof rawChoice === 'number' && Number.isInteger(rawChoice)) {
          return rawChoice >= 0 && rawChoice < 4 ? rawChoice : null;
        }
        if (typeof rawChoice === 'string') {
          const trimmed = rawChoice.trim();
          if (/^[0-3]$/.test(trimmed)) return Number(trimmed);
          const letterIdx = OPTION_LETTERS.indexOf(trimmed.toUpperCase());
          if (letterIdx >= 0) return letterIdx;
          const lower = trimmed.toLowerCase();
          const matchedOpt = options.findIndex(function (opt) {
            return String(opt || '').trim().toLowerCase() === lower;
          });
          return matchedOpt >= 0 ? matchedOpt : null;
        }
        if (typeof rawChoice === 'object') {
          const candidate =
            rawChoice.selected !== undefined ? rawChoice.selected :
            rawChoice.selectedIndex !== undefined ? rawChoice.selectedIndex :
            rawChoice.selected_index !== undefined ? rawChoice.selected_index :
            rawChoice.picked !== undefined ? rawChoice.picked :
            rawChoice.answer !== undefined ? rawChoice.answer :
            rawChoice.choice !== undefined ? rawChoice.choice :
            rawChoice.userAnswer !== undefined ? rawChoice.userAnswer :
            rawChoice.user_answer;
          if (candidate !== undefined) return normalizeChoiceToIndex(candidate, options);
        }
        return null;
      }

      function extractAttemptAnswers(attempt, questions) {
        if (!attempt || questions.length === 0) {
          return { hasPerQuestionData: false, pickedIndices: [] };
        }
        const sources = [
          attempt.answers,
          attempt.selected_answers,
          attempt.user_answers,
          attempt.responses,
          attempt.question_results,
          attempt.details,
        ];
        let rawSource;
        for (let i = 0; i < sources.length; i++) {
          const parsed = parseMaybeJson(sources[i]);
          if (parsed !== null && parsed !== undefined) {
            rawSource = parsed;
            break;
          }
        }
        if (rawSource === null || rawSource === undefined) {
          return { hasPerQuestionData: false, pickedIndices: [] };
        }
        if (Array.isArray(rawSource)) {
          if (rawSource.length === 0) return { hasPerQuestionData: false, pickedIndices: [] };
          const mapped = questions.map(function (q, idx) {
            const qOpts = Array.isArray(q.options) ? q.options : [];
            const byIndexObj = rawSource.find(function (entry) {
              return (
                entry &&
                typeof entry === 'object' &&
                !Array.isArray(entry) &&
                Number(
                  entry.questionIndex !== undefined ? entry.questionIndex :
                  entry.question_index !== undefined ? entry.question_index :
                  entry.index
                ) === idx
              );
            });
            const item = byIndexObj !== undefined ? byIndexObj : rawSource[idx];
            return normalizeChoiceToIndex(item, qOpts);
          });
          return { hasPerQuestionData: mapped.some(function (v) { return v !== null; }), pickedIndices: mapped };
        }
        if (typeof rawSource === 'object') {
          if (Object.keys(rawSource).length === 0) return { hasPerQuestionData: false, pickedIndices: [] };
          const mapped = questions.map(function (q, idx) {
            const qOpts = Array.isArray(q.options) ? q.options : [];
            const rawVal =
              rawSource[String(idx)] !== undefined ? rawSource[String(idx)] :
              rawSource[`q${idx}`] !== undefined ? rawSource[`q${idx}`] :
              rawSource[`q${idx + 1}`] !== undefined ? rawSource[`q${idx + 1}`] :
              rawSource[String(idx + 1)];
            return normalizeChoiceToIndex(rawVal, qOpts);
          });
          return { hasPerQuestionData: mapped.some(function (v) { return v !== null; }), pickedIndices: mapped };
        }
        return { hasPerQuestionData: false, pickedIndices: [] };
      }

      function closeDetailModal() {
        state.alive = false;
        closeAll();
      }

      function renderModal() {
        if (!state.alive) return;
        const attempts = opts.attempts;
        const safeAttemptIdx = attempts.length > 0 ? Math.min(state.selectedAttemptIdx, attempts.length - 1) : 0;
        const baseAttempt = attempts[safeAttemptIdx];
        const activeAttempt = (baseAttempt && baseAttempt.id && state.detailedAttempts[baseAttempt.id]) || baseAttempt;
        if (!activeAttempt) {
          closeDetailModal();
          return;
        }

        const questions = Array.isArray(state.quizRecord && state.quizRecord.questions)
          ? state.quizRecord.questions
          : [];
        const extracted = extractAttemptAnswers(activeAttempt, questions);
        const hasPerQuestionData = extracted.hasPerQuestionData;
        const pickedIndices = extracted.pickedIndices;
        const missedCountFromAttempt = Math.max(
          0,
          Number(activeAttempt.total_questions || 0) - Number(activeAttempt.correct_answers || 0)
        );
        const missedQuestionsCount = !hasPerQuestionData
          ? missedCountFromAttempt
          : questions.filter(function (q, idx) {
              return pickedIndices[idx] === null || pickedIndices[idx] !== Number(q.correct);
            }).length;

        const allIndices = questions.map(function (_, idx) { return idx; });
        const visibleIndices =
          !hasPerQuestionData || state.questionFilter === 'all'
            ? allIndices
            : allIndices.filter(function (idx) {
                return pickedIndices[idx] === null || pickedIndices[idx] !== Number(questions[idx].correct);
              });

        const activeAttemptLabel = safeAttemptIdx === 0 ? 'Initial attempt' : `Retake ${safeAttemptIdx}`;
        const displayChapter =
          (state.quizRecord && state.quizRecord.chapter_reference) ||
          activeAttempt.chapter_reference ||
          opts.chapterReference ||
          'Daily Bible Quiz';
        const submittedText = DW.formatAttemptTime(activeAttempt.created_at);

        const switcherHtml =
          attempts.length > 1
            ? `<div class="mb-3 flex flex-wrap items-center gap-2">
                 ${attempts
                   .map(function (att, idx) {
                     const label = idx === 0 ? 'Initial attempt' : `Retake ${idx}`;
                     const active = idx === safeAttemptIdx;
                     return `<button type="button" data-att-idx="${idx}" class="dw-att-tab inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
                       active
                         ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                         : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#E2E4E9] dark:hover:bg-[#282C36]'
                     }"><span>${DW.escapeHtml(label)}</span><span class="opacity-85">(${att.score}%)</span></button>`;
                   })
                   .join('')}
               </div>`
            : '';

        let bodyHtml = '';
        if (state.loadingQuiz) {
          bodyHtml = `<div class="py-12 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading quiz questions…</div>`;
        } else if (state.quizError) {
          bodyHtml = `<div class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#B91C1C] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">${DW.escapeHtml(state.quizError)}</div>`;
        } else if (questions.length === 0) {
          bodyHtml = `
            <div class="flex flex-col items-center justify-center py-12 text-center">
              ${DW.icon('help-circle', 'h-8 w-8 text-[#B0A095]')}
              <p class="mt-3 text-sm text-[#756358] dark:text-[#9CA3AF]">
                No saved quiz questions were found in the quiz bank for ${DW.escapeHtml(opts.studyDate)}.
              </p>
            </div>
          `;
        } else {
          const headerStrip = hasPerQuestionData
            ? `<div class="flex flex-wrap items-center justify-between gap-2">
                 <p class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                   Comparing what <strong class="text-[#23150E] dark:text-[#F4F5F7]">${DW.escapeHtml(opts.username)}</strong> picked against the correct answers.
                 </p>
                 <div class="flex items-center gap-1.5">
                   <button type="button" data-qfilter="all" class="dw-qfilter-btn h-8 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
                     state.questionFilter === 'all'
                       ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                       : 'border-[#E7DCD4] bg-[#FAF6F3] text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#E2E4E9] dark:hover:bg-[#282C36]'
                   }">All (${questions.length})</button>
                   <button type="button" data-qfilter="missed" class="dw-qfilter-btn h-8 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
                     state.questionFilter === 'missed'
                       ? 'border-[#B91C1C] bg-[#B91C1C] text-white dark:border-[#EF4444] dark:bg-[#EF4444]'
                       : 'border-[#E7DCD4] bg-[#FAF6F3] text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#E2E4E9] dark:hover:bg-[#282C36]'
                   }">Missed (${missedQuestionsCount})</button>
                 </div>
               </div>`
            : `<div class="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs leading-relaxed text-[#92400E] dark:border-[#F59E0B]/30 dark:bg-[#F59E0B]/10 dark:text-[#FCD34D]">
                 ${DW.icon('alert-circle', 'mt-0.5 h-4 w-4 shrink-0')}
                 <div>
                   <p class="font-semibold">Per-question picks were not recorded for this attempt</p>
                   <p class="mt-0.5 opacity-90">
                     This record stores the score summary (${activeAttempt.correct_answers} correct, ${missedCountFromAttempt} missed out of ${activeAttempt.total_questions}). The day's quiz questions and correct answers are shown below.
                   </p>
                 </div>
               </div>`;

          const questionsHtml =
            visibleIndices.length === 0
              ? `<div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-6 text-center text-sm text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                   No missed questions in this attempt — every question was answered correctly.
                 </div>`
              : visibleIndices
                  .map(function (idx) {
                    const item = questions[idx];
                    const qOpts = Array.isArray(item.options) ? item.options : [];
                    const correctIdx = Number(item.correct);
                    const pickedIdx = hasPerQuestionData ? pickedIndices[idx] : null;
                    const isCorrect = hasPerQuestionData && pickedIdx !== null && pickedIdx === correctIdx;
                    const isMissed = hasPerQuestionData && !isCorrect;

                    const optionsHtml = OPTION_LETTERS.map(function (letter, optIdx) {
                      const isOptionCorrect = correctIdx === optIdx;
                      const isOptionPicked = hasPerQuestionData && pickedIdx === optIdx;
                      let boxClass = 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#E2E4E9]';
                      if (isOptionCorrect) {
                        boxClass = 'border-[#86EFAC] bg-[#F0FDF4] font-semibold text-[#166534] dark:border-[#10B981]/35 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]';
                      } else if (isOptionPicked) {
                        boxClass = 'border-[#FCA5A5] bg-[#FEF2F2] font-semibold text-[#991B1B] dark:border-[#EF4444]/40 dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]';
                      }
                      let badgeHtml = '';
                      if (isOptionCorrect && isOptionPicked) {
                        badgeHtml = `<span class="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">${DW.icon('check-circle-2', 'h-3.5 w-3.5')}<span>Picked · Correct</span></span>`;
                      } else if (isOptionPicked) {
                        badgeHtml = `<span class="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">${DW.icon('x-circle', 'h-3.5 w-3.5')}<span>Picked</span></span>`;
                      } else if (isOptionCorrect) {
                        badgeHtml = `<span class="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">${DW.icon('check-circle-2', 'h-3.5 w-3.5')}<span>Correct</span></span>`;
                      }
                      return `
                        <div class="flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed ${boxClass}">
                          <span class="min-w-0 break-words">
                            <span class="mr-1.5 font-bold">${letter}.</span>
                            ${DW.escapeHtml(qOpts[optIdx] || '—')}
                          </span>
                          ${badgeHtml}
                        </div>
                      `;
                    }).join('');

                    return `
                      <section class="rounded-xl border p-4 ${
                        isMissed
                          ? 'border-[#FECACA] bg-[#FEF2F2]/55 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/8'
                          : 'border-[#EFE5DD] bg-[#FAF6F3] dark:border-[#262932] dark:bg-[#101115]'
                      }">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="flex items-center gap-2">
                            <h3 class="text-xs font-semibold tracking-wide text-[#8B3A0E] uppercase tabular-nums dark:text-[#FB923C]">
                              Question ${idx + 1} of ${questions.length}
                            </h3>
                            ${
                              hasPerQuestionData
                                ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold ${
                                    isCorrect ? 'text-[#15803D] dark:text-[#6EE7B7]' : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                                  }">
                                    ${DW.icon(isCorrect ? 'check-circle-2' : 'x-circle', 'h-3.5 w-3.5')}
                                    <span>${isCorrect ? 'Correct' : pickedIdx === null ? 'Missed (no answer)' : 'Missed'}</span>
                                  </span>`
                                : ''
                            }
                          </div>
                          ${
                            item.reference
                              ? `<span class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(item.reference)}</span>`
                              : ''
                          }
                        </div>
                        <p class="mt-2 text-[15px] font-semibold leading-relaxed text-[#23150E] dark:text-[#F4F5F7]">
                          ${DW.escapeHtml(item.question || 'Untitled question')}
                        </p>
                        <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">${optionsHtml}</div>
                        ${
                          item.explanation && item.explanation.trim()
                            ? `<p class="mt-3 border-t border-[#EAE0D8] pt-2.5 text-xs leading-relaxed text-[#756358] dark:border-[#23262F] dark:text-[#9CA3AF]">
                                 <strong class="font-semibold text-[#542407] dark:text-[#FB923C]">Explanation:</strong>
                                 ${DW.escapeHtml(item.explanation)}
                               </p>`
                            : ''
                        }
                      </section>
                    `;
                  })
                  .join('');

          bodyHtml = headerStrip + questionsHtml;
        }

        root.innerHTML = `
          <div
            id="dw-attempt-detail-backdrop"
            class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quiz-attempt-modal-title"
          >
            <div class="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
              <div class="flex items-start justify-between gap-4 border-b border-[#E7DCD4] px-6 py-5 dark:border-[#262932]">
                <div class="min-w-0">
                  <p class="text-xs font-medium tracking-wide text-[#8B3A0E] dark:text-[#FB923C]">
                    Quiz Attempt Review · ${DW.escapeHtml(opts.studyDate)}
                  </p>
                  <h2 id="quiz-attempt-modal-title" class="mt-1 truncate font-display text-xl font-bold text-[#23150E] dark:text-[#F4F5F7]">
                    ${DW.escapeHtml(opts.username)}
                    ${
                      opts.fullName
                        ? `<span class="ml-2 text-sm font-normal text-[#756358] dark:text-[#9CA3AF]">(${DW.escapeHtml(opts.fullName)})</span>`
                        : ''
                    }
                  </h2>
                  <p class="mt-1 text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                    ${DW.escapeHtml(displayChapter)}${submittedText ? ` · Submitted ${DW.escapeHtml(submittedText)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  id="dw-attempt-detail-close"
                  aria-label="Close attempt review"
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
                >
                  ${DW.icon('x', 'h-5 w-5')}
                </button>
              </div>
              <div class="border-b border-[#EFE5DD] bg-[#FAF6F3] px-6 py-4 dark:border-[#23262F] dark:bg-[#101115]">
                ${switcherHtml}
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                    <div>
                      <span class="text-[#756358] dark:text-[#9CA3AF]">Score: </span>
                      <strong class="font-display text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">${activeAttempt.score}%</strong>
                    </div>
                    <div>
                      <span class="text-[#756358] dark:text-[#9CA3AF]">Correct: </span>
                      <strong class="font-semibold text-[#15803D] dark:text-[#6EE7B7]">${activeAttempt.correct_answers}/${activeAttempt.total_questions}</strong>
                    </div>
                    <div>
                      <span class="text-[#756358] dark:text-[#9CA3AF]">Missed: </span>
                      <strong class="font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">${missedCountFromAttempt}</strong>
                    </div>
                    <span class="inline-flex items-center gap-1 font-semibold ${
                      activeAttempt.passed ? 'text-[#15803D] dark:text-[#6EE7B7]' : 'text-[#B45309] dark:text-[#FCD34D]'
                    }">
                      ${DW.icon(activeAttempt.passed ? 'check-circle-2' : 'rotate-ccw', 'h-3.5 w-3.5')}
                      <span>${activeAttempt.passed ? 'PASSED' : 'RETAKE NEEDED'}</span>
                    </span>
                  </div>
                  ${
                    opts.onDeleteAttempt
                      ? `<button type="button" id="dw-attempt-delete-btn" class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20">
                           ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                           <span>${attempts.length > 1 ? `Delete ${DW.escapeHtml(activeAttemptLabel.toLowerCase())}` : 'Delete attempt'}</span>
                         </button>`
                      : ''
                  }
                </div>
              </div>
              <div class="flex-1 space-y-4 overflow-y-auto px-6 py-5">${bodyHtml}</div>
            </div>
          </div>
        `;
        DW.renderIcons();

        const backdrop = document.getElementById('dw-attempt-detail-backdrop');
        const closeBtn = document.getElementById('dw-attempt-detail-close');
        const deleteBtn = document.getElementById('dw-attempt-delete-btn');
        if (backdrop) {
          backdrop.addEventListener('click', function (e) {
            if (e.target === backdrop) closeDetailModal();
          });
        }
        if (closeBtn) closeBtn.addEventListener('click', closeDetailModal);
        if (deleteBtn && opts.onDeleteAttempt) {
          deleteBtn.addEventListener('click', function () {
            opts.onDeleteAttempt(activeAttempt, activeAttemptLabel);
          });
        }
        root.querySelectorAll('.dw-att-tab').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.selectedAttemptIdx = Number(btn.getAttribute('data-att-idx'));
            renderModal();
          });
        });
        root.querySelectorAll('.dw-qfilter-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.questionFilter = btn.getAttribute('data-qfilter');
            renderModal();
          });
        });
        bindEscape(closeDetailModal);
      }

      renderModal();

      const attemptIds = opts.attempts.map(function (a) { return a.id; }).filter(Boolean);
      Promise.all([
        DW.fetchDailyQuizCached(opts.studyDate),
        attemptIds.length
          ? DW.sb.from('quiz_attempts').select('*').in('id', attemptIds)
          : Promise.resolve({ data: null, error: null }),
      ])
        .then(function (results) {
          if (!state.alive) return;
          state.quizRecord = results[0];
          const detailsRes = results[1];
          if (!detailsRes.error && Array.isArray(detailsRes.data)) {
            const map = {};
            detailsRes.data.forEach(function (row) {
              if (row && row.id) map[row.id] = row;
            });
            state.detailedAttempts = map;
          }
          state.loadingQuiz = false;
          renderModal();
        })
        .catch(function (err) {
          if (!state.alive) return;
          state.quizError = err instanceof Error ? err.message : 'Unable to load quiz questions.';
          if (state.quizRecord === undefined) state.quizRecord = null;
          state.loadingQuiz = false;
          renderModal();
        });
    }

    return {
      closeAll: closeAll,
      openConfirm: openConfirm,
      openStudyPreview: openStudyPreview,
      openQuizPreview: openQuizPreview,
      openQuizDeletePolicyModal: openQuizDeletePolicyModal,
      openQuizAttemptDetailModal: openQuizAttemptDetailModal,
    };
  })();
})(window);
