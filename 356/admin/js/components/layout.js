(function (global) {
  const DW = (global.DW = global.DW || {});

  const MEMBERS_MENU_ITEMS = [
    { id: 'members', label: 'Members Account', icon: 'user-cog' },
    { id: 'attendance', label: 'Attendance', icon: 'calendar-check' },
    { id: 'comments', label: 'Daily Comments', icon: 'message-square' },
    { id: 'community', label: 'Community', icon: 'sparkles' },
  ];

  const INSIGHT_ITEMS = [
    { id: 'visitors', label: 'Website Visitors', icon: 'globe' },
    { id: 'activity', label: 'Reading & attendance', icon: 'activity' },
  ];

  const PAGE_TITLES = {
    overview: 'Welcome to Daily Word',
    studies: 'Create & Publish Bible Study',
    'prepared-studies': 'Prepared Bible Studies',
    quizzes: 'Create & Publish Bible Quiz',
    'prepared-quizzes': 'Prepared Bible Quizzes',
    'quiz-performance': 'Quiz Performance',
    homepage: 'Homepage Image',
    'dashboard-image': 'Dashboard Image',
    'guide-images': 'Website Guide & Videos',
    members: 'Member Accounts',
    attendance: 'Attendance Management',
    comments: 'Daily Verse Comments',
    community: 'Community Reflections',
    visitors: 'Website Visitors',
    'site-studio': 'Site Studio (Visual Editor & Builder)',
    activity: 'Reading & Attendance',
    engagement: 'Verse Engagement',
    notifications: 'Send Push Notification',
    'broadcast-notifications': 'Broadcast Notification',
    'supabase-setup': 'Supabase Setup',
    'admin-settings': 'Administrator Settings',
  };

  const QUICK_JUMP_ITEMS = [
    { id: 'overview', label: 'Overview', keywords: 'dashboard home stats summary' },
    { id: 'studies', label: 'Create & Publish Bible Study', keywords: 'lesson chapter editor write' },
    { id: 'prepared-studies', label: 'Prepared Bible Studies', keywords: 'list draft published studies' },
    { id: 'quizzes', label: 'Create & Publish Bible Quiz', keywords: 'questions answers test quiz builder' },
    { id: 'prepared-quizzes', label: 'Prepared Bible Quizzes', keywords: 'list draft published quizzes edit delete view' },
    { id: 'quiz-performance', label: 'Quiz Performance', keywords: 'scores retakes attempts members day results' },
    { id: 'homepage', label: 'Homepage Image', keywords: 'hero banner photo cover homepage' },
    { id: 'dashboard-image', label: 'Dashboard Image', keywords: 'dashboard hero banner photo cover' },
    { id: 'guide-images', label: 'Website Guide & Videos', keywords: 'how to use walkthrough carousel slides video tutorial clips' },
    { id: 'members', label: 'Members Account', keywords: 'members users accounts profiles email reset' },
    { id: 'attendance', label: 'Attendance Management', keywords: 'mark delete streak attendance' },
    { id: 'comments', label: 'Daily Comments', keywords: 'discussion moderation' },
    { id: 'community', label: 'Community Reflections', keywords: 'public private posts' },
    { id: 'visitors', label: 'Website Visitors', keywords: 'traffic visits analytics daily monthly yearly unique views' },
    { id: 'site-studio', label: 'Site Studio', keywords: 'grapesjs visual editor theme colors fonts announcement custom pages drag drop builder' },
    { id: 'activity', label: 'Reading & Attendance', keywords: 'progress counts totals' },
    { id: 'engagement', label: 'Verse Engagement', keywords: 'likes shares comments' },
    { id: 'notifications', label: 'Send Push Notification', keywords: 'push alerts verse of the day regular push bell mobile' },
    { id: 'broadcast-notifications', label: 'Broadcast Notification', keywords: 'announcement poster image scheduled display only' },
    { id: 'supabase-setup', label: 'Supabase Setup', keywords: 'web push configuration vapid key sql edge function subscriptions' },
    { id: 'admin-settings', label: 'Admin Settings', keywords: 'account sign out theme' },
  ];

  DW.Layout = {
    renderSidebarHtml: function (opts) {
      const activePage = opts.activePage;
      const mobileOpen = opts.mobileOpen;
      const studyMenuOpen = opts.studyMenuOpen;
      const quizMenuOpen = opts.quizMenuOpen;
      const membersMenuOpen = opts.membersMenuOpen;
      const heroImageMenuOpen = opts.heroImageMenuOpen;
      const notificationMenuOpen = opts.notificationMenuOpen;
      const isStudySection =
        activePage === 'studies' ||
        activePage === 'prepared-studies' ||
        activePage === 'engagement';
      const isQuizSection =
        activePage === 'quizzes' ||
        activePage === 'prepared-quizzes' ||
        activePage === 'quiz-performance';
      const isMembersSection =
        activePage === 'members' ||
        activePage === 'attendance' ||
        activePage === 'comments' ||
        activePage === 'community';

      function renderSectionHeader(label) {
        return `
          <div class="mb-1 px-1 lg:mb-1.5">
            <span class="inline-flex items-center rounded-lg border border-[#E4D8CE] bg-[#F6EFE9] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#6A5A50] uppercase dark:border-[#2A2E39] dark:bg-[#191C23] dark:text-[#A1A9B8] lg:px-3 lg:py-1 lg:text-[11px]">
              ${DW.escapeHtml(label)}
            </span>
          </div>
        `;
      }

      function renderNavButton(item) {
        const isActive = activePage === item.id;
        return `
          <button
            type="button"
            data-nav-page="${item.id}"
            class="dw-nav-btn group relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:gap-3 lg:px-3.5 lg:py-2.5 lg:text-sm ${
              isActive
                ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'
            }"
          >
            ${
              isActive
                ? `<span aria-hidden="true" class="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8B3A0E] dark:bg-[#EA6A2C] lg:h-5"></span>`
                : ''
            }
            ${DW.icon(
              item.icon,
              `h-4 w-4 shrink-0 transition-colors lg:h-[18px] lg:w-[18px] ${
                isActive
                  ? 'text-[#8B3A0E] dark:text-[#FB923C]'
                  : 'text-[#96867B] group-hover:text-[#23150E] dark:text-[#737B89] dark:group-hover:text-[#F4F5F7]'
              }`
            )}
            <span class="truncate whitespace-nowrap">${DW.escapeHtml(item.label)}</span>
          </button>
        `;
      }

      return `
        ${
          mobileOpen
            ? `<div id="dw-sidebar-backdrop" class="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] lg:hidden" aria-hidden="true"></div>`
            : ''
        }
        <aside
          class="fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[84vw] shrink-0 flex-col border-r border-[#EAE0D8] bg-white transition-transform duration-200 ease-out dark:border-[#23262F] dark:bg-[#111317] sm:w-[296px] lg:sticky lg:top-0 lg:h-screen lg:w-[284px] lg:max-w-none lg:translate-x-0 ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }"
        >
          <div class="flex items-center justify-between px-4 pb-2.5 pt-4 lg:px-6 lg:pb-4 lg:pt-6">
            <button
              type="button"
              data-nav-page="overview"
              class="dw-nav-btn flex items-center focus:outline-none"
              aria-label="Daily Word Overview"
            >
              <img src="assets/logo2.png" alt="Daily Word" class="block h-7 w-auto object-contain dark:hidden lg:h-9" />
              <img src="assets/logo1.png" alt="Daily Word" class="hidden h-7 w-auto object-contain dark:block lg:h-9" />
            </button>
            <button
              type="button"
              id="dw-sidebar-close-mobile"
              aria-label="Close navigation menu"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-[#756358] hover:bg-[#F8F3EF] dark:text-[#9CA3AF] dark:hover:bg-[#1B1E25] lg:hidden"
            >
              ${DW.icon('x', 'h-4 w-4')}
            </button>
          </div>

          <div class="px-3 pb-2 md:hidden">
            <div class="relative">
              ${DW.icon('search', 'pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9A897E]')}
              <input
                type="search"
                id="dw-drawer-search"
                placeholder="Quick jump…"
                aria-label="Quick jump to admin section"
                class="h-8 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-8 pr-2.5 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#191C23] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
              />
            </div>
            <div id="dw-drawer-search-results" class="mt-1.5 hidden space-y-1 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] p-1 dark:border-[#262932] dark:bg-[#191C23]"></div>
          </div>

          <nav class="flex-1 space-y-3.5 overflow-y-auto px-2.5 py-1.5 lg:space-y-5 lg:px-3.5 lg:py-2" aria-label="Admin navigation">
            <div class="space-y-1">
              ${renderNavButton({ id: 'overview', label: 'Overview', icon: 'layout-dashboard' })}
              ${renderNavButton({ id: 'site-studio', label: 'Site Studio', icon: 'layout-template' })}
            </div>

            <div class="space-y-1">
              ${renderSectionHeader('Content')}

              <div>
                <button
                  type="button"
                  id="dw-study-menu-toggle"
                  aria-expanded="${studyMenuOpen ? 'true' : 'false'}"
                  class="group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:px-3.5 lg:py-2.5 lg:text-sm ${
                    isStudySection
                      ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                      : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'
                  }"
                >
                  ${
                    isStudySection
                      ? `<span aria-hidden="true" class="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8B3A0E] dark:bg-[#EA6A2C] lg:h-5"></span>`
                      : ''
                  }
                  <span class="flex min-w-0 items-center gap-2.5 lg:gap-3">
                    ${DW.icon(
                      'book-open',
                      `h-4 w-4 shrink-0 lg:h-[18px] lg:w-[18px] ${
                        isStudySection
                          ? 'text-[#8B3A0E] dark:text-[#FB923C]'
                          : 'text-[#96867B] group-hover:text-[#23150E] dark:text-[#737B89] dark:group-hover:text-[#F4F5F7]'
                      }`
                    )}
                    <span class="truncate whitespace-nowrap">Daily Bible Study</span>
                  </span>
                  ${DW.icon(
                    'chevron-down',
                    `h-3.5 w-3.5 shrink-0 transition-transform duration-150 lg:h-4 lg:w-4 ${
                      studyMenuOpen ? 'rotate-180' : ''
                    }`
                  )}
                </button>
                ${
                  studyMenuOpen
                    ? `<div class="mt-1 space-y-0.5 pl-4 pr-1 lg:pl-6">
                         <button type="button" data-nav-page="studies" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                           activePage === 'studies'
                             ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                             : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                         }">
                           ${DW.icon('pen-line', 'h-3.5 w-3.5 shrink-0 opacity-85')}
                           <span class="truncate whitespace-nowrap">Create &amp; Publish</span>
                         </button>
                         <button type="button" data-nav-page="prepared-studies" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                           activePage === 'prepared-studies'
                             ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                             : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                         }">
                           ${DW.icon('library', 'h-3.5 w-3.5 shrink-0 opacity-85')}
                           <span class="truncate whitespace-nowrap">Prepared Studies</span>
                         </button>
                         <button type="button" data-nav-page="engagement" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                           activePage === 'engagement'
                             ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                             : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                         }">
                           ${DW.icon('heart', 'h-3.5 w-3.5 shrink-0 opacity-85')}
                           <span class="truncate whitespace-nowrap">Verse engagement</span>
                         </button>
                       </div>`
                    : ''
                }
              </div>

              <div>
                <button
                  type="button"
                  id="dw-quiz-menu-toggle"
                  aria-expanded="${quizMenuOpen ? 'true' : 'false'}"
                  class="group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:px-3.5 lg:py-2.5 lg:text-sm ${
                    isQuizSection
                      ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                      : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'
                  }"
                >
                  ${
                    isQuizSection
                      ? `<span aria-hidden="true" class="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8B3A0E] dark:bg-[#EA6A2C] lg:h-5"></span>`
                      : ''
                  }
                  <span class="flex min-w-0 items-center gap-2.5 lg:gap-3">
                    ${DW.icon(
                      'help-circle',
                      `h-4 w-4 shrink-0 lg:h-[18px] lg:w-[18px] ${
                        isQuizSection
                          ? 'text-[#8B3A0E] dark:text-[#FB923C]'
                          : 'text-[#96867B] group-hover:text-[#23150E] dark:text-[#737B89] dark:group-hover:text-[#F4F5F7]'
                      }`
                    )}
                    <span class="truncate whitespace-nowrap">Bible Quiz Builder</span>
                  </span>
                  ${DW.icon(
                    'chevron-down',
                    `h-3.5 w-3.5 shrink-0 transition-transform duration-150 lg:h-4 lg:w-4 ${
                      quizMenuOpen ? 'rotate-180' : ''
                    }`
                  )}
                </button>
                ${
                  quizMenuOpen
                    ? `<div class="mt-1 space-y-0.5 pl-4 pr-1 lg:pl-6">
                         <button type="button" data-nav-page="quizzes" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                           activePage === 'quizzes'
                             ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                             : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                         }">
                           ${DW.icon('pen-line', 'h-3.5 w-3.5 shrink-0 opacity-85')}
                           <span class="truncate whitespace-nowrap">Create &amp; Publish</span>
                         </button>
                         <button type="button" data-nav-page="prepared-quizzes" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                           activePage === 'prepared-quizzes'
                             ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                             : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                         }">
                           ${DW.icon('list-checks', 'h-3.5 w-3.5 shrink-0 opacity-85')}
                           <span class="truncate whitespace-nowrap">Prepared Quizzes</span>
                         </button>
                         <button type="button" data-nav-page="quiz-performance" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                           activePage === 'quiz-performance'
                             ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                             : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                         }">
                           ${DW.icon('trophy', 'h-3.5 w-3.5 shrink-0 opacity-85')}
                           <span class="truncate whitespace-nowrap">Quiz Performance</span>
                         </button>
                       </div>`
                    : ''
                }
              </div>

              <div>
                <button type="button" id="dw-hero-image-menu-toggle" aria-expanded="${heroImageMenuOpen ? 'true' : 'false'}"
                  class="group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:px-3.5 lg:py-2.5 lg:text-sm ${(activePage === 'homepage' || activePage === 'dashboard-image' || activePage === 'guide-images') ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]' : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'}">
                  ${(activePage === 'homepage' || activePage === 'dashboard-image' || activePage === 'guide-images') ? '<span aria-hidden="true" class="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8B3A0E] dark:bg-[#EA6A2C] lg:h-5"></span>' : ''}
                  <span class="flex min-w-0 items-center gap-2.5 lg:gap-3">
                    ${DW.icon('images', 'h-4 w-4 shrink-0 lg:h-[18px] lg:w-[18px] text-[#96867B] dark:text-[#737B89]')}
                    <span class="truncate whitespace-nowrap">Change Images</span>
                  </span>
                  ${DW.icon('chevron-down', `h-3.5 w-3.5 shrink-0 transition-transform duration-150 lg:h-4 lg:w-4 ${heroImageMenuOpen ? 'rotate-180' : ''}`)}
                </button>
                ${heroImageMenuOpen ? `<div class="mt-1 space-y-0.5 pl-4 pr-1 lg:pl-6">
                  <button type="button" data-nav-page="homepage" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${activePage === 'homepage' ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]' : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'}">
                    ${DW.icon('image', 'h-3.5 w-3.5 shrink-0 opacity-85')}<span class="truncate whitespace-nowrap">Homepage Image</span>
                  </button>
                  <button type="button" data-nav-page="dashboard-image" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${activePage === 'dashboard-image' ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]' : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'}">
                    ${DW.icon('image', 'h-3.5 w-3.5 shrink-0 opacity-85')}<span class="truncate whitespace-nowrap">Dashboard Image</span>
                  </button>
                  <button type="button" data-nav-page="guide-images" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${activePage === 'guide-images' ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]' : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'}">
                    ${DW.icon('gallery-horizontal', 'h-3.5 w-3.5 shrink-0 opacity-85')}<span class="truncate whitespace-nowrap">Website Guide &amp; Videos</span>
                  </button>
                </div>` : ''}
              </div>
            </div>

            <div class="space-y-1">
              ${renderSectionHeader('People')}
              <div>
                <button
                  type="button"
                  id="dw-members-menu-toggle"
                  aria-expanded="${membersMenuOpen ? 'true' : 'false'}"
                  class="group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:px-3.5 lg:py-2.5 lg:text-sm ${
                    isMembersSection
                      ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                      : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'
                  }"
                >
                  ${
                    isMembersSection
                      ? `<span aria-hidden="true" class="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8B3A0E] dark:bg-[#EA6A2C] lg:h-5"></span>`
                      : ''
                  }
                  <span class="flex min-w-0 items-center gap-2.5 lg:gap-3">
                    ${DW.icon(
                      'users',
                      `h-4 w-4 shrink-0 lg:h-[18px] lg:w-[18px] ${
                        isMembersSection
                          ? 'text-[#8B3A0E] dark:text-[#FB923C]'
                          : 'text-[#96867B] group-hover:text-[#23150E] dark:text-[#737B89] dark:group-hover:text-[#F4F5F7]'
                      }`
                    )}
                    <span class="truncate whitespace-nowrap">Members Settings</span>
                  </span>
                  ${DW.icon(
                    'chevron-down',
                    `h-3.5 w-3.5 shrink-0 transition-transform duration-150 lg:h-4 lg:w-4 ${
                      membersMenuOpen ? 'rotate-180' : ''
                    }`
                  )}
                </button>
                ${
                  membersMenuOpen
                    ? `<div class="mt-1 space-y-0.5 pl-4 pr-1 lg:pl-6">
                         ${MEMBERS_MENU_ITEMS.map(function (item) {
                           const active = activePage === item.id;
                           return `
                             <button type="button" data-nav-page="${item.id}" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                               active
                                 ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                                 : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                             }">
                               ${DW.icon(item.icon, 'h-3.5 w-3.5 shrink-0 opacity-85')}
                               <span class="truncate whitespace-nowrap">${DW.escapeHtml(item.label)}</span>
                             </button>
                           `;
                         }).join('')}
                       </div>`
                    : ''
                }
              </div>
            </div>

            <div class="space-y-1">
              ${renderSectionHeader('Insights')}
              ${INSIGHT_ITEMS.map(renderNavButton).join('')}
              <div>
                <button type="button" id="dw-notification-menu-toggle" aria-expanded="${notificationMenuOpen ? 'true' : 'false'}"
                  class="group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:px-3.5 lg:py-2.5 lg:text-sm ${(activePage === 'notifications' || activePage === 'broadcast-notifications' || activePage === 'supabase-setup') ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]' : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'}">
                  <span class="flex min-w-0 items-center gap-2.5 lg:gap-3">${DW.icon('bell', 'h-4 w-4 shrink-0 lg:h-[18px] lg:w-[18px]')}<span class="truncate whitespace-nowrap">Send Notification</span></span>
                  ${DW.icon('chevron-down', `h-3.5 w-3.5 shrink-0 transition-transform duration-150 lg:h-4 lg:w-4 ${notificationMenuOpen ? 'rotate-180' : ''}`)}
                </button>
                ${notificationMenuOpen ? `<div class="mt-1 space-y-0.5 pl-4 pr-1 lg:pl-6">
                  <button type="button" data-nav-page="notifications" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#756358] transition-all duration-150 hover:translate-x-1 hover:bg-[#F5E8DF] hover:text-[#8B3A0E] focus:outline-none focus:ring-2 focus:ring-[#B8794D] dark:text-[#B4A69D] dark:hover:bg-[#38261D] dark:hover:text-[#FB923C]">${DW.icon('send', 'h-3.5 w-3.5 shrink-0')}<span>Send Push Notification</span></button>
                  <button type="button" data-nav-page="broadcast-notifications" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#756358] transition-all duration-150 hover:translate-x-1 hover:bg-[#F5E8DF] hover:text-[#8B3A0E] focus:outline-none focus:ring-2 focus:ring-[#B8794D] dark:text-[#B4A69D] dark:hover:bg-[#38261D] dark:hover:text-[#FB923C]">${DW.icon('megaphone', 'h-3.5 w-3.5 shrink-0')}<span>Broadcast Notification</span></button>
                  <button type="button" data-nav-page="supabase-setup" class="dw-nav-btn flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#756358] transition-all duration-150 hover:translate-x-1 hover:bg-[#F5E8DF] hover:text-[#8B3A0E] focus:outline-none focus:ring-2 focus:ring-[#B8794D] dark:text-[#B4A69D] dark:hover:bg-[#38261D] dark:hover:text-[#FB923C]">${DW.icon('database', 'h-3.5 w-3.5 shrink-0')}<span>Supabase Setup</span></button>
                </div>` : ''}
              </div>
            </div>
          </nav>

          <div class="px-2.5 pb-2.5 pt-1.5 lg:px-3.5 lg:pb-3.5 lg:pt-2">
            <div class="relative overflow-hidden rounded-xl bg-[#F9D8C2] p-2.5 text-center dark:border dark:border-[#4D2C1C] dark:bg-gradient-to-b dark:from-[#261913] dark:to-[#181414] lg:p-3">
              <p class="font-display text-[11px] font-bold text-[#23150E] dark:text-[#F4F5F7] lg:text-xs">
                2027 Reading Plan
              </p>
              <p class="mt-0.5 text-[10px] leading-tight text-[#6B442E] dark:text-[#C5B3A7] lg:text-[11px]">
                365 chapters · Genesis to Revelation
              </p>
              <button
                type="button"
                data-nav-page="studies"
                class="dw-nav-btn mt-2 inline-flex h-7 w-full items-center justify-center rounded-lg bg-[#8B3A0E] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] lg:mt-2.5 lg:h-8"
              >Prepare Study</button>
            </div>
          </div>
        </aside>
      `;
    },

    renderTopBarHtml: function (opts) {
      const activePage = opts.activePage;
      const theme = opts.theme;
      const adminEmail = opts.adminEmail || '';
      const adminFullName = opts.adminFullName || '';
      const adminAvatarUrl = opts.adminAvatarUrl || '';
      const roleLabel = opts.adminRole === 'super_admin' ? 'Super Admin' : 'Admin';
      const displayName = adminFullName || roleLabel;
      const firstName = adminFullName ? adminFullName.split(/\s+/)[0] : 'Admin';
      const nameParts = (adminFullName || '').trim().split(/\s+/).filter(Boolean);
      const initials =
        nameParts.length >= 2
          ? `${nameParts[0][0]}${nameParts[1][0]}`.toUpperCase()
          : (adminFullName || adminEmail || 'AD').slice(0, 2).toUpperCase();

      return `
        <header class="flex items-center justify-between gap-2 pb-4 sm:gap-4 sm:pb-6">
          <div class="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              id="dw-mobile-menu-open"
              aria-label="Open navigation menu"
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white text-[#23150E] transition-colors hover:bg-[#FAF5F1] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:hover:bg-[#22252D] sm:h-10 sm:w-10 lg:hidden"
            >
              ${DW.icon('menu', 'h-4 w-4 sm:h-5 sm:w-5')}
            </button>
            <div class="min-w-0 flex-1">
              <p class="truncate text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                ${activePage === 'overview' ? `Good day, ${DW.escapeHtml(firstName)}` : 'Daily Word Control Centre'}
              </p>
              <h1 class="truncate font-display text-[15px] font-bold leading-snug tracking-tight text-[#542407] dark:text-[#F4F5F7] sm:text-xl lg:text-2xl">
                ${DW.escapeHtml(PAGE_TITLES[activePage] || 'Daily Word')}
              </h1>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <a
              href="../index.html"
              target="_blank"
              rel="noopener noreferrer"
              title="Open live public Daily Word website"
              class="dw-open-public-site inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#542407] transition-colors hover:bg-[#FAF5F1] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:hover:bg-[#22252D] sm:h-10 sm:px-3"
            >
              ${DW.icon('external-link', 'h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]')}
              <span class="hidden sm:inline">View site</span>
            </a>

            <button
              type="button"
              id="dw-topbar-theme-toggle"
              aria-label="${theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}"
              title="${theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}"
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white text-[#542407] transition-colors hover:bg-[#FAF5F1] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#FB923C] dark:hover:bg-[#22252D] sm:h-10 sm:w-10"
            >
              ${DW.icon(theme === 'dark' ? 'sun' : 'moon', 'h-4 w-4 sm:h-[18px] sm:w-[18px]')}
            </button>

            <button
              type="button"
              data-nav-page="admin-settings"
              aria-label="Open administrator settings"
              class="dw-nav-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white text-left transition-colors hover:bg-[#FAF5F1] dark:border-[#262932] dark:bg-[#16181D] dark:hover:bg-[#22252D] sm:h-10 sm:w-auto sm:gap-2.5 sm:px-2.5 sm:pr-3"
            >
              <span class="relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#8B3A0E] text-[11px] font-semibold text-white dark:bg-[#EA6A2C] sm:h-7 sm:w-7 sm:text-xs">
                <span class="pointer-events-none select-none">${initials ? DW.escapeHtml(initials) : DW.icon('user', 'h-3.5 w-3.5')}</span>
                ${
                  adminAvatarUrl
                    ? `<img src="${DW.escapeHtml(adminAvatarUrl)}" alt="${DW.escapeHtml(displayName)}" class="absolute inset-0 h-full w-full object-cover" onerror="this.style.display='none'" />`
                    : ''
                }
              </span>
              <span class="hidden text-xs leading-tight sm:block">
                <span class="block max-w-[120px] truncate font-semibold text-[#23150E] dark:text-[#F4F5F7]">${DW.escapeHtml(displayName)}</span>
                <span class="block max-w-[120px] truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                  ${DW.escapeHtml(adminFullName ? roleLabel : adminEmail || 'Settings')}
                </span>
              </span>
            </button>

            <div class="relative hidden w-56 md:block lg:w-64">
              ${DW.icon('search', 'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]')}
              <input
                type="search"
                id="dw-topbar-search"
                placeholder="Search sections…"
                aria-label="Search admin sections"
                class="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white pl-10 pr-3 text-sm text-[#23150E] placeholder-[#9A897E] transition-colors focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
              />
              <div id="dw-topbar-search-dropdown" class="hidden absolute right-0 top-12 z-30 w-full overflow-hidden rounded-xl border border-[#E7DCD4] bg-white py-1.5 shadow-lg dark:border-[#262932] dark:bg-[#16181D]"></div>
            </div>
          </div>
        </header>
      `;
    },

    bindTopBarSearch: function (onNavigate) {
      const input = document.getElementById('dw-topbar-search');
      const dropdown = document.getElementById('dw-topbar-search-dropdown');
      if (!input || !dropdown) return;

      function updateMatches() {
        const q = input.value.trim().toLowerCase();
        if (!q) {
          dropdown.classList.add('hidden');
          dropdown.innerHTML = '';
          return;
        }
        const matches = QUICK_JUMP_ITEMS.filter(function (item) {
          return item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q);
        }).slice(0, 6);

        if (matches.length === 0) {
          dropdown.classList.add('hidden');
          dropdown.innerHTML = '';
          return;
        }
        dropdown.innerHTML = matches
          .map(function (item) {
            return `
              <button
                type="button"
                data-jump-page="${item.id}"
                class="dw-jump-btn flex w-full items-center justify-between px-3.5 py-2 text-left text-sm text-[#23150E] hover:bg-[#FAF5F1] dark:text-[#F4F5F7] dark:hover:bg-[#22252D]"
              >
                <span class="truncate">${DW.escapeHtml(item.label)}</span>
                <span class="text-xs text-[#8B3A0E] dark:text-[#FB923C]">Open</span>
              </button>
            `;
          })
          .join('');
        dropdown.classList.remove('hidden');

        dropdown.querySelectorAll('.dw-jump-btn').forEach(function (btn) {
          btn.addEventListener('mousedown', function (e) {
            e.preventDefault();
            const page = btn.getAttribute('data-jump-page');
            input.value = '';
            dropdown.classList.add('hidden');
            onNavigate(page);
          });
        });
      }

      input.addEventListener('input', updateMatches);
      input.addEventListener('focus', updateMatches);
      input.addEventListener('blur', function () {
        window.setTimeout(function () {
          dropdown.classList.add('hidden');
        }, 160);
      });
    },

    bindDrawerSearch: function (onNavigate) {
      const input = document.getElementById('dw-drawer-search');
      const results = document.getElementById('dw-drawer-search-results');
      if (!input || !results) return;

      function updateMatches() {
        const q = input.value.trim().toLowerCase();
        if (!q) {
          results.classList.add('hidden');
          results.innerHTML = '';
          return;
        }
        const matches = QUICK_JUMP_ITEMS.filter(function (item) {
          return item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q);
        }).slice(0, 6);

        if (matches.length === 0) {
          results.innerHTML = `<p class="px-2.5 py-1.5 text-[11px] text-[#756358] dark:text-[#9CA3AF]">No matching section</p>`;
          results.classList.remove('hidden');
          return;
        }
        results.innerHTML = matches
          .map(function (item) {
            return `
              <button
                type="button"
                data-jump-page="${item.id}"
                class="dw-drawer-jump flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[#23150E] hover:bg-white dark:text-[#F4F5F7] dark:hover:bg-[#16181D]"
              >
                <span class="truncate">${DW.escapeHtml(item.label)}</span>
                <span class="ml-2 shrink-0 text-[10px] font-semibold text-[#8B3A0E] dark:text-[#FB923C]">Go</span>
              </button>
            `;
          })
          .join('');
        results.classList.remove('hidden');

        results.querySelectorAll('.dw-drawer-jump').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const page = btn.getAttribute('data-jump-page');
            input.value = '';
            results.classList.add('hidden');
            onNavigate(page);
          });
        });
      }

      input.addEventListener('input', updateMatches);
    },
  };
})(window);
