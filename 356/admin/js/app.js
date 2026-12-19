(function (global) {
  const DW = (global.DW = global.DW || {});

  const ADMIN_THEME_KEY = 'dailyword_admin_theme_v1';
  const ADMIN_IDLE_KEY = 'dailyword_admin_last_activity_v1';
  const ADMIN_PAGE_KEY = 'dailyword_admin_page_v1';
  const ADMIN_STUDY_DATE_KEY = 'dailyword_admin_study_date_v1';
  const ADMIN_QUIZ_DATE_KEY = 'dailyword_admin_quiz_date_v1';
  const ADMIN_IDLE_LIMIT = 3 * 60 * 60 * 1000;
  const VALID_ADMIN_PAGES = new Set([
    'overview',
    'studies',
    'prepared-studies',
    'quizzes',
    'prepared-quizzes',
    'quiz-performance',
    'homepage',
    'dashboard-image',
    'guide-images',
    'members',
    'attendance',
    'comments',
    'community',
    'activity',
    'visitors',
    'site-studio',
    'engagement',
    'notifications',
    'broadcast-notifications',
    'supabase-setup',
    'admin-settings',
  ]);
  const STUDY_GROUP_PAGES = new Set(['studies', 'prepared-studies', 'engagement']);
  const QUIZ_GROUP_PAGES = new Set(['quizzes', 'prepared-quizzes', 'quiz-performance']);
  const MEMBERS_GROUP_PAGES = new Set(['members', 'attendance', 'comments', 'community']);
  const IMAGE_GROUP_PAGES = new Set(['homepage', 'dashboard-image', 'guide-images']);

  function readHashPage() {
    try {
      const raw = String(window.location.hash || '').replace(/^#\/?/, '').trim();
      if (!raw) return '';
      if (raw.indexOf('page=') === 0) {
        const val = decodeURIComponent(raw.slice(5).split('&')[0] || '').trim();
        return VALID_ADMIN_PAGES.has(val) ? val : '';
      }
      const clean = raw.split(/[?&/]/)[0].trim();
      return VALID_ADMIN_PAGES.has(clean) ? clean : '';
    } catch {
      return '';
    }
  }

  function readPersistedPage() {
    const fromHash = readHashPage();
    if (fromHash) return fromHash;
    try {
      const fromSession = sessionStorage.getItem(ADMIN_PAGE_KEY) || '';
      if (VALID_ADMIN_PAGES.has(fromSession)) return fromSession;
    } catch {
      // ignore
    }
    try {
      const fromLocal = localStorage.getItem(ADMIN_PAGE_KEY) || '';
      if (VALID_ADMIN_PAGES.has(fromLocal)) return fromLocal;
    } catch {
      // ignore
    }
    return 'overview';
  }

  function persistActivePage(page) {
    const safePage = VALID_ADMIN_PAGES.has(page) ? page : 'overview';
    try {
      sessionStorage.setItem(ADMIN_PAGE_KEY, safePage);
    } catch {
      // ignore
    }
    try {
      localStorage.setItem(ADMIN_PAGE_KEY, safePage);
    } catch {
      // ignore
    }
    try {
      const nextHash = `#${safePage}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
      }
    } catch {
      // ignore
    }
  }

  function readPersistedDate(key, fallback) {
    try {
      const val = sessionStorage.getItem(key) || localStorage.getItem(key) || '';
      if (/^2027-\d{2}-\d{2}$/.test(val)) return val;
    } catch {
      // ignore
    }
    return fallback;
  }

  function persistDate(key, value) {
    if (!/^2027-\d{2}-\d{2}$/.test(String(value || ''))) return;
    try {
      sessionStorage.setItem(key, value);
      localStorage.setItem(key, value);
    } catch {
      // ignore
    }
  }

  DW.App = (function () {
    let theme = 'light';
    try {
      theme = localStorage.getItem(ADMIN_THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      theme = 'light';
    }

    const initialPage = readPersistedPage();

    let authChecking = true;
    let loadingPercent = 8;
    let loadingTimer = null;
    let currentAdmin = null;
    let currentRole = 'admin';
    let currentAdminProfile = { fullName: '', username: '', avatarUrl: '' };
    let loginError = '';

    let activePage = initialPage;
    let pageHistory = [initialPage];
    let mobileMenuOpen = false;
    let studyMenuOpen = STUDY_GROUP_PAGES.has(initialPage);
    let quizMenuOpen = QUIZ_GROUP_PAGES.has(initialPage);
    let membersMenuOpen = MEMBERS_GROUP_PAGES.has(initialPage);
    let heroImageMenuOpen = IMAGE_GROUP_PAGES.has(initialPage);
    let notificationMenuOpen = ['notifications', 'broadcast-notifications', 'supabase-setup'].includes(initialPage);

    let notice = null;
    let noticeTimer = null;

    let studyDate = readPersistedDate(ADMIN_STUDY_DATE_KEY, '2027-01-01');
    let quizDate = readPersistedDate(ADMIN_QUIZ_DATE_KEY, '2027-01-01');

    let overviewStats = null;
    let overviewLoading = false;

    let activePageInstance = null;
    let idleTimer = null;
    let idleListenersBound = false;
    let mobileEscapeBound = false;

    function syncTheme() {
      const root = document.documentElement;
      root.classList.toggle('dark', theme === 'dark');
      root.dataset.adminTheme = theme;
      try {
        localStorage.setItem(ADMIN_THEME_KEY, theme);
      } catch {
        // ignore storage failure
      }
    }

    function setTheme(nextTheme) {
      theme = nextTheme === 'dark' ? 'dark' : 'light';
      syncTheme();
      if (authChecking || !currentAdmin) {
        renderRoot();
      } else {
        renderTopBar();
        if (activePage === 'admin-settings' && activePageInstance && activePageInstance.update) {
          activePageInstance.update();
        }
      }
    }

    function toggleTheme() {
      setTheme(theme === 'dark' ? 'light' : 'dark');
    }

    function renderToast() {
      const toastSlot = document.getElementById('dw-toast-slot');
      if (!toastSlot) return;
      toastSlot.innerHTML = DW.renderToastHtml(notice);
      DW.renderIcons();
      const dismissBtn = document.getElementById('dw-toast-dismiss');
      if (dismissBtn) {
        dismissBtn.addEventListener('click', function () {
          notice = null;
          renderToast();
        });
      }
    }

    function showNotice(message, bad) {
      notice = { id: Date.now(), message: message, bad: Boolean(bad) };
      if (noticeTimer) window.clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(function () {
        notice = null;
        renderToast();
      }, 4800);
      renderToast();
    }

    async function loadCurrentAdminProfile(user) {
      if (!user || !user.id) return;
      const meta = (user && user.user_metadata) || {};
      const fallbackFullName = String(
        meta.full_name ||
          meta.fullName ||
          [meta.first_name, meta.last_name].filter(Boolean).join(' ') ||
          meta.name ||
          ''
      ).trim();
      const fallbackUsername = String(meta.username || meta.user_name || '').trim();
      const fallbackAvatar = String(meta.avatar_url || '').trim();
      currentAdminProfile = {
        fullName: fallbackFullName,
        username: fallbackUsername,
        avatarUrl: fallbackAvatar,
      };
      try {
        const { data } = await DW.sb
          .from('profiles')
          .select('full_name,first_name,last_name,username,avatar_url')
          .eq('id', user.id)
          .maybeSingle();
        if (data && currentAdmin && currentAdmin.id === user.id) {
          const fullName = String(
            data.full_name || [data.first_name, data.last_name].filter(Boolean).join(' ') || fallbackFullName
          ).trim();
          currentAdminProfile = {
            fullName: fullName,
            username: String(data.username || fallbackUsername).trim(),
            avatarUrl: String(data.avatar_url || fallbackAvatar).trim(),
          };
        }
      } catch {
        // fallback metadata remains intact
      }
    }

    async function verifyAdminRole(user) {
      const { data, error } = await DW.sb
        .from('daily_word_admins')
        .select('role,active')
        .eq('user_id', user.id)
        .maybeSingle();
      if (error) throw error;
      if (!data || !data.active) {
        throw new Error('This account is not authorised to access administration.');
      }
      currentAdmin = user;
      currentRole = data.role === 'super_admin' ? 'super_admin' : 'admin';
      await loadCurrentAdminProfile(user);
      try {
        localStorage.setItem(ADMIN_IDLE_KEY, String(Date.now()));
      } catch {
        // ignore
      }
      startIdleTimer();
    }

    async function loadOverview() {
      overviewLoading = true;
      if (activePage === 'overview' && activePageInstance && activePageInstance.update) {
        activePageInstance.update();
      }
      try {
        const countTable = async function (table) {
          const { count, error } = await DW.sb
            .from(table)
            .select('*', { count: 'exact', head: true });
          if (error) throw error;
          return count || 0;
        };

        const results = await Promise.all([
          countTable('profiles'),
          countTable('daily_verse_likes'),
          countTable('daily_verse_comments'),
          countTable('reflections'),
          DW.sb
            .from('daily_studies')
            .select('study_date,published')
            .gte('study_date', '2027-01-01')
            .lte('study_date', '2027-12-31'),
        ]);

        const studiesRes = results[4];
        if (studiesRes.error) throw studiesRes.error;
        const studyRows = studiesRes.data || [];
        const monthlyCounts = Array(12).fill(0);
        let publishedCount = 0;

        studyRows.forEach(function (row) {
          const m = Number(String(row.study_date || '').slice(5, 7));
          if (m >= 1 && m <= 12) monthlyCounts[m - 1] += 1;
          if (row.published) publishedCount += 1;
        });

        let visitorSummary = null;
        let visitorNeedsSetup = false;
        try {
          const lagos = DW.getLagosDate();
          const visRes = await DW.sb.rpc('get_site_visitor_stats', {
            p_year: lagos.year,
            p_month: lagos.month,
          });
          if (visRes && visRes.error) {
            const msg = String(visRes.error.message || '').toLowerCase();
            const code = String(visRes.error.code || '').toUpperCase();
            if (code === 'PGRST202' || code === '42883' || code === '42P01' || msg.includes('get_site_visitor_stats') || msg.includes('site_daily_visits')) {
              visitorNeedsSetup = true;
            }
          } else if (visRes && visRes.data) {
            visitorSummary = visRes.data;
          }
        } catch {
          // Non-blocking: Overview still loads even if visitor tracking SQL isn't run yet.
        }

        overviewStats = {
          members: results[0],
          likes: results[1],
          comments: results[2],
          reflections: results[3],
          studiesTotal: studyRows.length,
          studiesPublished: publishedCount,
          monthlyPreparedCounts: monthlyCounts,
          visitors: visitorSummary,
          visitorsNeedsSetup: visitorNeedsSetup,
        };
      } catch (err) {
        showNotice(
          DW.friendlyError(err, 'Some overview totals could not load right now.'),
          true
        );
      } finally {
        overviewLoading = false;
        if (activePage === 'overview' && activePageInstance && activePageInstance.update) {
          activePageInstance.update();
        }
      }
    }

    async function clearAdminLocalSessionForBiometric() {
      const bio = DW.Android && DW.Android.biometric;
      if (bio && typeof bio.hasSavedLogin === 'function' && bio.hasSavedLogin()) {
        try {
          const { data } = await DW.sb.auth.getSession();
          if (data && data.session && data.session.refresh_token) {
            bio.updateToken(data.session.refresh_token);
          }
        } catch {
          // keep previously encrypted token
        }
      }
      try {
        if (typeof DW.sb.auth.stopAutoRefresh === 'function') {
          await DW.sb.auth.stopAutoRefresh();
        }
      } catch {
        // ignore
      }
      try {
        localStorage.removeItem('dailyword_admin_auth_token_v1');
        localStorage.removeItem('dailyword_admin_auth_token_v1-user');
        localStorage.removeItem('dailyword_admin_auth_token_v1-code-verifier');
      } catch {
        // ignore
      }
    }

    function scheduleIdleCheck() {
      if (idleTimer) window.clearTimeout(idleTimer);
      if (!currentAdmin) return;
      idleTimer = window.setTimeout(async function () {
        const last = Number(localStorage.getItem(ADMIN_IDLE_KEY) || 0);
        if (Date.now() - last < ADMIN_IDLE_LIMIT) {
          scheduleIdleCheck();
          return;
        }
        if (DW.Android && DW.Android.biometric && DW.Android.biometric.hasSavedLogin()) {
          await clearAdminLocalSessionForBiometric();
        } else {
          await DW.sb.auth.signOut({ scope: 'local' });
        }
        currentAdmin = null;
        stopIdleTimer();
        loginError = 'You were signed out after three hours of inactivity. Please sign in again.';
        renderRoot();
      }, ADMIN_IDLE_LIMIT);
    }

    function markActivity() {
      try {
        localStorage.setItem(ADMIN_IDLE_KEY, String(Date.now()));
      } catch {
        // ignore
      }
      scheduleIdleCheck();
    }

    const IDLE_EVENTS = [
      'pointerdown',
      'pointermove',
      'keydown',
      'scroll',
      'touchstart',
      'click',
      'input',
      'change',
    ];

    function startIdleTimer() {
      if (!idleListenersBound) {
        IDLE_EVENTS.forEach(function (evt) {
          document.addEventListener(evt, markActivity, { passive: true });
        });
        idleListenersBound = true;
      }
      scheduleIdleCheck();
    }

    function stopIdleTimer() {
      if (idleTimer) {
        window.clearTimeout(idleTimer);
        idleTimer = null;
      }
      if (idleListenersBound) {
        IDLE_EVENTS.forEach(function (evt) {
          document.removeEventListener(evt, markActivity);
        });
        idleListenersBound = false;
      }
    }

    async function handleSignInWithRefreshToken(refreshToken) {
      loginError = '';
      const cleanToken = String(refreshToken || '').trim();
      if (!cleanToken) {
        if (DW.Android && DW.Android.biometric) DW.Android.biometric.clear();
        throw new Error('Saved fingerprint login expired. Please sign in with your password to reactivate it.');
      }
      const refreshed = await DW.sb.auth.refreshSession({ refresh_token: cleanToken });
      if (refreshed.error || !refreshed.data || !refreshed.data.user || !refreshed.data.session) {
        const errMsg = String((refreshed.error && refreshed.error.message) || '');
        if (/network|failed to fetch|timeout/i.test(errMsg)) {
          throw refreshed.error;
        }
        if (DW.Android && DW.Android.biometric) {
          DW.Android.biometric.clear();
        }
        throw new Error('Saved fingerprint login expired or was signed out. Please sign in with your password to reactivate it.');
      }
      try {
        await verifyAdminRole(refreshed.data.user);
      } catch (roleErr) {
        await DW.sb.auth.signOut({ scope: 'local' });
        if (DW.Android && DW.Android.biometric) {
          DW.Android.biometric.clear();
        }
        throw roleErr;
      }
      if (refreshed.data.session.refresh_token && DW.Android && DW.Android.biometric) {
        DW.Android.biometric.updateToken(refreshed.data.session.refresh_token);
      }
      try {
        if (typeof DW.sb.auth.startAutoRefresh === 'function') {
          await DW.sb.auth.startAutoRefresh();
        }
      } catch {
        // ignore
      }
      activePage = readPersistedPage();
      pageHistory = [activePage];
      if (STUDY_GROUP_PAGES.has(activePage)) studyMenuOpen = true;
      if (QUIZ_GROUP_PAGES.has(activePage)) quizMenuOpen = true;
      if (MEMBERS_GROUP_PAGES.has(activePage)) membersMenuOpen = true;
      if (IMAGE_GROUP_PAGES.has(activePage)) heroImageMenuOpen = true;
      if (['notifications', 'broadcast-notifications', 'supabase-setup'].includes(activePage)) notificationMenuOpen = true;
      persistActivePage(activePage);
      renderRoot();
    }

    async function handleSignIn(email, password) {
      loginError = '';
      const { data, error } = await DW.sb.auth.signInWithPassword({ email: email, password: password });
      if (error) throw error;
      if (!data.user) throw new Error('Sign in did not return an account.');
      try {
        await verifyAdminRole(data.user);
        try {
          if (typeof DW.sb.auth.startAutoRefresh === 'function') {
            await DW.sb.auth.startAutoRefresh();
          }
        } catch {
          // ignore
        }
        activePage = readPersistedPage();
        pageHistory = [activePage];
        if (STUDY_GROUP_PAGES.has(activePage)) studyMenuOpen = true;
        if (QUIZ_GROUP_PAGES.has(activePage)) quizMenuOpen = true;
        if (MEMBERS_GROUP_PAGES.has(activePage)) membersMenuOpen = true;
        if (IMAGE_GROUP_PAGES.has(activePage)) heroImageMenuOpen = true;
        if (['notifications', 'broadcast-notifications', 'supabase-setup'].includes(activePage)) notificationMenuOpen = true;
        persistActivePage(activePage);
        if (DW.Android && DW.Android.autofill && typeof DW.Android.autofill.saveAccount === 'function') {
          DW.Android.autofill.saveAccount(email, password, currentAdminProfile.fullName || email);
        }
        if (
          data.session &&
          data.session.refresh_token &&
          DW.Android &&
          DW.Android.biometric &&
          DW.Android.biometric.isAvailable()
        ) {
          if (DW.Android.biometric.hasSavedLogin()) {
            DW.Android.biometric.updateToken(data.session.refresh_token);
          } else {
            DW.Android.biometric.enable(data.session.refresh_token);
          }
        }
        renderRoot();
      } catch (err) {
        await DW.sb.auth.signOut({ scope: 'local' });
        throw err;
      }
    }

    async function handleSignOut() {
      if (DW.Android && DW.Android.biometric && DW.Android.biometric.hasSavedLogin()) {
        await clearAdminLocalSessionForBiometric();
      } else {
        await DW.sb.auth.signOut({ scope: 'local' });
      }
      currentAdmin = null;
      currentAdminProfile = { fullName: '', username: '', avatarUrl: '' };
      stopIdleTimer();
      activePage = 'overview';
      pageHistory = ['overview'];
      studyMenuOpen = false;
      quizMenuOpen = false;
      membersMenuOpen = false;
      try {
        sessionStorage.removeItem(ADMIN_PAGE_KEY);
        localStorage.removeItem(ADMIN_PAGE_KEY);
        if (window.location.hash) {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
      } catch {
        // ignore
      }
      renderRoot();
    }

    async function handleSignOutAll() {
      try {
        await DW.sb.auth.signOut({ scope: 'global' });
      } catch {
        await DW.sb.auth.signOut({ scope: 'local' });
      }
      if (DW.Android && DW.Android.biometric) {
        DW.Android.biometric.clear();
      }
      currentAdmin = null;
      currentAdminProfile = { fullName: '', username: '', avatarUrl: '' };
      stopIdleTimer();
      activePage = 'overview';
      pageHistory = ['overview'];
      studyMenuOpen = false;
      quizMenuOpen = false;
      membersMenuOpen = false;
      try {
        sessionStorage.removeItem(ADMIN_PAGE_KEY);
        localStorage.removeItem(ADMIN_PAGE_KEY);
        if (window.location.hash) {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
      } catch {
        // ignore
      }
      renderRoot();
    }

    function navigate(page, opts) {
      const targetPage = VALID_ADMIN_PAGES.has(page) ? page : '';
      if (!targetPage) return;
      if (targetPage === activePage && !(opts && opts.force)) {
        if (mobileMenuOpen) {
          mobileMenuOpen = false;
          renderSidebar();
        }
        persistActivePage(activePage);
        return;
      }
      if (
        !(opts && opts.force) &&
        activePageInstance &&
        typeof activePageInstance.canLeave === 'function'
      ) {
        const allowed = activePageInstance.canLeave(function () {
          navigate(targetPage, { force: true });
        });
        if (!allowed) {
          if (mobileMenuOpen) {
            mobileMenuOpen = false;
            renderSidebar();
          }
          return;
        }
      }
      if (!(opts && opts.fromBack)) {
        const lastIdx = pageHistory.lastIndexOf(targetPage);
        if (lastIdx >= 0 && lastIdx === pageHistory.length - 1) {
          // already top of stack
        } else {
          pageHistory.push(targetPage);
          if (pageHistory.length > 25) pageHistory = pageHistory.slice(-25);
        }
      }
      activePage = targetPage;
      if (STUDY_GROUP_PAGES.has(activePage)) studyMenuOpen = true;
      if (QUIZ_GROUP_PAGES.has(activePage)) quizMenuOpen = true;
      if (MEMBERS_GROUP_PAGES.has(activePage)) membersMenuOpen = true;
      if (IMAGE_GROUP_PAGES.has(activePage)) heroImageMenuOpen = true;
      if (['notifications', 'broadcast-notifications', 'supabase-setup'].includes(activePage)) notificationMenuOpen = true;
      persistActivePage(activePage);
      mobileMenuOpen = false;
      renderSidebar();
      renderTopBar();
      mountActivePage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function canGoBack() {
      if (authChecking || !currentAdmin) return false;
      return pageHistory.length > 1 || activePage !== 'overview';
    }

    function goBack() {
      if (!canGoBack()) return false;
      if (pageHistory.length > 1) {
        pageHistory.pop();
        const prevPage = pageHistory[pageHistory.length - 1] || 'overview';
        navigate(prevPage, { fromBack: true, force: true });
        return true;
      }
      if (activePage !== 'overview') {
        pageHistory = ['overview'];
        navigate('overview', { fromBack: true, force: true });
        return true;
      }
      return false;
    }

    function renderSidebar() {
      const slot = document.getElementById('dw-sidebar-slot');
      if (!slot) return;
      slot.innerHTML = DW.Layout.renderSidebarHtml({
        activePage: activePage,
        mobileOpen: mobileMenuOpen,
        studyMenuOpen: studyMenuOpen,
        quizMenuOpen: quizMenuOpen,
        membersMenuOpen: membersMenuOpen,
        heroImageMenuOpen: heroImageMenuOpen,
        notificationMenuOpen: notificationMenuOpen,
      });
      DW.renderIcons();

      const backdrop = document.getElementById('dw-sidebar-backdrop');
      const closeBtn = document.getElementById('dw-sidebar-close-mobile');
      const studyToggle = document.getElementById('dw-study-menu-toggle');
      const quizToggle = document.getElementById('dw-quiz-menu-toggle');
      const membersToggle = document.getElementById('dw-members-menu-toggle');
      const heroImageToggle = document.getElementById('dw-hero-image-menu-toggle');
      const notificationToggle = document.getElementById('dw-notification-menu-toggle');

      function closeMobile() {
        mobileMenuOpen = false;
        renderSidebar();
      }

      if (backdrop) backdrop.addEventListener('click', closeMobile);
      if (closeBtn) closeBtn.addEventListener('click', closeMobile);
      if (studyToggle) {
        studyToggle.addEventListener('click', function () {
          studyMenuOpen = !studyMenuOpen;
          renderSidebar();
        });
      }
      if (quizToggle) {
        quizToggle.addEventListener('click', function () {
          quizMenuOpen = !quizMenuOpen;
          renderSidebar();
        });
      }
      if (membersToggle) {
        membersToggle.addEventListener('click', function () {
          membersMenuOpen = !membersMenuOpen;
          renderSidebar();
        });
      }
      if (heroImageToggle) {
        heroImageToggle.addEventListener('click', function () {
          heroImageMenuOpen = !heroImageMenuOpen;
          renderSidebar();
        });
      }
      if (notificationToggle) {
        notificationToggle.addEventListener('click', function () {
          notificationMenuOpen = !notificationMenuOpen;
          renderSidebar();
        });
      }

      slot.querySelectorAll('.dw-nav-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          navigate(btn.getAttribute('data-nav-page'));
        });
      });

      DW.Layout.bindDrawerSearch(navigate);

      if (mobileOpenEscapeNeeded() && !mobileEscapeBound) {
        mobileEscapeBound = true;
        window.addEventListener('keydown', handleMobileEscape);
      } else if (!mobileOpenEscapeNeeded() && mobileEscapeBound) {
        mobileEscapeBound = false;
        window.removeEventListener('keydown', handleMobileEscape);
      }
    }

    function mobileOpenEscapeNeeded() {
      return Boolean(currentAdmin && mobileMenuOpen);
    }

    function handleMobileEscape(e) {
      if (e.key === 'Escape' && mobileMenuOpen) {
        mobileMenuOpen = false;
        renderSidebar();
      }
    }

    function renderTopBar() {
      const slot = document.getElementById('dw-topbar-slot');
      if (!slot || !currentAdmin) return;
      slot.innerHTML = DW.Layout.renderTopBarHtml({
        activePage: activePage,
        theme: theme,
        adminEmail: currentAdmin.email || '',
        adminFullName: currentAdminProfile.fullName || '',
        adminAvatarUrl: currentAdminProfile.avatarUrl || '',
        adminRole: currentRole,
      });
      DW.renderIcons();

      const mobileOpenBtn = document.getElementById('dw-mobile-menu-open');
      const themeBtn = document.getElementById('dw-topbar-theme-toggle');
      if (mobileOpenBtn) {
        mobileOpenBtn.addEventListener('click', function () {
          mobileMenuOpen = true;
          renderSidebar();
        });
      }
      if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

      slot.querySelectorAll('.dw-nav-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          navigate(btn.getAttribute('data-nav-page'));
        });
      });

      DW.Layout.bindTopBarSearch(navigate);
    }

    function mountActivePage() {
      if (activePageInstance && typeof activePageInstance.unmount === 'function') {
        activePageInstance.unmount();
      }
      activePageInstance = null;

      const pageSlot = document.getElementById('dw-page-slot');
      if (!pageSlot || !currentAdmin) return;
      pageSlot.innerHTML = '';

      switch (activePage) {
        case 'overview':
          activePageInstance = DW.Pages.OverviewPage.mount(pageSlot, {
            getStats: function () { return overviewStats; },
            getLoading: function () { return overviewLoading; },
            onRefresh: loadOverview,
            onNavigate: navigate,
          });
          loadOverview();
          break;

        case 'studies':
          activePageInstance = DW.Pages.StudyEditorPage.mount(pageSlot, {
            getStudyDate: function () { return studyDate; },
            onSelectDate: function (d) {
              studyDate = d;
              persistDate(ADMIN_STUDY_DATE_KEY, d);
            },
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
            onOpenPreview: DW.Modals.openStudyPreview,
            onStudiesChanged: function () {},
          });
          break;

        case 'prepared-studies':
          activePageInstance = DW.Pages.PreparedStudiesPage.mount(pageSlot, {
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
            onEditStudy: function (date) {
              studyDate = date;
              persistDate(ADMIN_STUDY_DATE_KEY, date);
              navigate('studies');
            },
            onOpenPreview: DW.Modals.openStudyPreview,
          });
          break;

        case 'quizzes':
          activePageInstance = DW.Pages.QuizBuilderPage.mount(pageSlot, {
            getQuizDate: function () { return quizDate; },
            onSelectDate: function (d) {
              quizDate = d;
              persistDate(ADMIN_QUIZ_DATE_KEY, d);
            },
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
            onOpenPreview: DW.Modals.openQuizPreview,
            onQuizzesChanged: function () {
              DW.invalidateQuizBankCache();
            },
          });
          break;

        case 'prepared-quizzes':
          activePageInstance = DW.Pages.PreparedQuizzesPage.mount(pageSlot, {
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
            onEditQuiz: function (date) {
              quizDate = date;
              persistDate(ADMIN_QUIZ_DATE_KEY, date);
              navigate('quizzes');
            },
            onOpenPreview: DW.Modals.openQuizPreview,
            onQuizzesChanged: function () {
              DW.invalidateQuizBankCache();
            },
          });
          break;

        case 'quiz-performance':
          activePageInstance = DW.Pages.QuizPerformancePage.mount(pageSlot, {
            getQuizDate: function () { return quizDate; },
            onSelectDate: function (d) {
              quizDate = d;
              persistDate(ADMIN_QUIZ_DATE_KEY, d);
            },
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'homepage':
          activePageInstance = DW.Pages.HomepageImagePage.mount(pageSlot, {
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'dashboard-image':
          activePageInstance = DW.Pages.DashboardImagePage.mount(pageSlot, {
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'guide-images':
          activePageInstance = DW.Pages.GuideImagesPage.mount(pageSlot, {
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'members':
          activePageInstance = DW.Pages.MembersPage.mount(pageSlot, {
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'attendance':
          activePageInstance = DW.Pages.AttendancePage.mount(pageSlot, {
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'comments':
          activePageInstance = DW.Pages.CommentsPage.mount(pageSlot, {
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'community':
          activePageInstance = DW.Pages.CommunityPage.mount(pageSlot, {
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'activity':
          activePageInstance = DW.Pages.ActivityPage.mount(pageSlot, {
            onNotice: showNotice,
          });
          break;

        case 'visitors':
          activePageInstance = DW.Pages.VisitorsPage.mount(pageSlot, {
            onNotice: showNotice,
            onStatsLoaded: function (visStats) {
              if (overviewStats && visStats) {
                overviewStats.visitors = visStats;
                overviewStats.visitorsNeedsSetup = false;
              }
            },
          });
          break;

        case 'site-studio':
          activePageInstance = DW.Pages.SiteStudioPage.mount(pageSlot, {
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'engagement':
          activePageInstance = DW.Pages.EngagementPage.mount(pageSlot, {
            getStudyDate: function () { return studyDate; },
            onSelectDate: function (d) {
              studyDate = d;
              persistDate(ADMIN_STUDY_DATE_KEY, d);
            },
            onNotice: showNotice,
          });
          break;

        case 'notifications':
          activePageInstance = DW.Pages.NotificationsPage.mount(pageSlot, {
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'broadcast-notifications':
          activePageInstance = DW.Pages.BroadcastNotificationsPage.mount(pageSlot, {
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'supabase-setup':
          activePageInstance = DW.Pages.SupabaseSetupPage.mount(pageSlot, {
            adminUserId: currentAdmin.id,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;

        case 'admin-settings':
          activePageInstance = DW.Pages.AdminSettingsPage.mount(pageSlot, {
            adminUserId: currentAdmin.id,
            adminEmail: currentAdmin.email || '',
            adminRole: currentRole,
            getAdminProfile: function () { return Object.assign({}, currentAdminProfile); },
            onProfileUpdated: function (next) {
              if (!next) return;
              currentAdminProfile = {
                fullName: String(next.fullName || '').trim(),
                username: String(next.username || currentAdminProfile.username || '').trim(),
                avatarUrl: String(next.avatarUrl || '').trim(),
              };
              renderTopBar();
            },
            onSignOut: handleSignOut,
            onSignOutAll: handleSignOutAll,
            onNotice: showNotice,
            onAskConfirm: DW.Modals.openConfirm,
          });
          break;
      }
    }

    function renderRoot() {
      const root = document.getElementById('app-root');
      if (!root) return;

      if (activePageInstance && typeof activePageInstance.unmount === 'function') {
        activePageInstance.unmount();
        activePageInstance = null;
      }

      if (authChecking) {
        root.innerHTML = `
          <div class="flex min-h-screen items-center justify-center bg-[#F3ECE7] px-4 dark:bg-[#0B0C0F]">
            <div class="flex w-full max-w-xs flex-col items-center gap-5 rounded-3xl border border-[#E7DCD4] bg-white px-7 py-8 text-center shadow-sm dark:border-[#262932] dark:bg-[#16181D]">
              <img src="assets/logo2.png" alt="Daily Word" class="block h-10 w-auto dark:hidden" />
              <img src="assets/logo1.png" alt="Daily Word" class="hidden h-10 w-auto dark:block" />

              <div class="flex h-8 items-end justify-center gap-1.5" aria-hidden="true">
                <span class="dw-roll-bar h-6 w-1.5 rounded-full bg-[#8B3A0E] dark:bg-[#EA6A2C]" style="animation-delay: 0ms"></span>
                <span class="dw-roll-bar h-7 w-1.5 rounded-full bg-[#A84815] dark:bg-[#F27B40]" style="animation-delay: 120ms"></span>
                <span class="dw-roll-bar h-8 w-1.5 rounded-full bg-[#C8561B] dark:bg-[#FB923C]" style="animation-delay: 240ms"></span>
                <span class="dw-roll-bar h-7 w-1.5 rounded-full bg-[#A84815] dark:bg-[#F27B40]" style="animation-delay: 360ms"></span>
                <span class="dw-roll-bar h-6 w-1.5 rounded-full bg-[#8B3A0E] dark:bg-[#EA6A2C]" style="animation-delay: 480ms"></span>
              </div>

              <div class="w-full space-y-2">
                <div class="flex items-center justify-between text-xs font-semibold">
                  <span class="text-[#756358] dark:text-[#9CA3AF]">Preparing workspace</span>
                  <span id="dw-load-pct" class="font-display text-sm font-bold tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">${loadingPercent}%</span>
                </div>
                <div class="h-2 w-full overflow-hidden rounded-full bg-[#EFE5DD] dark:bg-[#23262F]">
                  <div id="dw-load-bar" class="dw-progress-fill h-full rounded-full transition-[width] duration-150 ease-out" style="width: ${loadingPercent}%"></div>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (!currentAdmin) {
        DW.Pages.LoginView.render(root, {
          theme: theme,
          onToggleTheme: toggleTheme,
          onSignIn: handleSignIn,
          onBiometricSignIn: handleSignInWithRefreshToken,
          externalError: loginError,
        });
        return;
      }

      root.innerHTML = `
        <div class="flex min-h-screen bg-[#F3ECE7] text-[#23150E] transition-colors dark:bg-[#0B0C0F] dark:text-[#F4F5F7]">
          <div id="dw-sidebar-slot" class="lg:shrink-0"></div>
          <div class="flex min-w-0 flex-1 flex-col overflow-x-hidden">
            <main class="mx-auto w-full max-w-[1320px] flex-1 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8">
              <div id="dw-topbar-slot"></div>
              <div id="dw-toast-slot"></div>
              <div id="dw-page-slot"></div>
            </main>
          </div>
        </div>
      `;

      renderSidebar();
      renderTopBar();
      renderToast();
      mountActivePage();
    }

    function updateLoadingProgress(pct) {
      loadingPercent = Math.max(0, Math.min(100, Math.round(pct)));
      const pctEl = document.getElementById('dw-load-pct');
      const barEl = document.getElementById('dw-load-bar');
      if (pctEl) pctEl.textContent = `${loadingPercent}%`;
      if (barEl) barEl.style.width = `${loadingPercent}%`;
    }

    async function init() {
      syncTheme();
      loadingPercent = 10;
      renderRoot();

      if (loadingTimer) window.clearInterval(loadingTimer);
      loadingTimer = window.setInterval(function () {
        if (!authChecking) return;
        if (loadingPercent < 90) {
          const step = loadingPercent < 55 ? 7 : loadingPercent < 80 ? 3 : 1;
          updateLoadingProgress(Math.min(90, loadingPercent + step));
        }
      }, 45);

      try {
        const { data: { session }, error } = await DW.sb.auth.getSession();
        if (error) throw error;
        updateLoadingProgress(Math.max(loadingPercent, 62));
        if (session && session.user) {
          try {
            await verifyAdminRole(session.user);
            activePage = readPersistedPage();
            if (STUDY_GROUP_PAGES.has(activePage)) studyMenuOpen = true;
            if (QUIZ_GROUP_PAGES.has(activePage)) quizMenuOpen = true;
            if (MEMBERS_GROUP_PAGES.has(activePage)) membersMenuOpen = true;
            if (IMAGE_GROUP_PAGES.has(activePage)) heroImageMenuOpen = true;
            persistActivePage(activePage);
            updateLoadingProgress(Math.max(loadingPercent, 88));
          } catch (err) {
            await DW.sb.auth.signOut({ scope: 'local' });
            loginError = err instanceof Error ? err.message : 'Not authorised for admin.';
          }
        }
      } catch {
        loginError = 'Unable to verify your session. Please sign in again.';
      } finally {
        if (loadingTimer) {
          window.clearInterval(loadingTimer);
          loadingTimer = null;
        }
        updateLoadingProgress(100);
        await new Promise(function (resolve) {
          window.setTimeout(resolve, 180);
        });
        authChecking = false;
        renderRoot();
      }

      window.addEventListener('hashchange', function () {
        if (authChecking || !currentAdmin) return;
        const hashPage = readHashPage();
        if (hashPage && hashPage !== activePage) {
          navigate(hashPage);
        }
      });

      DW.sb.auth.onAuthStateChange(async function (event, session) {
        if (event === 'SIGNED_OUT') {
          currentAdmin = null;
          overviewStats = null;
          stopIdleTimer();
          activePage = 'overview';
          try {
            sessionStorage.removeItem(ADMIN_PAGE_KEY);
            localStorage.removeItem(ADMIN_PAGE_KEY);
            if (window.location.hash) {
              window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
            }
          } catch {
            // ignore
          }
          DW.Modals.closeAll();
          renderRoot();
        } else if (event === 'TOKEN_REFRESHED' && session && session.refresh_token) {
          if (DW.Android && DW.Android.biometric && DW.Android.biometric.hasSavedLogin()) {
            DW.Android.biometric.updateToken(session.refresh_token);
          }
        } else if (event === 'SIGNED_IN' && session && session.user && !currentAdmin) {
          try {
            await verifyAdminRole(session.user);
            activePage = readPersistedPage();
            pageHistory = [activePage];
            persistActivePage(activePage);
            if (session.refresh_token && DW.Android && DW.Android.biometric && DW.Android.biometric.hasSavedLogin()) {
              DW.Android.biometric.updateToken(session.refresh_token);
            }
            renderRoot();
          } catch (err) {
            loginError = err instanceof Error ? err.message : 'Sign-in rejected.';
            await DW.sb.auth.signOut({ scope: 'local' });
            renderRoot();
          }
        }
      });
    }

    return {
      init: init,
      showNotice: showNotice,
      navigate: navigate,
      canGoBack: canGoBack,
      goBack: goBack,
    };
  })();

  document.addEventListener('DOMContentLoaded', function () {
    DW.App.init();
  });
})(window);
