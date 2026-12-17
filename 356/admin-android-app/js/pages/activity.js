(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  DW.Pages.ActivityPage = {
    mount: function (container, ctx) {
      let alive = true;
      let memberUuid = '';
      let membersList = [];
      let memberFilterQuery = '';
      let totals = null;
      let loading = false;

      let uuidTimer = null;

      function memberLabel(m) {
        const name = m.full_name || m.username || m.email || m.id;
        const handle = m.username ? `@${m.username}` : m.email || '';
        return handle && handle !== name ? `${name} (${handle})` : name;
      }

      function populateMemberSelect() {
        const sel = document.getElementById('dw-act-member-select');
        if (!sel) return;
        const q = memberFilterQuery.trim().toLowerCase();
        const filtered = membersList.filter(function (m) {
          if (!q) return true;
          return [m.full_name, m.username, m.email, m.id].join(' ').toLowerCase().includes(q);
        });
        sel.innerHTML = [
          `<option value="">All members (platform-wide)</option>`,
          ...filtered.map(function (m) {
            const selected = m.id === memberUuid.trim() ? 'selected' : '';
            return `<option value="${DW.escapeHtml(m.id)}" ${selected}>${DW.escapeHtml(memberLabel(m))}</option>`;
          }),
        ].join('');
      }

      async function loadMembersPicker() {
        try {
          const results = await Promise.all([
            DW.adminFetch('list_users'),
            DW.sb.from('profiles').select('id,full_name,username'),
          ]);
          if (!alive) return;
          const users = (results[0] && results[0].users) || [];
          const profiles = (!results[1].error && results[1].data) || [];
          const profMap = new Map(profiles.map(function (p) { return [p.id, p]; }));
          const merged = [];
          const seen = new Set();
          users.forEach(function (u) {
            if (!u.id || seen.has(u.id)) return;
            seen.add(u.id);
            const p = profMap.get(u.id) || {};
            merged.push({
              id: u.id,
              full_name: p.full_name || '',
              username: p.username || '',
              email: u.email || '',
            });
          });
          profiles.forEach(function (p) {
            if (!p.id || seen.has(p.id)) return;
            seen.add(p.id);
            merged.push({
              id: p.id,
              full_name: p.full_name || '',
              username: p.username || '',
              email: '',
            });
          });
          merged.sort(function (a, b) {
            return memberLabel(a).localeCompare(memberLabel(b));
          });
          membersList = merged;
          populateMemberSelect();
        } catch {
          // Leave UUID manual filter operational if member directory cannot load.
        }
      }

      function renderSummary() {
        if (!alive) return;

        const cards = [
          { id: 'progress', label: 'Completed readings', value: totals ? totals.progress.toLocaleString() : '—' },
          { id: 'attendance', label: 'Attendance records', value: totals ? totals.attendance.toLocaleString() : '—' },
          { id: 'notes', label: 'Private notes', value: totals ? totals.notes.toLocaleString() : '—' },
          { id: 'quiz', label: 'Quiz attempts', value: totals ? totals.quiz.toLocaleString() : '—' },
        ];

        cards.forEach(function (c) {
          const el = document.getElementById(`dw-act-val-${c.id}`);
          if (el) el.textContent = c.value;
        });

        const selectedMember = membersList.find(function (m) {
          return m.id === memberUuid.trim();
        });
        const descEl = document.getElementById('dw-act-desc');
        if (descEl) {
          descEl.textContent = memberUuid.trim()
            ? selectedMember
              ? `Showing activity totals for ${memberLabel(selectedMember)}.`
              : `Showing activity totals for member UUID ${memberUuid.trim()}.`
            : 'Counts cover the whole platform unless a member is selected.';
        }

        const listEl = document.getElementById('dw-act-list');
        if (listEl) {
          if (!totals) {
            listEl.innerHTML = '';
          } else {
            listEl.innerHTML = `
              <div class="mt-4 grid grid-cols-1 gap-3 border-t border-[#F1E7DF] pt-4 text-sm dark:border-[#23262F] sm:grid-cols-2">
                ${cards
                  .map(function (item) {
                    return `
                      <div class="flex items-center justify-between rounded-xl bg-[#FAF6F3] px-4 py-3 dark:bg-[#101115]">
                        <span class="font-medium text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(item.label)}</span>
                        <strong class="font-display font-bold text-[#23150E] tabular-nums dark:text-[#F4F5F7]">${DW.escapeHtml(item.value)}</strong>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            `;
          }
        }
      }

      async function loadActivity() {
        loading = true;
        renderSummary();
        const uid = memberUuid.trim();
        const tables = ['reading_progress', 'attendance', 'notes', 'quiz_attempts'];
        try {
          const counts = await Promise.all(
            tables.map(async function (table) {
              let q = DW.sb.from(table).select('*', { count: 'exact', head: true });
              if (uid) q = q.eq('user_id', uid);
              const { count, error } = await q;
              if (error) throw new Error(`${table}: ${error.message}`);
              return count || 0;
            })
          );
          if (!alive) return;
          totals = {
            progress: counts[0],
            attendance: counts[1],
            notes: counts[2],
            quiz: counts[3],
          };
        } catch (err) {
          if (alive) {
            ctx.onNotice(
              `Activity data could not be fully loaded: ${err instanceof Error ? err.message : 'Error'}`,
              true
            );
          }
        } finally {
          if (alive) {
            loading = false;
            renderSummary();
          }
        }
      }

      const statConfigs = [
        { id: 'progress', label: 'Completed readings', icon: 'book-open-check' },
        { id: 'attendance', label: 'Attendance records', icon: 'calendar-check' },
        { id: 'notes', label: 'Private notes', icon: 'file-text' },
        { id: 'quiz', label: 'Quiz attempts', icon: 'help-circle' },
      ];

      container.innerHTML = `
        <div class="space-y-4 sm:space-y-5">
          <div class="grid grid-cols-1 gap-2.5 rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:grid-cols-12 sm:items-end sm:gap-3 sm:p-4">
            <label class="space-y-1 sm:col-span-4">
              <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Find member</span>
              <input
                type="search"
                id="dw-act-member-search"
                placeholder="Search name, @username or email…"
                class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:text-sm"
              />
            </label>

            <label class="space-y-1 sm:col-span-4">
              <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Select member</span>
              <select
                id="dw-act-member-select"
                class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:text-sm"
              >
                <option value="">All members (platform-wide)</option>
              </select>
            </label>

            <label class="space-y-1 sm:col-span-3">
              <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Member UUID</span>
              <input
                type="search"
                id="dw-act-uuid"
                placeholder="Or paste UUID…"
                class="h-10 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 font-mono text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
              />
            </label>

            <div class="sm:col-span-1">
              <button
                type="button"
                id="dw-act-clear"
                class="inline-flex h-10 w-full items-center justify-center rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
              >All</button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            ${statConfigs
              .map(function (card) {
                return `
                  <article class="flex h-full flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5">
                    <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9">
                      ${DW.icon(card.icon, 'h-4 w-4 sm:h-[18px] sm:w-[18px]')}
                    </span>
                    <div class="mt-3 sm:mt-4">
                      <p class="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">${DW.escapeHtml(card.label)}</p>
                      <p id="dw-act-val-${card.id}" class="mt-0.5 font-display text-xl font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1 sm:text-2xl">—</p>
                    </div>
                  </article>
                `;
              })
              .join('')}
          </div>

          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <h2 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">Activity summary</h2>
            <p id="dw-act-desc" class="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
              Counts cover the whole platform unless a member is selected.
            </p>
            <div id="dw-act-list"></div>
          </section>
        </div>
      `;
      DW.renderIcons();

      const memberSearchIn = document.getElementById('dw-act-member-search');
      const memberSelect = document.getElementById('dw-act-member-select');
      const uuidInput = document.getElementById('dw-act-uuid');
      const clearBtn = document.getElementById('dw-act-clear');
      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      memberSearchIn.addEventListener('input', function (e) {
        memberFilterQuery = e.target.value;
        populateMemberSelect();
      });

      memberSelect.addEventListener('change', function (e) {
        memberUuid = e.target.value;
        uuidInput.value = memberUuid;
        if (uuidTimer) clearTimeout(uuidTimer);
        loadActivity();
      });

      uuidInput.addEventListener('input', function (e) {
        memberUuid = e.target.value;
        if (memberSelect) memberSelect.value = UUID_RE.test(memberUuid.trim()) ? memberUuid.trim() : '';
        if (uuidTimer) clearTimeout(uuidTimer);
        const trimmed = memberUuid.trim();
        if (!trimmed || UUID_RE.test(trimmed)) {
          uuidTimer = setTimeout(loadActivity, 220);
        }
      });
      uuidInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (uuidTimer) clearTimeout(uuidTimer);
          loadActivity();
        }
      });

      clearBtn.addEventListener('click', function () {
        memberFilterQuery = '';
        memberUuid = '';
        memberSearchIn.value = '';
        uuidInput.value = '';
        populateMemberSelect();
        loadActivity();
      });

      loadMembersPicker();
      loadActivity();

      return {
        unmount: function () {
          alive = false;
          if (uuidTimer) clearTimeout(uuidTimer);
        },
      };
    },
  };
})(window);
