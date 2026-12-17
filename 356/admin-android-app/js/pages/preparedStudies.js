(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  const PAGE_SIZE = 15;
  const VERSE_BG_SETTING_PREFIX = 'daily_verse_bg_';

  DW.Pages.PreparedStudiesPage = {
    mount: function (container, ctx) {
      let studies = [];
      let posterSettingsByDate = new Map();
      let loading = false;
      let togglingDate = '';
      let search = '';
      let monthFilter = '';
      let statusFilter = '';
      let page = 1;
      let alive = true;

      function parsePosterSetting(rawValue) {
        if (!rawValue) return null;
        try {
          const parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
          if (!parsed || typeof parsed !== 'object') return null;
          return parsed;
        } catch {
          return null;
        }
      }

      function posterBadgeHtml(date) {
        const setting = posterSettingsByDate.get(date);
        if (!setting) {
          return '<span class="text-[11px] font-medium text-[#9A897E] dark:text-[#6B7280]">No poster</span>';
        }
        const modes = setting.modes && typeof setting.modes === 'object' ? setting.modes : null;
        const hasDual = Boolean(modes && modes.dark && modes.light);
        return hasDual
          ? '<span class="text-[11px] font-semibold text-[#8B3A0E] dark:text-[#FB923C]">Dark + Light</span>'
          : '<span class="text-[11px] font-semibold text-[#15803D] dark:text-[#6EE7B7]">Configured</span>';
      }

      function getFiltered() {
        const q = search.trim().toLowerCase();
        return studies.filter(function (item) {
          const matchesQuery = [
            item.study_date,
            item.chapter_reference,
            item.key_verse_reference,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q);
          const matchesMonth = !monthFilter || item.study_date.slice(5, 7) === monthFilter;
          const matchesStatus =
            !statusFilter ||
            (statusFilter === 'published' ? item.published : !item.published);
          return matchesQuery && matchesMonth && matchesStatus;
        });
      }

      function renderBody() {
        if (!alive) return;
        const filtered = getFiltered();
        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        const safePage = Math.min(page, totalPages);
        const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

        const countEl = document.getElementById('dw-ps-count');
        const pageEl = document.getElementById('dw-ps-page-label');
        const tbodyEl = document.getElementById('dw-ps-tbody');
        const mobileEl = document.getElementById('dw-ps-mobile');
        const prevBtn = document.getElementById('dw-ps-prev');
        const nextBtn = document.getElementById('dw-ps-next');
        if (countEl) {
          countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'study' : 'studies'}`;
        }
        if (pageEl) {
          pageEl.textContent = `Page ${safePage} of ${totalPages}`;
        }
        if (prevBtn) prevBtn.disabled = safePage <= 1;
        if (nextBtn) nextBtn.disabled = safePage >= totalPages;

        if (!tbodyEl || !mobileEl) return;

        if (loading) {
          tbodyEl.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading prepared studies…</td></tr>`;
          mobileEl.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">Loading prepared studies…</p>`;
          return;
        }
        if (rows.length === 0) {
          tbodyEl.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">No studies match these filters.</td></tr>`;
          mobileEl.innerHTML = `<p class="rounded-xl border border-[#EFE5DD] px-3 py-6 text-center text-xs text-[#756358] dark:border-[#262932] dark:text-[#9CA3AF]">No studies match these filters.</p>`;
          return;
        }

        mobileEl.innerHTML = rows
          .map(function (row) {
            const busy = togglingDate === row.study_date;
            return `
              <article class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3]/65 p-3.5 dark:border-[#262932] dark:bg-[#101115]">
                <div class="flex items-start justify-between gap-2.5">
                  <div class="min-w-0">
                    <p class="font-mono text-[11px] font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
                      ${DW.escapeHtml(row.study_date)}
                    </p>
                    <h3 class="mt-0.5 truncate text-sm font-bold text-[#542407] dark:text-[#F4F5F7]">
                      ${DW.escapeHtml(row.chapter_reference)}
                    </h3>
                  </div>
                  <span class="shrink-0 text-[11px] font-semibold ${
                    row.published
                      ? 'text-[#15803D] dark:text-[#6EE7B7]'
                      : 'text-[#B45309] dark:text-[#FCD34D]'
                  }">${row.published ? 'Published' : 'Draft'}</span>
                </div>
                <div class="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#756358] dark:text-[#9CA3AF]">
                  <span class="truncate"><span class="font-medium text-[#23150E] dark:text-[#E5E7EB]">Key verse:</span> ${DW.escapeHtml(row.key_verse_reference || '—')}</span>
                  ${posterBadgeHtml(row.study_date)}
                </div>
                <div class="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-action="view"
                    data-date="${DW.escapeHtml(row.study_date)}"
                    class="dw-ps-action inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                  >
                    ${DW.icon('eye', 'h-3.5 w-3.5')}
                    <span>View</span>
                  </button>
                  <button
                    type="button"
                    data-action="edit"
                    data-date="${DW.escapeHtml(row.study_date)}"
                    class="dw-ps-action inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
                  >
                    ${DW.icon('pencil', 'h-3.5 w-3.5')}
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    data-action="toggle-publish"
                    data-date="${DW.escapeHtml(row.study_date)}"
                    ${busy ? 'disabled' : ''}
                    class="dw-ps-action inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                  >
                    ${DW.icon(row.published ? 'eye-off' : 'send', 'h-3.5 w-3.5')}
                    <span>${row.published ? 'Unpublish' : 'Publish'}</span>
                  </button>
                  <button
                    type="button"
                    data-action="delete"
                    data-date="${DW.escapeHtml(row.study_date)}"
                    class="dw-ps-action inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                  >
                    ${DW.icon('trash-2', 'h-3.5 w-3.5')}
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            `;
          })
          .join('');

        tbodyEl.innerHTML = rows
          .map(function (row) {
            const busy = togglingDate === row.study_date;
            return `
              <tr class="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]">
                <td class="px-4 py-3 font-mono text-xs text-[#23150E] tabular-nums dark:text-[#E2E4E9]">
                  ${DW.escapeHtml(row.study_date)}
                </td>
                <td class="px-4 py-3 font-semibold text-[#542407] dark:text-[#F4F5F7]">
                  ${DW.escapeHtml(row.chapter_reference)}
                </td>
                <td class="px-4 py-3 text-[#756358] dark:text-[#9CA3AF]">
                  ${DW.escapeHtml(row.key_verse_reference || '—')}
                </td>
                <td class="px-4 py-3">
                  ${posterBadgeHtml(row.study_date)}
                </td>
                <td class="px-4 py-3">
                  <span class="text-xs font-semibold ${
                    row.published
                      ? 'text-[#15803D] dark:text-[#6EE7B7]'
                      : 'text-[#B45309] dark:text-[#FCD34D]'
                  }">${row.published ? 'Published · scheduled' : 'Draft'}</span>
                </td>
                <td class="px-4 py-3">
                  <div class="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      data-action="view"
                      data-date="${DW.escapeHtml(row.study_date)}"
                      class="dw-ps-action inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                    >
                      ${DW.icon('eye', 'h-3.5 w-3.5')}
                      <span>View</span>
                    </button>
                    <button
                      type="button"
                      data-action="edit"
                      data-date="${DW.escapeHtml(row.study_date)}"
                      class="dw-ps-action inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
                    >
                      ${DW.icon('pencil', 'h-3.5 w-3.5')}
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      data-action="toggle-publish"
                      data-date="${DW.escapeHtml(row.study_date)}"
                      ${busy ? 'disabled' : ''}
                      class="dw-ps-action inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                    >
                      ${DW.icon(row.published ? 'eye-off' : 'send', 'h-3.5 w-3.5')}
                      <span>${row.published ? 'Unpublish' : 'Publish'}</span>
                    </button>
                    <button
                      type="button"
                      data-action="delete"
                      data-date="${DW.escapeHtml(row.study_date)}"
                      class="dw-ps-action inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                    >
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

        container.querySelectorAll('.dw-ps-action').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const action = btn.getAttribute('data-action');
            const date = btn.getAttribute('data-date');
            if (action === 'view') handleView(date);
            else if (action === 'edit') ctx.onEditStudy(date);
            else if (action === 'toggle-publish') handleTogglePublish(date);
            else if (action === 'delete') handleDelete(date);
          });
        });
      }

      async function loadStudies() {
        loading = true;
        renderBody();
        try {
          const [studiesRes, postersRes] = await Promise.all([
            DW.sb
              .from('daily_studies')
              .select('study_date,chapter_reference,key_verse_reference,published,auto_generated')
              .order('study_date', { ascending: true })
              .limit(1000),
            DW.sb
              .from('daily_word_site_settings')
              .select('setting_key,setting_value')
              .like('setting_key', `${VERSE_BG_SETTING_PREFIX}%`)
              .limit(1000),
          ]);
          if (studiesRes.error) throw studiesRes.error;
          if (!alive) return;
          studies = studiesRes.data || [];
          const nextMap = new Map();
          if (!postersRes.error && Array.isArray(postersRes.data)) {
            postersRes.data.forEach(function (row) {
              const dateKey = String(row.setting_key || '').replace(VERSE_BG_SETTING_PREFIX, '');
              const parsed = parsePosterSetting(row.setting_value);
              if (dateKey && parsed) nextMap.set(dateKey, parsed);
            });
          }
          posterSettingsByDate = nextMap;
        } catch (err) {
          if (alive) {
            ctx.onNotice(
              err instanceof Error ? err.message : 'Unable to load prepared studies.',
              true
            );
          }
        } finally {
          if (alive) {
            loading = false;
            renderBody();
          }
        }
      }

      async function handleTogglePublish(date) {
        const target = studies.find(function (item) {
          return item.study_date === date;
        });
        if (!target || togglingDate) return;
        const nextPublished = !target.published;
        togglingDate = date;
        renderBody();
        try {
          const { error } = await DW.sb
            .from('daily_studies')
            .update({ published: nextPublished, updated_at: new Date().toISOString() })
            .eq('study_date', date);
          if (error) throw error;
          target.published = nextPublished;
          ctx.onNotice(
            nextPublished
              ? `Study for ${date} is now published.`
              : `Study for ${date} moved back to draft.`
          );
        } catch (err) {
          ctx.onNotice(
            `Status could not be updated: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        } finally {
          togglingDate = '';
          renderBody();
        }
      }

      async function handleView(date) {
        try {
          const [studyRes, bgRes] = await Promise.all([
            DW.sb.from('daily_studies').select('*').eq('study_date', date).maybeSingle(),
            DW.sb
              .from('daily_word_site_settings')
              .select('setting_value')
              .eq('setting_key', `${VERSE_BG_SETTING_PREFIX}${date}`)
              .maybeSingle(),
          ]);
          if (studyRes.error) throw studyRes.error;
          const data = studyRes.data;
          if (!data) throw new Error('This prepared study could not be found.');
          const posterSetting = !bgRes.error ? parsePosterSetting(bgRes.data && bgRes.data.setting_value) : posterSettingsByDate.get(date) || null;
          const formatted = new Date(`${data.study_date}T00:00:00Z`).toLocaleDateString('en-NG', {
            timeZone: 'UTC',
            day: 'numeric',
            month: 'long',
          });
          ctx.onOpenPreview(data, `${formatted} · ${data.chapter_reference}`, { posterSetting: posterSetting });
        } catch (err) {
          ctx.onNotice(
            `Study could not be opened: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        }
      }

      function handleDelete(date) {
        ctx.onAskConfirm({
          title: 'Delete this Bible study?',
          message: `This permanently removes the saved study and its Verse of the Day poster settings for ${date}.`,
          acceptLabel: 'Delete',
          onConfirm: async function () {
            const { error } = await DW.sb.from('daily_studies').delete().eq('study_date', date);
            if (error) throw error;
            await DW.sb
              .from('daily_word_site_settings')
              .delete()
              .eq('setting_key', `${VERSE_BG_SETTING_PREFIX}${date}`);
            ctx.onNotice('Bible study deleted.');
            await loadStudies();
          },
        });
      }

      container.innerHTML = `
        <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
          <div class="border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:pb-5">
            <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
              Prepared Bible studies
            </h2>
            <p class="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
              Manage all saved daily Bible studies. Search, filter, preview, publish, edit, or remove a study.
            </p>
          </div>

          <div class="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:grid-cols-3 sm:gap-3">
            <label class="col-span-2 space-y-1.5 sm:col-span-1">
              <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Search studies</span>
              <div class="relative">
                ${DW.icon('search', 'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]')}
                <input
                  type="search"
                  id="dw-ps-search"
                  placeholder="Search day, chapter or key verse"
                  class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
                />
              </div>
            </label>

            <label class="min-w-0 space-y-1.5">
              <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Month</span>
              <select
                id="dw-ps-month"
                class="h-10 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:text-sm"
              >
                <option value="">All months</option>
                ${DW.MONTHS.map(function (m, idx) {
                  return `<option value="${String(idx + 1).padStart(2, '0')}">${DW.escapeHtml(m)}</option>`;
                }).join('')}
              </select>
            </label>

            <label class="min-w-0 space-y-1.5">
              <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Status</span>
              <select
                id="dw-ps-status"
                class="h-10 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:text-sm"
              >
                <option value="">All statuses</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </label>
          </div>

          <div class="mt-4 flex items-center justify-between text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
            <span id="dw-ps-count">0 studies</span>
            <span id="dw-ps-page-label">Page 1 of 1</span>
          </div>

          <div id="dw-ps-mobile" class="mt-3 space-y-2.5 sm:hidden"></div>

          <div class="mt-3 hidden overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932] sm:block">
            <table class="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr class="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                  <th class="px-4 py-3">Date</th>
                  <th class="px-4 py-3">Chapter</th>
                  <th class="px-4 py-3">Key verse</th>
                  <th class="px-4 py-3">Poster</th>
                  <th class="px-4 py-3">Status</th>
                  <th class="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody id="dw-ps-tbody" class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]"></tbody>
            </table>
          </div>

          <div class="mt-4 flex items-center justify-between gap-2 sm:justify-end">
            <button
              type="button"
              id="dw-ps-prev"
              class="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
            >
              ${DW.icon('chevron-left', 'h-3.5 w-3.5')}
              <span>Previous</span>
            </button>
            <button
              type="button"
              id="dw-ps-next"
              class="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
            >
              <span>Next</span>
              ${DW.icon('chevron-right', 'h-3.5 w-3.5')}
            </button>
          </div>
        </section>
      `;
      DW.renderIcons();

      document.getElementById('dw-ps-search').addEventListener('input', function (e) {
        search = e.target.value;
        page = 1;
        renderBody();
      });
      document.getElementById('dw-ps-month').addEventListener('change', function (e) {
        monthFilter = e.target.value;
        page = 1;
        renderBody();
      });
      document.getElementById('dw-ps-status').addEventListener('change', function (e) {
        statusFilter = e.target.value;
        page = 1;
        renderBody();
      });
      document.getElementById('dw-ps-prev').addEventListener('click', function () {
        page = Math.max(1, page - 1);
        renderBody();
      });
      document.getElementById('dw-ps-next').addEventListener('click', function () {
        const totalPages = Math.max(1, Math.ceil(getFiltered().length / PAGE_SIZE));
        page = Math.min(totalPages, page + 1);
        renderBody();
      });

      loadStudies();

      return {
        reload: loadStudies,
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
