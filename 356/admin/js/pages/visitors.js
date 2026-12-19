(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Keep launch/test-account reference aligned with the public visitor tracker.
  const LAUNCH_DATE_ISO = '2027-01-01';
  const TEST_ACCOUNT_EMAIL = 'joshuaiyanu249@gmail.com';

  const DEVICE_META = {
    mobile: { label: 'Mobile web', icon: 'smartphone', bar: 'bg-[#8B3A0E] dark:bg-[#FB923C]' },
    android_app: { label: 'Android app', icon: 'tablet-smartphone', bar: 'bg-[#E86324] dark:bg-[#EA6A2C]' },
    desktop: { label: 'Desktop / Web', icon: 'monitor', bar: 'bg-[#542407] dark:bg-[#F59E0B]' },
    tablet: { label: 'Tablet', icon: 'tablet', bar: 'bg-[#B8794D] dark:bg-[#D97706]' },
  };

  function friendlyPageName(path) {
    const clean = String(path || '/').replace(/\.html$/i, '') || '/';
    const map = {
      '/': 'Homepage',
      '/bible': 'Bible Reader',
      '/guide': 'Website Guide',
      '/pages/dashboard': 'Member Dashboard',
      '/pages/study': 'Daily Study',
      '/pages/day': 'Day Chapter',
      '/pages/month': 'Monthly Plan',
      '/pages/notes': 'Personal Notes',
      '/pages/community': 'Community Reflections',
      '/pages/quiz': 'Daily Quiz',
      '/pages/attendance': 'Attendance',
      '/pages/profile': 'Profile Settings',
      '/auth/login': 'Sign In',
      '/auth/register': 'Register',
    };
    return map[clean] || clean;
  }

  function isMissingRpcError(err) {
    const msg = String((err && err.message) || '').toLowerCase();
    const code = String((err && err.code) || '').toUpperCase();
    return (
      code === 'PGRST202' ||
      code === '42883' ||
      code === '42P01' ||
      msg.includes('get_site_visitor_stats') && (msg.includes('not found') || msg.includes('does not exist') || msg.includes('could not find')) ||
      msg.includes('site_daily_visits') && msg.includes('does not exist')
    );
  }

  function formatDayLabel(iso) {
    if (!iso || iso.length < 10) return iso || '—';
    const parts = iso.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return d.toLocaleDateString('en-NG', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  }

  DW.Pages.VisitorsPage = {
    mount: function (container, ctx) {
      const lagosNow = DW.getLagosDate();
      let selectedYear = lagosNow.year;
      let selectedMonth = lagosNow.month;
      let metric = 'visitors'; // 'visitors' | 'views'
      let showOnlyActiveDays = false;
      let loading = true;
      let needsSetup = false;
      let loadError = '';
      let stats = null;
      let alive = true;
      let requestToken = 0;

      async function loadStats() {
        const myToken = ++requestToken;
        loading = true;
        loadError = '';
        needsSetup = false;
        render();

        try {
          const { data, error } = await DW.sb.rpc('get_site_visitor_stats', {
            p_year: selectedYear,
            p_month: selectedMonth,
          });
          if (!alive || myToken !== requestToken) return;
          if (error) throw error;
          stats = data || null;
          if (stats && Number(stats.selected_year)) selectedYear = Number(stats.selected_year);
          if (stats && Number(stats.selected_month)) selectedMonth = Number(stats.selected_month);
          if (typeof ctx.onStatsLoaded === 'function' && stats) {
            ctx.onStatsLoaded(stats);
          }
        } catch (err) {
          if (!alive || myToken !== requestToken) return;
          if (isMissingRpcError(err)) {
            needsSetup = true;
            stats = null;
          } else {
            loadError = DW.friendlyError(err, 'Unable to load website visitor statistics right now.');
          }
        } finally {
          if (alive && myToken === requestToken) {
            loading = false;
            render();
          }
        }
      }

      function renderSetupState() {
        return `
          <div class="rounded-2xl border border-[#F0D5C2] bg-[#FFF8F2] p-5 dark:border-[#4D2C1C] dark:bg-[#1D1512] sm:p-7">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
              <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#8B3A0E] dark:bg-[#EA6A2C]/20 dark:text-[#FB923C]">
                ${DW.icon('database', 'h-5 w-5')}
              </span>
              <div class="min-w-0 flex-1 space-y-2.5">
                <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                  Visitor tracking database setup required
                </h2>
                <p class="text-sm leading-relaxed text-[#6B442E] dark:text-[#C5B3A7]">
                  To start counting daily, monthly, and yearly website visitors, run the SQL setup script once in your Supabase project:
                </p>
                <ol class="list-decimal space-y-1 pl-5 text-sm text-[#542407] dark:text-[#E5D5C8]">
                  <li>Open your <strong>Supabase Dashboard &rarr; SQL Editor</strong>.</li>
                  <li>Paste and run the file <code class="rounded bg-[#F3E5DA] px-1.5 py-0.5 font-mono text-xs dark:bg-[#2C201B]">supabase/site_visitors_setup.sql</code>.</li>
                  <li>Come back here and click <strong>Refresh</strong>.</li>
                </ol>
                <div class="pt-1">
                  <button
                    type="button"
                    id="dw-vis-setup-retry"
                    class="inline-flex h-10 items-center gap-2 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                  >
                    ${DW.icon('refresh-cw', 'h-3.5 w-3.5')}
                    <span>Check again</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      }

      function render() {
        if (!alive) return;

        const yearOptions = (() => {
          const set = new Set([lagosNow.year, selectedYear]);
          if (stats && Array.isArray(stats.available_years)) {
            stats.available_years.forEach(function (y) {
              const n = Number(y);
              if (n >= 2020 && n <= 2100) set.add(n);
            });
          }
          return Array.from(set).sort(function (a, b) { return b - a; });
        })();

        const monthName = DW.MONTHS[selectedMonth - 1] || 'Month';
        const todayIso = (stats && stats.today_iso) || DW.adminLagosToday();
        const dailySeries = (stats && Array.isArray(stats.daily_series)) ? stats.daily_series : [];
        const monthlySeries = (stats && Array.isArray(stats.monthly_series)) ? stats.monthly_series : [];
        const deviceBreakdown = (stats && Array.isArray(stats.device_breakdown)) ? stats.device_breakdown : [];
        const topPages = (stats && Array.isArray(stats.top_pages)) ? stats.top_pages : [];

        const metricKey = metric === 'views' ? 'views' : 'visitors';
        const metricLabel = metric === 'views' ? 'page views' : 'unique visitors';

        const maxDaily = Math.max(1, ...dailySeries.map(function (d) { return Number(d[metricKey]) || 0; }));
        const maxMonthly = Math.max(1, ...monthlySeries.map(function (m) { return Number(m[metricKey]) || 0; }));

        const visibleDailyRows = showOnlyActiveDays
          ? dailySeries.filter(function (d) { return (Number(d.visitors) || 0) > 0 || (Number(d.views) || 0) > 0; })
          : dailySeries;

        const totalDeviceVisitors = deviceBreakdown.reduce(function (sum, item) {
          return sum + (Number(item.visitors) || 0);
        }, 0);

        const kpis = [
          {
            label: 'Today',
            sublabel: formatDayLabel(todayIso),
            value: stats ? Number(stats.today_visitors || 0).toLocaleString() : '—',
            secondary: stats ? `${Number(stats.today_views || 0).toLocaleString()} views` : 'Africa/Lagos',
            icon: 'calendar',
          },
          {
            label: `${monthName} ${selectedYear}`,
            sublabel: 'Selected month',
            value: stats ? Number(stats.month_visitors || 0).toLocaleString() : '—',
            secondary: stats ? `${Number(stats.month_views || 0).toLocaleString()} views` : 'Monthly total',
            icon: 'calendar-days',
          },
          {
            label: `Year ${selectedYear}`,
            sublabel: 'Selected year',
            value: stats ? Number(stats.year_visitors || 0).toLocaleString() : '—',
            secondary: stats ? `${Number(stats.year_views || 0).toLocaleString()} views` : 'Yearly total',
            icon: 'calendar-range',
          },
          {
            label: 'All-time visitors',
            sublabel: 'Since tracking began',
            value: stats ? Number(stats.all_time_visitors || 0).toLocaleString() : '—',
            secondary: stats ? `${Number(stats.all_time_views || 0).toLocaleString()} views` : 'Cumulative',
            icon: 'globe',
          },
        ];

        container.innerHTML = `
          <div class="space-y-4 sm:space-y-5">
            <!-- Controls bar -->
            <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-4">
              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                    Track unique visitors and page views across web &amp; mobile app (Africa/Lagos). Public tracking begins ${LAUNCH_DATE_ISO}; the pre-launch test account is ${TEST_ACCOUNT_EMAIL}.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <select
                    id="dw-vis-month"
                    aria-label="Select month"
                    class="h-9 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                  >
                    ${DW.MONTHS.map(function (name, idx) {
                      const val = idx + 1;
                      return `<option value="${val}" ${val === selectedMonth ? 'selected' : ''}>${DW.escapeHtml(name)}</option>`;
                    }).join('')}
                  </select>

                  <select
                    id="dw-vis-year"
                    aria-label="Select year"
                    class="h-9 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                  >
                    ${yearOptions.map(function (yr) {
                      return `<option value="${yr}" ${yr === selectedYear ? 'selected' : ''}>${yr}</option>`;
                    }).join('')}
                  </select>

                  <div class="inline-flex rounded-xl bg-[#FAF6F3] p-0.5 dark:bg-[#101115]" role="group" aria-label="Chart metric">
                    <button
                      type="button"
                      data-vis-metric="visitors"
                      class="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        metric === 'visitors'
                          ? 'bg-white text-[#542407] shadow-xs dark:border dark:border-[#2E323D] dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                          : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                      }"
                    >Visitors</button>
                    <button
                      type="button"
                      data-vis-metric="views"
                      class="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        metric === 'views'
                          ? 'bg-white text-[#542407] shadow-xs dark:border dark:border-[#2E323D] dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                          : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                      }"
                    >Views</button>
                  </div>

                  <button
                    type="button"
                    id="dw-vis-refresh"
                    ${loading ? 'disabled' : ''}
                    class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-60 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                  >
                    ${DW.icon('refresh-cw', `h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`)}
                    <span>${loading ? 'Loading…' : 'Refresh'}</span>
                  </button>
                </div>
              </div>
            </section>

            ${needsSetup ? renderSetupState() : ''}

            ${
              loadError
                ? `<div class="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#FCA5A5]">${DW.escapeHtml(loadError)}</div>`
                : ''
            }

            ${
              !needsSetup
                ? `
                  <!-- KPI cards -->
                  <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                    ${kpis.map(function (card) {
                      return `
                        <article class="flex h-full min-w-0 flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5">
                          <div class="flex items-center justify-between gap-2">
                            <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9">
                              ${DW.icon(card.icon, 'h-4 w-4')}
                            </span>
                            <span class="truncate text-[10px] font-semibold uppercase tracking-wide text-[#9A897E] dark:text-[#737B89]">
                              ${DW.escapeHtml(card.sublabel)}
                            </span>
                          </div>
                          <div class="mt-3">
                            <p class="truncate text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                              ${DW.escapeHtml(card.label)}
                            </p>
                            <p class="mt-0.5 font-display text-2xl font-bold tracking-tight text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:text-3xl">
                              ${DW.escapeHtml(card.value)}
                            </p>
                            <p class="mt-1 text-[11px] font-medium text-[#8B3A0E] tabular-nums dark:text-[#FB923C]">
                              ${DW.escapeHtml(card.secondary)}
                            </p>
                          </div>
                        </article>
                      `;
                    }).join('')}
                  </div>

                  <!-- Daily breakdown chart + table -->
                  <section class="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                          Daily ${DW.escapeHtml(metricLabel)} — ${DW.escapeHtml(monthName)} ${selectedYear}
                        </h2>
                        <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                          Each bar represents one day in ${DW.escapeHtml(monthName)}.
                        </p>
                      </div>
                      <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#6A5A50] dark:text-[#9CA3AF]">
                        <input
                          type="checkbox"
                          id="dw-vis-active-only"
                          ${showOnlyActiveDays ? 'checked' : ''}
                          class="h-3.5 w-3.5 rounded border-[#D6C6BA] accent-[#8B3A0E]"
                        />
                        <span>Hide zero days in table</span>
                      </label>
                    </div>

                    ${
                      loading && !stats
                        ? `<div class="flex h-40 items-center justify-center text-sm text-[#756358] dark:text-[#9CA3AF]">Loading daily visitor data…</div>`
                        : `
                          <div class="mt-5 overflow-x-auto pb-2">
                            <div class="flex h-44 min-w-[540px] items-end gap-1.5 px-1">
                              ${dailySeries.map(function (d) {
                                const val = Number(d[metricKey]) || 0;
                                const pct = val > 0 ? Math.max(8, Math.round((val / maxDaily) * 100)) : 3;
                                const isToday = d.date === todayIso;
                                const tip = `${formatDayLabel(d.date)}: ${Number(d.visitors || 0)} visitors · ${Number(d.views || 0)} views`;
                                return `
                                  <div class="flex flex-1 flex-col items-center justify-end gap-1" title="${DW.escapeHtml(tip)}">
                                    ${val > 0 ? `<span class="text-[9px] font-semibold tabular-nums text-[#542407] dark:text-[#E5E7EB]">${val}</span>` : ''}
                                    <div
                                      class="w-full max-w-[20px] rounded-t-md transition-all ${
                                        val === 0
                                          ? 'bg-[#EFE6DF] dark:bg-[#23262F]'
                                          : isToday
                                            ? 'bg-[#E86324] dark:bg-[#FB923C]'
                                            : 'bg-[#8B3A0E]/85 hover:bg-[#8B3A0E] dark:bg-[#EA6A2C]/75 dark:hover:bg-[#FB923C]'
                                      }"
                                      style="height: ${pct}%;"
                                    ></div>
                                    <span class="text-[10px] tabular-nums ${isToday ? 'font-bold text-[#E86324] dark:text-[#FB923C]' : 'text-[#8B7B70] dark:text-[#737B89]'}">${d.day}</span>
                                  </div>
                                `;
                              }).join('')}
                            </div>
                          </div>

                          <div class="mt-4 max-h-64 overflow-y-auto rounded-xl border border-[#EFE6DF] dark:border-[#23262F]">
                            <table class="w-full text-left text-xs">
                              <thead class="sticky top-0 bg-[#FAF6F3] text-[#6A5A50] dark:bg-[#1C1F26] dark:text-[#9CA3AF]">
                                <tr>
                                  <th class="px-3 py-2 font-semibold">Date</th>
                                  <th class="px-3 py-2 text-right font-semibold">Unique visitors</th>
                                  <th class="px-3 py-2 text-right font-semibold">Page views</th>
                                </tr>
                              </thead>
                              <tbody class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
                                ${
                                  visibleDailyRows.length === 0
                                    ? `<tr><td colspan="3" class="px-3 py-5 text-center text-[#756358] dark:text-[#9CA3AF]">No visits recorded for ${DW.escapeHtml(monthName)} ${selectedYear} yet.</td></tr>`
                                    : visibleDailyRows.slice().reverse().map(function (d) {
                                        const isToday = d.date === todayIso;
                                        return `
                                          <tr class="${isToday ? 'bg-[#FFF5EE] dark:bg-[#EA6A2C]/10' : 'hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]'}">
                                            <td class="px-3 py-2 font-medium text-[#23150E] dark:text-[#F4F5F7]">
                                              ${DW.escapeHtml(formatDayLabel(d.date))}
                                              ${isToday ? '<span class="ml-1.5 text-[10px] font-bold uppercase text-[#E86324] dark:text-[#FB923C]">Today</span>' : ''}
                                            </td>
                                            <td class="px-3 py-2 text-right font-semibold tabular-nums text-[#542407] dark:text-[#F4F5F7]">${Number(d.visitors || 0).toLocaleString()}</td>
                                            <td class="px-3 py-2 text-right tabular-nums text-[#756358] dark:text-[#9CA3AF]">${Number(d.views || 0).toLocaleString()}</td>
                                          </tr>
                                        `;
                                      }).join('')
                                }
                              </tbody>
                            </table>
                          </div>
                        `
                    }
                  </section>

                  <!-- Monthly breakdown chart + clickable table -->
                  <section class="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
                    <div>
                      <h2 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                        Monthly ${DW.escapeHtml(metricLabel)} — ${selectedYear}
                      </h2>
                      <p class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                        Tap or click any month to inspect its daily visitors above.
                      </p>
                    </div>

                    <div class="mt-5 grid grid-cols-6 gap-2 sm:grid-cols-12">
                      ${monthlySeries.map(function (m) {
                        const mo = Number(m.month);
                        const val = Number(m[metricKey]) || 0;
                        const pct = val > 0 ? Math.max(10, Math.round((val / maxMonthly) * 100)) : 4;
                        const active = mo === selectedMonth;
                        const label = SHORT_MONTHS[mo - 1] || String(mo);
                        return `
                          <button
                            type="button"
                            data-vis-month-pick="${mo}"
                            title="${DW.escapeHtml(`${DW.MONTHS[mo - 1]} ${selectedYear}: ${Number(m.visitors || 0)} visitors · ${Number(m.views || 0)} views`)}"
                            class="group flex flex-col items-center justify-end gap-1.5 rounded-xl p-1.5 transition-colors ${
                              active
                                ? 'bg-[#FDF0E7] dark:bg-[#EA6A2C]/15'
                                : 'hover:bg-[#FAF6F3] dark:hover:bg-[#1D2028]'
                            }"
                          >
                            <span class="text-[10px] font-semibold tabular-nums text-[#542407] dark:text-[#E5E7EB]">${val}</span>
                            <div class="flex h-24 w-full items-end justify-center">
                              <div
                                class="w-full max-w-[26px] rounded-t-md transition-all ${
                                  val === 0
                                    ? 'bg-[#EFE6DF] dark:bg-[#23262F]'
                                    : active
                                      ? 'bg-[#E86324] dark:bg-[#FB923C]'
                                      : 'bg-[#8B3A0E]/80 group-hover:bg-[#8B3A0E] dark:bg-[#EA6A2C]/70 dark:group-hover:bg-[#FB923C]'
                                }"
                                style="height: ${pct}%;"
                              ></div>
                            </div>
                            <span class="text-[11px] font-semibold ${active ? 'text-[#8B3A0E] dark:text-[#FB923C]' : 'text-[#756358] dark:text-[#9CA3AF]'}">${label}</span>
                          </button>
                        `;
                      }).join('')}
                    </div>

                    <div class="mt-4 overflow-x-auto rounded-xl border border-[#EFE6DF] dark:border-[#23262F]">
                      <table class="w-full text-left text-xs">
                        <thead class="bg-[#FAF6F3] text-[#6A5A50] dark:bg-[#1C1F26] dark:text-[#9CA3AF]">
                          <tr>
                            <th class="px-3 py-2 font-semibold">Month</th>
                            <th class="px-3 py-2 text-right font-semibold">Unique visitors</th>
                            <th class="px-3 py-2 text-right font-semibold">Page views</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
                          ${monthlySeries.map(function (m) {
                            const mo = Number(m.month);
                            const active = mo === selectedMonth;
                            return `
                              <tr data-vis-month-pick="${mo}" class="cursor-pointer transition-colors ${active ? 'bg-[#FFF5EE] dark:bg-[#EA6A2C]/10' : 'hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]'}">
                                <td class="px-3 py-2 font-medium text-[#23150E] dark:text-[#F4F5F7]">
                                  ${DW.escapeHtml(DW.MONTHS[mo - 1] || String(mo))}
                                  ${active ? '<span class="ml-1.5 text-[10px] font-bold uppercase text-[#8B3A0E] dark:text-[#FB923C]">Selected</span>' : ''}
                                </td>
                                <td class="px-3 py-2 text-right font-semibold tabular-nums text-[#542407] dark:text-[#F4F5F7]">${Number(m.visitors || 0).toLocaleString()}</td>
                                <td class="px-3 py-2 text-right tabular-nums text-[#756358] dark:text-[#9CA3AF]">${Number(m.views || 0).toLocaleString()}</td>
                              </tr>
                            `;
                          }).join('')}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <!-- Devices & Top pages -->
                  <div class="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
                    <section class="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-5">
                      <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                        Devices (${DW.escapeHtml(monthName)})
                      </h3>
                      <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">
                        Breakdown by phone, Android app, tablet, and desktop.
                      </p>
                      <div class="mt-4 space-y-3.5">
                        ${
                          deviceBreakdown.length === 0
                            ? `<p class="py-4 text-center text-xs text-[#756358] dark:text-[#9CA3AF]">No device data recorded yet for this month.</p>`
                            : deviceBreakdown.map(function (row) {
                                const meta = DEVICE_META[row.device_type] || { label: row.device_type, icon: 'globe', bar: 'bg-[#8B3A0E]' };
                                const count = Number(row.visitors || 0);
                                const pct = totalDeviceVisitors > 0 ? Math.round((count / totalDeviceVisitors) * 100) : 0;
                                return `
                                  <div>
                                    <div class="flex items-center justify-between gap-2 text-xs">
                                      <span class="flex items-center gap-2 font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                                        ${DW.icon(meta.icon, 'h-4 w-4 text-[#8B3A0E] dark:text-[#FB923C]')}
                                        ${DW.escapeHtml(meta.label)}
                                      </span>
                                      <span class="tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                                        <strong class="text-[#542407] dark:text-[#F4F5F7]">${count.toLocaleString()}</strong> (${pct}%)
                                      </span>
                                    </div>
                                    <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F3ECE7] dark:bg-[#23262F]">
                                      <div class="h-full rounded-full ${meta.bar}" style="width: ${Math.max(4, pct)}%"></div>
                                    </div>
                                  </div>
                                `;
                              }).join('')
                        }
                      </div>
                    </section>

                    <section class="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-5">
                      <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                        Most visited entry pages (${DW.escapeHtml(monthName)})
                      </h3>
                      <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">
                        Pages where visitors first landed each day.
                      </p>
                      <div class="mt-3 divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
                        ${
                          topPages.length === 0
                            ? `<p class="py-5 text-center text-xs text-[#756358] dark:text-[#9CA3AF]">No page visits recorded yet for this month.</p>`
                            : topPages.map(function (row) {
                                return `
                                  <div class="flex items-center justify-between gap-3 py-2.5">
                                    <div class="min-w-0">
                                      <p class="truncate text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">${DW.escapeHtml(friendlyPageName(row.page))}</p>
                                      <p class="truncate font-mono text-[10px] text-[#9A897E] dark:text-[#737B89]">${DW.escapeHtml(row.page)}</p>
                                    </div>
                                    <div class="shrink-0 text-right">
                                      <p class="text-xs font-bold tabular-nums text-[#542407] dark:text-[#F4F5F7]">${Number(row.visitors || 0).toLocaleString()}</p>
                                      <p class="text-[10px] tabular-nums text-[#756358] dark:text-[#9CA3AF]">${Number(row.views || 0).toLocaleString()} views</p>
                                    </div>
                                  </div>
                                `;
                              }).join('')
                        }
                      </div>
                    </section>
                  </div>

                  <p class="px-1 text-[11px] leading-relaxed text-[#756358] dark:text-[#9CA3AF]">
                    Note: <strong>Unique visitors</strong> counts each browser or app installation once per day, once per month, and once per year. <strong>Page views</strong> counts total visits. Admin workspace visits are automatically excluded.
                  </p>
                `
                : ''
            }
          </div>
        `;
        DW.renderIcons();

        const monthSel = document.getElementById('dw-vis-month');
        const yearSel = document.getElementById('dw-vis-year');
        const refreshBtn = document.getElementById('dw-vis-refresh');
        const setupRetry = document.getElementById('dw-vis-setup-retry');
        const activeOnlyBox = document.getElementById('dw-vis-active-only');

        if (monthSel) {
          monthSel.addEventListener('change', function () {
            selectedMonth = Number(monthSel.value) || lagosNow.month;
            loadStats();
          });
        }
        if (yearSel) {
          yearSel.addEventListener('change', function () {
            selectedYear = Number(yearSel.value) || lagosNow.year;
            loadStats();
          });
        }
        if (refreshBtn) {
          refreshBtn.addEventListener('click', loadStats);
        }
        if (setupRetry) {
          setupRetry.addEventListener('click', loadStats);
        }
        if (activeOnlyBox) {
          activeOnlyBox.addEventListener('change', function () {
            showOnlyActiveDays = Boolean(activeOnlyBox.checked);
            render();
          });
        }
        container.querySelectorAll('[data-vis-metric]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            metric = btn.getAttribute('data-vis-metric') === 'views' ? 'views' : 'visitors';
            render();
          });
        });
        container.querySelectorAll('[data-vis-month-pick]').forEach(function (el) {
          el.addEventListener('click', function () {
            const mo = Number(el.getAttribute('data-vis-month-pick'));
            if (mo >= 1 && mo <= 12 && mo !== selectedMonth) {
              selectedMonth = mo;
              loadStats();
            }
          });
        });
      }

      loadStats();
      return {
        update: render,
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
