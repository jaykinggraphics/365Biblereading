(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  DW.Pages.OverviewPage = {
    mount: function (container, ctx) {
      let halfYear = 'H1';
      let selectedMonthIdx = 0;
      let alive = true;

      function buildSparkData(visibleSlice) {
        const maxVal = Math.max(31, ...visibleSlice);
        const width = 280;
        const height = 104;
        const padX = 14;
        const padY = 14;
        const innerW = width - padX * 2;
        const innerH = height - padY * 2;

        const points = visibleSlice.map(function (val, i) {
          const x = padX + (i / 5) * innerW;
          const ratio = val / maxVal;
          const y = padY + innerH - ratio * innerH;
          return { x: x, y: y, val: val };
        });

        if (points.length === 0) {
          return { linePath: '', areaPath: '', points: [], width: width, height: height };
        }

        let linePath = `M ${points[0].x} ${points[0].y}`;
        for (let i = 0; i < points.length - 1; i++) {
          const p0 = points[i];
          const p1 = points[i + 1];
          const cx = (p0.x + p1.x) / 2;
          linePath += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
        }

        const areaPath = `${linePath} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`;
        return { linePath: linePath, areaPath: areaPath, points: points, width: width, height: height };
      }

      function render() {
        if (!alive) return;
        const stats = ctx.getStats();
        const loading = ctx.getLoading();
        const todayFullLabel = DW.lagosFullDateLabel();
        const monthlyCounts = (stats && stats.monthlyPreparedCounts) || Array(12).fill(0);
        const startMonth = halfYear === 'H1' ? 0 : 6;
        const visibleSlice = monthlyCounts.slice(startMonth, startMonth + 6);
        const visibleLabels = SHORT_MONTHS.slice(startMonth, startMonth + 6);
        const activeLocalIdx =
          selectedMonthIdx >= startMonth && selectedMonthIdx < startMonth + 6
            ? selectedMonthIdx - startMonth
            : 0;
        const sparkData = buildSparkData(visibleSlice);

        const studiesPrepared = (stats && stats.studiesTotal) || 0;
        const studiesPublished = (stats && stats.studiesPublished) || 0;
        const readinessPct = Math.min(100, Math.round((studiesPrepared / DW.PLAN_DAYS) * 100));
        const ringRadius = 32;
        const ringCirc = 2 * Math.PI * ringRadius;
        const ringOffset = ringCirc - (readinessPct / 100) * ringCirc;

        const kpiCards = [
          {
            label: 'Total members',
            value: stats ? stats.members.toLocaleString() : '—',
            icon: 'users',
          },
          {
            label: 'Verse likes',
            value: stats ? stats.likes.toLocaleString() : '—',
            icon: 'heart',
          },
          {
            label: 'Daily comments',
            value: stats ? stats.comments.toLocaleString() : '—',
            icon: 'message-square',
          },
        ];

        const quickAccessItems = [
          { title: 'Review members', subtitle: 'Accounts & resets', page: 'members', icon: 'users' },
          { title: 'Prepare daily study', subtitle: '2027 reading lessons', page: 'studies', icon: 'book-open' },
          { title: 'Moderate comments', subtitle: 'Daily verse discussion', page: 'comments', icon: 'message-square' },
          { title: 'Reading activity', subtitle: 'Progress & attendance', page: 'activity', icon: 'activity' },
        ];

        const communityRows = [
          { title: 'Public reflections', subtitle: 'Review & visibility', page: 'community', icon: 'sparkles' },
          { title: 'Attendance control', subtitle: 'Mark or adjust records', page: 'attendance', icon: 'calendar-check' },
          { title: 'Verse engagement', subtitle: 'Likes, shares & dates', page: 'engagement', icon: 'heart' },
        ];

        container.innerHTML = `
          <div class="space-y-4 sm:space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-2.5">
              <p class="text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
                ${DW.escapeHtml(todayFullLabel)} · Africa/Lagos
              </p>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-12">
              <div class="flex flex-col gap-4 sm:gap-5 xl:col-span-8">
                <div class="grid grid-cols-3 gap-2 sm:gap-4">
                  ${kpiCards
                    .map(function (card) {
                      return `
                        <article class="flex h-full min-w-0 flex-col justify-between rounded-xl border border-[#EAE0D8] bg-white p-2.5 transition-colors dark:border-[#262932] dark:bg-[#16181D] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.03)_inset] sm:rounded-2xl sm:p-5">
                          <div class="flex items-center">
                            <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9 sm:rounded-xl">
                              ${DW.icon(card.icon, 'h-3.5 w-3.5 sm:h-[18px] sm:w-[18px]')}
                            </span>
                          </div>
                          <div class="mt-2 min-w-0 sm:mt-4">
                            <p class="text-[11px] font-medium leading-tight text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                              ${DW.escapeHtml(card.label)}
                            </p>
                            <p class="mt-0.5 font-display text-lg font-bold tracking-tight text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1 sm:text-2xl">
                              ${DW.escapeHtml(card.value)}
                            </p>
                          </div>
                        </article>
                      `;
                    })
                    .join('')}
                </div>

                ${(() => {
                  const vis = stats && stats.visitors;
                  const needsSetup = Boolean(stats && stats.visitorsNeedsSetup);
                  const lagosNow = DW.getLagosDate();
                  const monthLabel = DW.MONTHS[lagosNow.month - 1] || 'Month';
                  return `
                    <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-4">
                      <div class="flex flex-wrap items-center justify-between gap-2 pb-3">
                        <div class="flex items-center gap-2">
                          <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                            ${DW.icon('globe', 'h-3.5 w-3.5')}
                          </span>
                          <div>
                            <h3 class="font-display text-xs font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-sm">Website visitors</h3>
                            <p class="text-[10px] text-[#756358] dark:text-[#9CA3AF]">Unique visitors · day, month &amp; year</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          data-nav-page="visitors"
                          class="dw-nav-btn inline-flex h-8 items-center gap-1 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-[11px] font-semibold text-[#542407] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                        >
                          <span>View details</span>
                          ${DW.icon('arrow-up-right', 'h-3.5 w-3.5')}
                        </button>
                      </div>
                      ${
                        needsSetup
                          ? `<p class="rounded-xl bg-[#FFF8F2] px-3 py-2 text-xs text-[#6B442E] dark:bg-[#1D1512] dark:text-[#C5B3A7]">Run <strong>supabase/site_visitors_setup.sql</strong> in Supabase SQL Editor to start counting visitors.</p>`
                          : `<div class="grid grid-cols-3 gap-2 sm:gap-3">
                              <div class="rounded-xl bg-[#FAF6F3] px-2.5 py-2 dark:bg-[#101115] sm:px-3.5 sm:py-2.5">
                                <p class="text-[10px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-[11px]">Today</p>
                                <p class="mt-0.5 font-display text-base font-bold tabular-nums text-[#542407] dark:text-[#F4F5F7] sm:text-xl">${vis ? Number(vis.today_visitors || 0).toLocaleString() : '—'}</p>
                                <p class="text-[10px] tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">${vis ? `${Number(vis.today_views || 0).toLocaleString()} views` : 'Africa/Lagos'}</p>
                              </div>
                              <div class="rounded-xl bg-[#FAF6F3] px-2.5 py-2 dark:bg-[#101115] sm:px-3.5 sm:py-2.5">
                                <p class="text-[10px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-[11px]">${DW.escapeHtml(monthLabel)}</p>
                                <p class="mt-0.5 font-display text-base font-bold tabular-nums text-[#542407] dark:text-[#F4F5F7] sm:text-xl">${vis ? Number(vis.month_visitors || 0).toLocaleString() : '—'}</p>
                                <p class="text-[10px] tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">${vis ? `${Number(vis.month_views || 0).toLocaleString()} views` : 'This month'}</p>
                              </div>
                              <div class="rounded-xl bg-[#FAF6F3] px-2.5 py-2 dark:bg-[#101115] sm:px-3.5 sm:py-2.5">
                                <p class="text-[10px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-[11px]">Year ${lagosNow.year}</p>
                                <p class="mt-0.5 font-display text-base font-bold tabular-nums text-[#542407] dark:text-[#F4F5F7] sm:text-xl">${vis ? Number(vis.year_visitors || 0).toLocaleString() : '—'}</p>
                                <p class="text-[10px] tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">${vis ? `${Number(vis.year_views || 0).toLocaleString()} views` : 'This year'}</p>
                              </div>
                            </div>`
                      }
                    </section>
                  `;
                })()}

                <section class="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.03)_inset] sm:p-6 lg:p-7">
                  <div class="max-w-2xl">
                    <p class="text-[11px] font-semibold tracking-wider text-[#8B3A0E] uppercase dark:text-[#FB923C] sm:text-xs">
                      365 Bible Reading · 2027
                    </p>
                    <h2 class="mt-1.5 font-display text-lg font-bold leading-snug text-[#542407] dark:text-[#F4F5F7] sm:mt-2 sm:text-xl lg:text-2xl">
                      Helping people stay rooted in God's Word, one day at a time.
                    </h2>
                    <p class="mt-2 text-xs leading-relaxed text-[#756358] dark:text-[#9CA3AF] sm:mt-2.5 sm:text-sm">
                      Prepare chapter-based Bible studies, publish daily quizzes, and keep the reading community connected.
                    </p>
                    <div class="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5 sm:gap-3">
                      <button
                        type="button"
                        data-nav-page="studies"
                        class="dw-nav-btn inline-flex h-9 items-center rounded-xl bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10 sm:px-4 sm:text-sm"
                      >Prepare a Bible Study</button>
                      <button
                        type="button"
                        data-nav-page="quizzes"
                        class="dw-nav-btn inline-flex h-9 items-center rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:px-4 sm:text-sm"
                      >Quiz Builder</button>
                    </div>
                  </div>
                </section>

                <div class="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
                  <section class="flex h-full flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-5">
                    <div>
                      <div class="flex items-center justify-between pb-3">
                        <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                          Quick access
                        </h3>
                        <span class="text-xs text-[#9A897E] dark:text-[#737B89]">Shortcuts</span>
                      </div>
                      <div class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
                        ${quickAccessItems
                          .map(function (item) {
                            return `
                              <button
                                type="button"
                                data-nav-page="${item.page}"
                                class="dw-nav-btn group flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors first:pt-1 last:pb-1 sm:py-3"
                              >
                                <div class="flex min-w-0 items-center gap-3">
                                  <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] transition-colors group-hover:bg-[#8B3A0E] group-hover:text-white dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] dark:group-hover:bg-[#EA6A2C] dark:group-hover:text-white sm:h-9 sm:w-9">
                                    ${DW.icon(item.icon, 'h-4 w-4')}
                                  </span>
                                  <div class="min-w-0">
                                    <p class="truncate text-[13px] font-semibold text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                                      ${DW.escapeHtml(item.title)}
                                    </p>
                                    <p class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                                      ${DW.escapeHtml(item.subtitle)}
                                    </p>
                                  </div>
                                </div>
                                ${DW.icon('arrow-up-right', 'h-4 w-4 shrink-0 text-[#9A897E] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#8B3A0E] dark:group-hover:text-[#FB923C]')}
                              </button>
                            `;
                          })
                          .join('')}
                      </div>
                    </div>
                  </section>

                  <section class="flex h-full flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-5">
                    <div>
                      <div class="flex items-center justify-between pb-3">
                        <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                          Community &amp; operations
                        </h3>
                        <span class="text-xs text-[#9A897E] dark:text-[#737B89]">Moderation</span>
                      </div>
                      <div class="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
                        ${communityRows
                          .map(function (item) {
                            return `
                              <button
                                type="button"
                                data-nav-page="${item.page}"
                                class="dw-nav-btn group flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors first:pt-1 sm:py-3"
                              >
                                <div class="flex min-w-0 items-center gap-3">
                                  <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9">
                                    ${DW.icon(item.icon, 'h-4 w-4')}
                                  </span>
                                  <div class="min-w-0">
                                    <p class="truncate text-[13px] font-semibold text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                                      ${DW.escapeHtml(item.title)}
                                    </p>
                                    <p class="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                                      ${DW.escapeHtml(item.subtitle)}
                                    </p>
                                  </div>
                                </div>
                                ${DW.icon('arrow-up-right', 'h-4 w-4 shrink-0 text-[#9A897E] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#8B3A0E] dark:group-hover:text-[#FB923C]')}
                              </button>
                            `;
                          })
                          .join('')}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-nav-page="community"
                      class="dw-nav-btn mt-3.5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:mt-4 sm:h-10"
                    >
                      <span>View community reflections</span>
                      ${DW.icon('arrow-up-right', 'h-3.5 w-3.5')}
                    </button>
                  </section>
                </div>
              </div>

              <div class="flex flex-col gap-4 sm:gap-5 xl:col-span-4">
                <section class="flex flex-1 flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Public reflections</span>
                      <span class="text-xs text-[#9A897E] dark:text-[#737B89]">Community posts</span>
                    </div>
                    <p class="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-2 sm:text-3xl">
                      ${stats ? stats.reflections.toLocaleString() : '—'}
                    </p>

                    <div class="mt-5 flex items-center justify-between rounded-xl bg-[#FAF6F3] p-1 dark:bg-[#101115]">
                      <button
                        type="button"
                        id="dw-overview-h1"
                        class="flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                          halfYear === 'H1'
                            ? 'bg-white text-[#542407] shadow-xs dark:border dark:border-[#2E323D] dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                            : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                        }"
                      >Jan – Jun</button>
                      <button
                        type="button"
                        id="dw-overview-h2"
                        class="flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                          halfYear === 'H2'
                            ? 'bg-white text-[#542407] shadow-xs dark:border dark:border-[#2E323D] dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                            : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                        }"
                      >Jul – Dec</button>
                    </div>

                    <p class="mt-4 text-xs text-[#756358] dark:text-[#9CA3AF]">
                      ${DW.escapeHtml(DW.MONTHS[selectedMonthIdx])} prepared studies:
                      <strong class="font-semibold text-[#542407] tabular-nums dark:text-[#F4F5F7]">
                        ${monthlyCounts[selectedMonthIdx]}
                      </strong>
                    </p>
                  </div>

                  <div class="mt-4">
                    <svg
                      viewBox="0 0 ${sparkData.width} ${sparkData.height}"
                      class="h-28 w-full overflow-visible"
                      role="img"
                      aria-label="Prepared daily Bible studies by month"
                    >
                      <defs>
                        <linearGradient id="dailyWordSparkFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stop-color="#E86324" stop-opacity="0.28" />
                          <stop offset="100%" stop-color="#E86324" stop-opacity="0.02" />
                        </linearGradient>
                      </defs>
                      ${sparkData.areaPath ? `<path d="${sparkData.areaPath}" fill="url(#dailyWordSparkFill)" />` : ''}
                      ${
                        sparkData.linePath
                          ? `<path d="${sparkData.linePath}" fill="none" stroke="#8B3A0E" class="dark:stroke-[#FB923C]" stroke-width="2.25" stroke-linecap="round" />`
                          : ''
                      }
                      ${
                        sparkData.points[activeLocalIdx]
                          ? `<line
                               x1="${sparkData.points[activeLocalIdx].x}"
                               y1="${sparkData.points[activeLocalIdx].y}"
                               x2="${sparkData.points[activeLocalIdx].x}"
                               y2="${sparkData.height}"
                               stroke="#E86324"
                               stroke-opacity="0.45"
                               stroke-dasharray="3 3"
                             />
                             <circle
                               cx="${sparkData.points[activeLocalIdx].x}"
                               cy="${sparkData.points[activeLocalIdx].y}"
                               r="4.5"
                               fill="#E86324"
                               class="stroke-white dark:stroke-[#16181D]"
                               stroke-width="2"
                             />`
                          : ''
                      }
                    </svg>

                    <div class="mt-2 grid grid-cols-6 gap-1">
                      ${visibleLabels
                        .map(function (label, idx) {
                          const fullIdx = startMonth + idx;
                          const active = selectedMonthIdx === fullIdx;
                          return `
                            <button
                              type="button"
                              data-month-idx="${fullIdx}"
                              class="dw-overview-month rounded-lg py-1 text-center text-[11px] font-semibold transition-colors ${
                                active
                                  ? 'bg-[#E86324] text-white'
                                  : 'text-[#756358] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]'
                              }"
                            >${label}</button>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                </section>

                <div class="pt-2">
                  <div aria-hidden="true" class="mx-7 h-2 rounded-t-2xl bg-[#84370F]/25 dark:bg-[#9A3A10]/25"></div>
                  <div aria-hidden="true" class="mx-3.5 h-2 rounded-t-2xl bg-[#84370F]/50 dark:bg-[#9A3A10]/45"></div>
                  <section class="rounded-2xl bg-[#84370F] p-4 text-white shadow-md dark:border dark:border-[#B54B1D]/35 dark:bg-gradient-to-br dark:from-[#9A3A10] dark:to-[#5C2108] sm:p-6">
                    <div class="flex items-center justify-between gap-3 sm:gap-4">
                      <div class="min-w-0">
                        <p class="text-[11px] font-medium text-[#F5D6C0] sm:text-xs">2027 Plan Readiness</p>
                        <h3 class="mt-0.5 font-display text-base font-bold text-white sm:mt-1 sm:text-lg">365 Bible Journey</h3>
                        <p class="mt-2 text-[11px] text-[#F5D6C0] tabular-nums sm:mt-3 sm:text-xs">
                          ${studiesPrepared} / ${DW.PLAN_DAYS} prepared · ${studiesPublished} published
                        </p>
                        <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15 sm:mt-2.5">
                          <div class="h-full rounded-full bg-[#F5B084] transition-all duration-300" style="width: ${readinessPct}%"></div>
                        </div>
                      </div>
                      <div class="relative flex h-16 w-16 shrink-0 items-center justify-center sm:h-20 sm:w-20">
                        <svg class="h-16 w-16 -rotate-90 sm:h-20 sm:w-20" viewBox="0 0 80 80" aria-hidden="true">
                          <circle cx="40" cy="40" r="${ringRadius}" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="7" />
                          <circle
                            cx="40"
                            cy="40"
                            r="${ringRadius}"
                            fill="none"
                            stroke="#F5B084"
                            stroke-width="7"
                            stroke-linecap="round"
                            stroke-dasharray="${ringCirc}"
                            stroke-dashoffset="${ringOffset}"
                          />
                        </svg>
                        <span class="absolute font-display text-sm font-bold text-white tabular-nums">${readinessPct}%</span>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </div>
          </div>
        `;
        DW.renderIcons();

        const h1Btn = document.getElementById('dw-overview-h1');
        const h2Btn = document.getElementById('dw-overview-h2');
        if (h1Btn) {
          h1Btn.addEventListener('click', function () {
            halfYear = 'H1';
            selectedMonthIdx = 0;
            render();
          });
        }
        if (h2Btn) {
          h2Btn.addEventListener('click', function () {
            halfYear = 'H2';
            selectedMonthIdx = 8;
            render();
          });
        }
        container.querySelectorAll('.dw-overview-month').forEach(function (btn) {
          btn.addEventListener('click', function () {
            selectedMonthIdx = Number(btn.getAttribute('data-month-idx'));
            render();
          });
        });
        container.querySelectorAll('.dw-nav-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            ctx.onNavigate(btn.getAttribute('data-nav-page'));
          });
        });
      }

      render();
      return {
        update: render,
        unmount: function () {
          alive = false;
        },
      };
    },
  };
})(window);
