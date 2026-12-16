(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.CommunityPage = {
    mount: function (container, ctx) {
      let alive = true;
      let reflections = [];
      let loading = false;
      let searchQuery = '';
      let visibilityFilter = 'all';
      let selectedReflection = null;
      let togglingId = null;
      let selectedIds = new Set();
      let bulkBusy = false;

      function getFilteredReflections() {
        const q = searchQuery.trim().toLowerCase();
        return reflections.filter(function (row) {
          if (visibilityFilter === 'public' && !row.is_public) return false;
          if (visibilityFilter === 'private' && row.is_public) return false;
          if (!q) return true;
          return [row.authorName, row.authorUsername, row.chapter_reference, row.content]
            .join(' ')
            .toLowerCase()
            .includes(q);
        });
      }

      function closeReflectionModal() {
        selectedReflection = null;
        renderReflectionModal();
      }

      function toggleVisibility(row) {
        if (!row || togglingId) return;
        const confirmAction = (ctx && ctx.onAskConfirm) || (DW.Modals && DW.Modals.openConfirm);
        if (typeof confirmAction !== 'function') return;
        const nextPublic = !row.is_public;
        confirmAction({
          title: nextPublic ? 'Make reflection public?' : 'Make reflection private?',
          message: nextPublic
            ? `Make ${row.authorName}'s reflection visible to all members in the community feed?`
            : `Hide ${row.authorName}'s reflection from the public community feed?`,
          acceptLabel: nextPublic ? 'Make public' : 'Make private',
          tone: nextPublic ? 'success' : 'primary',
          onConfirm: async function () {
            togglingId = row.id;
            renderTable();
            if (selectedReflection && selectedReflection.id === row.id) {
              renderReflectionModal();
            }
            try {
              const { error } = await DW.sb
                .from('reflections')
                .update({ is_public: nextPublic })
                .eq('id', row.id);
              if (error) throw error;
              ctx.onNotice(
                nextPublic ? 'Reflection is now public.' : 'Reflection is now private.'
              );
              await loadCommunity();
            } finally {
              togglingId = null;
              if (alive) {
                renderTable();
                if (selectedReflection) renderReflectionModal();
              }
            }
          },
        });
      }

      function askDeleteReflection(row) {
        if (!row) return;
        const confirmAction = (ctx && ctx.onAskConfirm) || (DW.Modals && DW.Modals.openConfirm);
        if (typeof confirmAction !== 'function') return;
        confirmAction({
          title: 'Delete this reflection?',
          message:
            'This permanently removes the member reflection and its likes. This cannot be undone.',
          acceptLabel: 'Delete reflection',
          onConfirm: async function () {
            const { error } = await DW.sb.from('reflections').delete().eq('id', row.id);
            if (error) throw error;
            if (selectedReflection && selectedReflection.id === row.id) {
              selectedReflection = null;
              renderReflectionModal();
            }
            ctx.onNotice('Reflection deleted.');
            await loadCommunity();
          },
        });
      }

      function renderReflectionModal() {
        const modalRoot = document.getElementById('dw-comm-modal-root');
        if (!modalRoot) return;
        if (!selectedReflection) {
          modalRoot.innerHTML = '';
          return;
        }

        const row = selectedReflection;
        const isBusy = togglingId === row.id;
        const timestamp =
          (typeof DW.formatAttemptTime === 'function' && DW.formatAttemptTime(row.created_at)) ||
          DW.formatShortDate(row.created_at);

        modalRoot.innerHTML = `
          <div
            id="dw-comm-modal-backdrop"
            class="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dw-comm-modal-title"
          >
            <div class="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
              <div class="flex items-start justify-between gap-3 border-b border-[#F1E7DF] px-5 py-4 dark:border-[#23262F] sm:px-6">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 id="dw-comm-modal-title" class="truncate font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                      ${DW.escapeHtml(row.authorName)}
                    </h3>
                    <span class="rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      row.is_public
                        ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                        : 'bg-[#F3ECE7] text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]'
                    }">${row.is_public ? 'Public' : 'Private'}</span>
                  </div>
                  <p class="mt-0.5 truncate text-xs text-[#756358] dark:text-[#9CA3AF]">
                    ${row.authorUsername ? `@${DW.escapeHtml(row.authorUsername)} · ` : ''}${DW.escapeHtml(row.chapter_reference || 'No chapter')} · ${DW.escapeHtml(timestamp)}
                  </p>
                </div>
                <button
                  type="button"
                  id="dw-comm-modal-close"
                  aria-label="Close reflection"
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#756358] hover:bg-[#FAF6F3] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] sm:h-9 sm:w-9"
                >
                  ${DW.icon('x', 'h-4 w-4')}
                </button>
              </div>

              <div class="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
                <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/60 p-4 dark:border-[#262932] dark:bg-[#101115]">
                  <p class="whitespace-pre-wrap break-words text-sm leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">
                    ${DW.escapeHtml(row.content)}
                  </p>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-[#756358] dark:text-[#9CA3AF]">
                  <span class="inline-flex items-center gap-1.5 font-medium tabular-nums">
                    ${DW.icon('heart', 'h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]')}
                    <span>${row.likesCount} like${row.likesCount === 1 ? '' : 's'}</span>
                  </span>
                  <span class="font-medium text-[#542407] dark:text-[#F4F5F7]">
                    ${DW.escapeHtml(row.chapter_reference || '—')}
                  </span>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F1E7DF] bg-[#FAF6F3]/50 px-5 py-3.5 dark:border-[#23262F] dark:bg-[#101115]/60 sm:px-6">
                <button
                  type="button"
                  id="dw-comm-modal-toggle"
                  ${isBusy ? 'disabled' : ''}
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    row.is_public
                      ? 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]'
                      : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                  }"
                >
                  ${DW.icon(row.is_public ? 'eye-off' : 'eye', 'h-3.5 w-3.5')}
                  <span>${row.is_public ? 'Make private' : 'Make public'}</span>
                </button>

                <button
                  type="button"
                  id="dw-comm-modal-delete"
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                >
                  ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                  <span>Delete reflection</span>
                </button>
              </div>
            </div>
          </div>
        `;
        DW.renderIcons();

        const backdrop = document.getElementById('dw-comm-modal-backdrop');
        const closeBtn = document.getElementById('dw-comm-modal-close');
        const toggleBtn = document.getElementById('dw-comm-modal-toggle');
        const deleteBtn = document.getElementById('dw-comm-modal-delete');

        if (backdrop) {
          backdrop.addEventListener('click', function (e) {
            if (e.target === backdrop) closeReflectionModal();
          });
        }
        if (closeBtn) closeBtn.addEventListener('click', closeReflectionModal);
        if (toggleBtn) {
          toggleBtn.addEventListener('click', function () {
            toggleVisibility(row);
          });
        }
        if (deleteBtn) {
          deleteBtn.addEventListener('click', function () {
            askDeleteReflection(row);
          });
        }
      }

      function handleBulkVisibility(nextPublic) {
        const ids = [...selectedIds];
        if (!ids.length || bulkBusy) return;
        const confirmAction = (ctx && ctx.onAskConfirm) || (DW.Modals && DW.Modals.openConfirm);
        if (typeof confirmAction !== 'function') return;
        confirmAction({
          title: nextPublic ? 'Make selected reflections public?' : 'Make selected reflections private?',
          message: `Update visibility for ${ids.length} selected reflection(s)?`,
          acceptLabel: nextPublic ? 'Make public' : 'Make private',
          tone: nextPublic ? 'success' : 'primary',
          onConfirm: async function () {
            bulkBusy = true;
            renderTable();
            try {
              const { error } = await DW.sb
                .from('reflections')
                .update({ is_public: nextPublic })
                .in('id', ids);
              if (error) throw error;
              selectedIds = new Set();
              ctx.onNotice(
                nextPublic
                  ? `${ids.length} reflection(s) are now public.`
                  : `${ids.length} reflection(s) are now private.`
              );
              await loadCommunity();
            } finally {
              bulkBusy = false;
              if (alive) renderTable();
            }
          },
        });
      }

      function handleBulkDelete() {
        const ids = [...selectedIds];
        if (!ids.length || bulkBusy) return;
        const confirmAction = (ctx && ctx.onAskConfirm) || (DW.Modals && DW.Modals.openConfirm);
        if (typeof confirmAction !== 'function') return;
        confirmAction({
          title: 'Delete selected reflections?',
          message: `Permanently delete ${ids.length} reflection(s) and their likes? This cannot be undone.`,
          acceptLabel: 'Delete selected',
          onConfirm: async function () {
            bulkBusy = true;
            renderTable();
            try {
              const { error } = await DW.sb.from('reflections').delete().in('id', ids);
              if (error) throw error;
              if (selectedReflection && selectedIds.has(selectedReflection.id)) {
                selectedReflection = null;
                renderReflectionModal();
              }
              selectedIds = new Set();
              ctx.onNotice(`${ids.length} reflection(s) deleted.`);
              await loadCommunity();
            } finally {
              bulkBusy = false;
              if (alive) renderTable();
            }
          },
        });
      }

      function renderTable() {
        if (!alive) return;
        const filtered = getFilteredReflections();
        const allChecked =
          filtered.length > 0 &&
          filtered.every(function (row) { return selectedIds.has(row.id); });

        const countEl = document.getElementById('dw-comm-count');
        const selCountEl = document.getElementById('dw-comm-selected-count');
        const allCheckEl = document.getElementById('dw-comm-select-all');
        const bulkPublicBtn = document.getElementById('dw-comm-bulk-public');
        const bulkPrivateBtn = document.getElementById('dw-comm-bulk-private');
        const bulkDeleteBtn = document.getElementById('dw-comm-bulk-delete');
        const tbody = document.getElementById('dw-comm-tbody');
        const mobileList = document.getElementById('dw-comm-mobile');

        if (countEl) {
          countEl.textContent = `${filtered.length} reflection${filtered.length === 1 ? '' : 's'}`;
        }
        if (selCountEl) selCountEl.textContent = `${selectedIds.size} selected`;
        if (allCheckEl) allCheckEl.checked = allChecked;
        const disableBulk = selectedIds.size === 0 || bulkBusy;
        if (bulkPublicBtn) bulkPublicBtn.disabled = disableBulk;
        if (bulkPrivateBtn) bulkPrivateBtn.disabled = disableBulk;
        if (bulkDeleteBtn) bulkDeleteBtn.disabled = disableBulk;
        if (!tbody || !mobileList) return;

        if (loading) {
          tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading reflections…</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading reflections…</p>`;
          return;
        }
        if (filtered.length === 0) {
          tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">No reflections match this selection.</td></tr>`;
          mobileList.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">No reflections match this selection.</p>`;
          return;
        }

        mobileList.innerHTML = filtered
          .map(function (row) {
            const isBusy = togglingId === row.id || bulkBusy;
            const checked = selectedIds.has(row.id);
            return `
              <article class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/55 p-3 dark:border-[#262932] dark:bg-[#101115]/75">
                <div class="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    data-ref-id="${DW.escapeHtml(row.id)}"
                    ${checked ? 'checked' : ''}
                    aria-label="Select reflection by ${DW.escapeHtml(row.authorName)}"
                    class="dw-comm-cb mt-0.5 h-4 w-4 shrink-0 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <p class="truncate text-xs font-bold text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(row.authorName)}</p>
                        <p class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                          ${row.authorUsername ? `@${DW.escapeHtml(row.authorUsername)} · ` : ''}${DW.escapeHtml(row.chapter_reference || '—')}
                        </p>
                      </div>
                      <span class="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        row.is_public
                          ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                          : 'bg-[#F3ECE7] text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]'
                      }">${row.is_public ? 'Public' : 'Private'}</span>
                    </div>
                    <p class="mt-2 line-clamp-3 break-words text-xs leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">
                      ${DW.escapeHtml(row.content)}
                    </p>
                    <div class="mt-2 flex items-center justify-between text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                      <span class="inline-flex items-center gap-1 tabular-nums">
                        ${DW.icon('heart', 'h-3 w-3 text-[#8B3A0E] dark:text-[#FB923C]')}
                        <span>${row.likesCount}</span>
                      </span>
                      <span class="tabular-nums">${DW.escapeHtml(DW.formatShortDate(row.created_at))}</span>
                    </div>
                    <div class="mt-2.5 grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        data-ref-id="${DW.escapeHtml(row.id)}"
                        class="dw-comm-view inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2 text-[11px] font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C]"
                      >
                        ${DW.icon('book-open', 'h-3 w-3')}
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        data-ref-id="${DW.escapeHtml(row.id)}"
                        ${isBusy ? 'disabled' : ''}
                        class="dw-comm-toggle inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold disabled:opacity-50 ${
                          row.is_public
                            ? 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                            : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                        }"
                      >
                        ${DW.icon(row.is_public ? 'eye-off' : 'eye', 'h-3 w-3')}
                        <span>${row.is_public ? 'Private' : 'Public'}</span>
                      </button>
                      <button
                        type="button"
                        data-ref-id="${DW.escapeHtml(row.id)}"
                        class="dw-comm-delete inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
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
          .map(function (row) {
            const isBusy = togglingId === row.id || bulkBusy;
            const checked = selectedIds.has(row.id);
            return `
              <tr class="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]">
                <td class="px-4 py-3.5 align-top">
                  <input
                    type="checkbox"
                    data-ref-id="${DW.escapeHtml(row.id)}"
                    ${checked ? 'checked' : ''}
                    aria-label="Select reflection by ${DW.escapeHtml(row.authorName)}"
                    class="dw-comm-cb mt-0.5 h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
                  />
                </td>
                <td class="whitespace-nowrap px-4 py-3.5 align-top">
                  <p class="font-medium text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(row.authorName)}</p>
                  ${
                    row.authorUsername
                      ? `<p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">@${DW.escapeHtml(row.authorUsername)}</p>`
                      : ''
                  }
                </td>
                <td class="min-w-[260px] max-w-md px-4 py-3.5 align-top leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">
                  <p class="line-clamp-3 break-words">${DW.escapeHtml(row.content)}</p>
                </td>
                <td class="whitespace-nowrap px-4 py-3.5 align-top">
                  <p class="font-medium text-[#542407] dark:text-[#F4F5F7]">${DW.escapeHtml(row.chapter_reference || '—')}</p>
                  <p class="mt-0.5 text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(DW.formatShortDate(row.created_at))}</p>
                </td>
                <td class="whitespace-nowrap px-4 py-3.5 text-right align-top tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                  ${row.likesCount}
                </td>
                <td class="whitespace-nowrap px-4 py-3.5 align-top">
                  <span class="inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    row.is_public
                      ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                      : 'bg-[#F3ECE7] text-[#756358] dark:bg-[#1F2229] dark:text-[#9CA3AF]'
                  }">${row.is_public ? 'Public' : 'Private'}</span>
                </td>
                <td class="whitespace-nowrap px-4 py-3.5 text-right align-top">
                  <div class="inline-flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      data-ref-id="${DW.escapeHtml(row.id)}"
                      class="dw-comm-view inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#8B3A0E] transition-colors hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
                    >
                      ${DW.icon('book-open', 'h-3.5 w-3.5 shrink-0')}
                      <span>View</span>
                    </button>
                    <button
                      type="button"
                      data-ref-id="${DW.escapeHtml(row.id)}"
                      ${isBusy ? 'disabled' : ''}
                      class="dw-comm-toggle inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        row.is_public
                          ? 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]'
                          : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                      }"
                    >
                      ${DW.icon(row.is_public ? 'eye-off' : 'eye', 'h-3.5 w-3.5 shrink-0')}
                      <span>${row.is_public ? 'Make private' : 'Make public'}</span>
                    </button>
                    <button
                      type="button"
                      data-ref-id="${DW.escapeHtml(row.id)}"
                      class="dw-comm-delete inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                    >
                      ${DW.icon('trash-2', 'h-3.5 w-3.5 shrink-0')}
                      <span>Delete</span>
                    </button>
                  </div>
                </td>
              </tr>
            `;
          })
          .join('');
        DW.renderIcons();

        container.querySelectorAll('.dw-comm-cb').forEach(function (cb) {
          cb.addEventListener('change', function (e) {
            const id = cb.getAttribute('data-ref-id');
            if (e.target.checked) selectedIds.add(id);
            else selectedIds.delete(id);
            renderTable();
          });
        });

        container.querySelectorAll('.dw-comm-view').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const id = btn.getAttribute('data-ref-id');
            const row = reflections.find(function (r) { return r.id === id; });
            if (!row) return;
            selectedReflection = row;
            renderReflectionModal();
          });
        });

        container.querySelectorAll('.dw-comm-toggle').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const id = btn.getAttribute('data-ref-id');
            const row = reflections.find(function (r) { return r.id === id; });
            if (row) toggleVisibility(row);
          });
        });

        container.querySelectorAll('.dw-comm-delete').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const id = btn.getAttribute('data-ref-id');
            const row = reflections.find(function (r) { return r.id === id; });
            if (row) askDeleteReflection(row);
          });
        });
      }

      async function loadCommunity() {
        loading = true;
        renderTable();
        try {
          const { data, error } = await DW.sb
            .from('reflections')
            .select('id,user_id,content,chapter_reference,is_public,created_at')
            .order('created_at', { ascending: false })
            .limit(150);
          if (error) throw error;

          const rows = data || [];
          const userIds = [...new Set(rows.map(function (x) { return x.user_id; }).filter(Boolean))];
          const reflectionIds = rows.map(function (x) { return x.id; });

          const results = await Promise.all([
            userIds.length
              ? DW.sb.from('profiles').select('id,username,full_name').in('id', userIds)
              : Promise.resolve({ data: [], error: null }),
            reflectionIds.length
              ? DW.sb.from('reflection_likes').select('reflection_id').in('reflection_id', reflectionIds)
              : Promise.resolve({ data: [], error: null }),
          ]);
          const profilesRes = results[0];
          const likesRes = results[1];
          if (profilesRes.error) throw profilesRes.error;
          if (likesRes.error) throw likesRes.error;
          if (!alive) return;

          const profileMap = new Map(
            (profilesRes.data || []).map(function (p) {
              return [p.id, p];
            })
          );
          const likes = new Map();
          (likesRes.data || []).forEach(function (l) {
            likes.set(l.reflection_id, (likes.get(l.reflection_id) || 0) + 1);
          });

          reflections = rows.map(function (x) {
            const p = profileMap.get(x.user_id) || {};
            return Object.assign({}, x, {
              authorName: p.full_name || p.username || 'Reader',
              authorUsername: p.username || '',
              likesCount: likes.get(x.id) || 0,
            });
          });
          const validIds = new Set(reflections.map(function (r) { return r.id; }));
          selectedIds = new Set([...selectedIds].filter(function (id) { return validIds.has(id); }));

          if (selectedReflection) {
            selectedReflection =
              reflections.find(function (r) { return r.id === selectedReflection.id; }) || null;
          }
        } catch (err) {
          if (alive) {
            ctx.onNotice(
              err instanceof Error ? err.message : 'Unable to load community reflections.',
              true
            );
          }
        } finally {
          if (alive) {
            loading = false;
            renderTable();
            if (selectedReflection) renderReflectionModal();
          }
        }
      }

      function onWindowKeyDown(e) {
        if (e.key !== 'Escape' || !selectedReflection) return;
        if (document.getElementById('dw-confirm-backdrop')) return;
        closeReflectionModal();
      }
      window.addEventListener('keydown', onWindowKeyDown);

      container.innerHTML = `
        <div class="space-y-4 sm:space-y-5">
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
              <div>
                <h2 class="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">Community reflections</h2>
                <p class="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">Review, read, moderate visibility, or delete member reflections.</p>
              </div>
              <span id="dw-comm-count" class="text-xs font-semibold tabular-nums text-[#756358] dark:text-[#9CA3AF]">0 reflections</span>
            </div>

            <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
              <label class="space-y-1.5 sm:col-span-8">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Search reflections</span>
                <div class="relative">
                  ${DW.icon('search', 'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]')}
                  <input type="search" id="dw-comm-search" placeholder="Member name, chapter or reflection text" class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]" />
                </div>
              </label>
              <label class="space-y-1.5 sm:col-span-4">
                <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Visibility</span>
                <select id="dw-comm-vis" class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]">
                  <option value="all">All reflections</option>
                  <option value="public">Public only</option>
                  <option value="private">Private only</option>
                </select>
              </label>
            </div>

            <div class="mt-4 flex flex-col gap-2.5 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
              <div class="flex items-center justify-between gap-3 sm:justify-start">
                <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                  <input type="checkbox" id="dw-comm-select-all" class="h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                  <span>Select all shown</span>
                </label>
                <span id="dw-comm-selected-count" class="text-xs font-medium tabular-nums text-[#756358] dark:text-[#9CA3AF]">0 selected</span>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" id="dw-comm-bulk-public" disabled class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 text-xs font-semibold text-[#166534] hover:bg-[#DCFCE7] disabled:opacity-45 dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]">
                  ${DW.icon('eye', 'h-3.5 w-3.5')}
                  <span>Make public</span>
                </button>
                <button type="button" id="dw-comm-bulk-private" disabled class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7]">
                  ${DW.icon('eye-off', 'h-3.5 w-3.5')}
                  <span>Make private</span>
                </button>
                <button type="button" id="dw-comm-bulk-delete" disabled class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">
                  ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                  <span>Delete selected</span>
                </button>
              </div>
            </div>

            <div id="dw-comm-mobile" class="mt-3 space-y-2.5 sm:hidden"></div>

            <div class="mt-4 hidden overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932] sm:block">
              <table class="w-full min-w-[840px] border-collapse text-left text-sm">
                <thead>
                  <tr class="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                    <th class="w-10 px-4 py-3">Sel</th>
                    <th class="px-4 py-3">Member</th>
                    <th class="px-4 py-3">Reflection</th>
                    <th class="px-4 py-3">Chapter</th>
                    <th class="px-4 py-3 text-right">Likes</th>
                    <th class="px-4 py-3">Visibility</th>
                    <th class="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody id="dw-comm-tbody" class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]"></tbody>
              </table>
            </div>
          </section>

          <div id="dw-comm-modal-root"></div>
        </div>
      `;
      DW.renderIcons();

      document.getElementById('dw-comm-search').addEventListener('input', function (e) {
        searchQuery = e.target.value;
        renderTable();
      });
      document.getElementById('dw-comm-vis').addEventListener('change', function (e) {
        visibilityFilter = e.target.value;
        renderTable();
      });
      document.getElementById('dw-comm-select-all').addEventListener('change', function (e) {
        const filtered = getFilteredReflections();
        if (e.target.checked) {
          filtered.forEach(function (r) { selectedIds.add(r.id); });
        } else {
          filtered.forEach(function (r) { selectedIds.delete(r.id); });
        }
        renderTable();
      });
      document.getElementById('dw-comm-bulk-public').addEventListener('click', function () {
        handleBulkVisibility(true);
      });
      document.getElementById('dw-comm-bulk-private').addEventListener('click', function () {
        handleBulkVisibility(false);
      });
      document.getElementById('dw-comm-bulk-delete').addEventListener('click', handleBulkDelete);
      loadCommunity();

      return {
        unmount: function () {
          alive = false;
          window.removeEventListener('keydown', onWindowKeyDown);
        },
      };
    },
  };
})(window);
