(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  const GRAPES_CSS_URL = 'https://cdn.jsdelivr.net/npm/grapesjs@0.21.13/dist/css/grapes.min.css';
  const GRAPES_JS_URL = 'https://cdn.jsdelivr.net/npm/grapesjs@0.21.13/dist/grapes.min.js';

  const DEFAULT_CONFIG = {
    theme: {
      primaryColor: '#78370f',
      accentColor: '#873b13',
      lightBg: '#faf6ee',
      lightSurface: '#fffdfa',
      lightText: '#26170f',
      darkBg: '#1b100b',
      darkSurface: '#2b1b12',
      darkAccent: '#d6a66d',
      bodyFont: '',
      headingFont: '',
      borderRadius: 'rounded',
    },
    announcement: {
      enabled: false,
      text: '',
      linkLabel: '',
      linkUrl: '',
      bgColor: '#8b3a0e',
      textColor: '#ffffff',
    },
    homepage: {
      eyebrow: '',
      title: '',
      subtitle: '',
      primaryCtaLabel: '',
      primaryCtaHref: '',
      secondaryCtaLabel: '',
      secondaryCtaHref: '',
      footerText: '',
      showHeroImage: true,
      showVerseCard: true,
      showFeatures: true,
      showCommunity: true,
      customBlockSlug: '',
    },
    customCss: '',
  };

  const FONT_CHOICES = [
    { value: '', label: 'Default (Ranade)' },
    { value: 'Inter', label: 'Inter' },
    { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans' },
    { value: 'DM Sans', label: 'DM Sans' },
    { value: 'Poppins', label: 'Poppins' },
    { value: 'Lora', label: 'Lora (Serif)' },
    { value: 'Merriweather', label: 'Merriweather (Serif)' },
    { value: 'Playfair Display', label: 'Playfair Display (Serif)' },
  ];

  const PREVIEW_PAGES = [
    { label: 'Homepage', url: '../index.html?dwPreview=1' },
    { label: 'Guide', url: '../guide.html?dwPreview=1' },
    { label: 'Bible Reader', url: '../bible.html?dwPreview=1' },
    { label: 'Dashboard', url: '../pages/dashboard.html?dwPreview=1' },
    { label: 'Community', url: '../pages/community.html?dwPreview=1' },
    { label: 'Sign In', url: '../auth/login.html?dwPreview=1' },
  ];

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeConfig(incoming) {
    const base = deepClone(DEFAULT_CONFIG);
    if (!incoming || typeof incoming !== 'object') return base;
    if (incoming.theme && typeof incoming.theme === 'object') {
      Object.assign(base.theme, incoming.theme);
    }
    if (incoming.announcement && typeof incoming.announcement === 'object') {
      Object.assign(base.announcement, incoming.announcement);
    }
    if (incoming.homepage && typeof incoming.homepage === 'object') {
      Object.assign(base.homepage, incoming.homepage);
    }
    if (typeof incoming.customCss === 'string') {
      base.customCss = incoming.customCss;
    }
    return base;
  }

  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 72);
  }

  function isMissingTableError(err) {
    const msg = String((err && err.message) || '').toLowerCase();
    const code = String((err && err.code) || '').toUpperCase();
    return (
      code === '42P01' ||
      code === 'PGRST205' ||
      (msg.includes('site_settings') && msg.includes('does not exist')) ||
      (msg.includes('custom_pages') && msg.includes('does not exist')) ||
      msg.includes('could not find the table')
    );
  }

  let gjsLoaderPromise = null;
  function loadGrapesJsAssets() {
    if (global.grapesjs) return Promise.resolve(global.grapesjs);
    if (gjsLoaderPromise) return gjsLoaderPromise;
    gjsLoaderPromise = new Promise(function (resolve, reject) {
      if (!document.getElementById('dw-grapesjs-css')) {
        const link = document.createElement('link');
        link.id = 'dw-grapesjs-css';
        link.rel = 'stylesheet';
        link.href = GRAPES_CSS_URL;
        document.head.appendChild(link);
      }
      const existingScript = document.getElementById('dw-grapesjs-js');
      if (existingScript) {
        existingScript.addEventListener('load', function () {
          if (global.grapesjs) resolve(global.grapesjs);
          else reject(new Error('GrapesJS did not initialize.'));
        });
        existingScript.addEventListener('error', function () {
          gjsLoaderPromise = null;
          reject(new Error('Unable to load GrapesJS from CDN. Check your internet connection.'));
        });
        return;
      }
      const script = document.createElement('script');
      script.id = 'dw-grapesjs-js';
      script.src = GRAPES_JS_URL;
      script.async = true;
      script.onload = function () {
        if (global.grapesjs) resolve(global.grapesjs);
        else {
          gjsLoaderPromise = null;
          reject(new Error('GrapesJS did not initialize.'));
        }
      };
      script.onerror = function () {
        gjsLoaderPromise = null;
        reject(new Error('Unable to load GrapesJS from CDN. Check your internet connection.'));
      };
      document.head.appendChild(script);
    });
    return gjsLoaderPromise;
  }

  function registerDailyWordBlocks(editor) {
    const bm = editor.BlockManager;
    bm.add('dw-hero', {
      label: 'Hero Banner',
      category: 'Daily Word',
      content: `
        <section style="padding:56px 28px;border-radius:20px;background:linear-gradient(135deg,#542407,#8b3a0e);color:#fffaf2;text-align:center;">
          <p style="margin:0 0 10px;font-size:12px;letter-spacing:1.4px;text-transform:uppercase;opacity:0.85;">DAILY WORD · 2027</p>
          <h1 style="margin:0 0 14px;font-size:36px;line-height:1.18;font-weight:800;">Grow deeper in God's Word</h1>
          <p style="margin:0 auto 24px;max-width:600px;font-size:16px;line-height:1.65;opacity:0.92;">Share your story, upcoming event, or community announcement in a beautiful layout.</p>
          <a href="/auth/register.html" style="display:inline-block;padding:12px 24px;border-radius:12px;background:#fffaf2;color:#542407;font-weight:700;text-decoration:none;">Get Started</a>
        </section>`,
    });
    bm.add('dw-heading', {
      label: 'Heading',
      category: 'Basic',
      content: '<h2 style="font-size:28px;font-weight:800;margin:20px 0 10px;color:#26170f;">Section Heading</h2>',
    });
    bm.add('dw-text', {
      label: 'Paragraph',
      category: 'Basic',
      content: '<p style="font-size:15px;line-height:1.75;margin:0 0 16px;color:#5c4a3e;">Double-click this text to edit it. You can change fonts, colors, alignment, and spacing from the right panel.</p>',
    });
    bm.add('dw-scripture', {
      label: 'Scripture Quote',
      category: 'Daily Word',
      content: `
        <blockquote style="margin:24px 0;padding:24px 28px;border-left:4px solid #8b3a0e;border-radius:0 16px 16px 0;background:#faf6ee;color:#26170f;">
          <p style="margin:0 0 10px;font-size:18px;line-height:1.65;font-style:italic;">"Thy word is a lamp unto my feet, and a light unto my path."</p>
          <footer style="font-size:13px;font-weight:700;color:#8b3a0e;">— Psalm 119:105</footer>
        </blockquote>`,
    });
    bm.add('dw-button', {
      label: 'Button',
      category: 'Basic',
      content: '<a href="/index.html" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#8b3a0e;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;margin:8px 0;">Call to Action</a>',
    });
    bm.add('dw-image', {
      label: 'Image',
      category: 'Basic',
      content: { type: 'image', style: { width: '100%', 'max-width': '100%', 'border-radius': '16px', display: 'block' } },
    });
    bm.add('dw-2col', {
      label: '2 Columns',
      category: 'Layout',
      content: `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;margin:24px 0;">
          <div style="padding:22px;border-radius:16px;background:#fffdfa;border:1px solid #e8ddd0;">
            <h3 style="margin:0 0 8px;font-size:18px;color:#26170f;">Column One</h3>
            <p style="margin:0;font-size:14px;line-height:1.65;color:#74675b;">Add details, schedules, or highlights here.</p>
          </div>
          <div style="padding:22px;border-radius:16px;background:#fffdfa;border:1px solid #e8ddd0;">
            <h3 style="margin:0 0 8px;font-size:18px;color:#26170f;">Column Two</h3>
            <p style="margin:0;font-size:14px;line-height:1.65;color:#74675b;">Add details, schedules, or highlights here.</p>
          </div>
        </div>`,
    });
    bm.add('dw-3col', {
      label: '3 Feature Cards',
      category: 'Layout',
      content: `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:18px;margin:24px 0;">
          <div style="padding:20px;border-radius:16px;background:#fffdfa;border:1px solid #e8ddd0;">
            <h3 style="margin:0 0 6px;font-size:17px;color:#542407;">Daily Reading</h3>
            <p style="margin:0;font-size:14px;line-height:1.6;color:#74675b;">One chapter every single day of 2027.</p>
          </div>
          <div style="padding:20px;border-radius:16px;background:#fffdfa;border:1px solid #e8ddd0;">
            <h3 style="margin:0 0 6px;font-size:17px;color:#542407;">Study &amp; Notes</h3>
            <p style="margin:0;font-size:14px;line-height:1.6;color:#74675b;">Keep reflections and insights organized.</p>
          </div>
          <div style="padding:20px;border-radius:16px;background:#fffdfa;border:1px solid #e8ddd0;">
            <h3 style="margin:0 0 6px;font-size:17px;color:#542407;">Community</h3>
            <p style="margin:0;font-size:14px;line-height:1.6;color:#74675b;">Grow alongside believers around the world.</p>
          </div>
        </div>`,
    });
    bm.add('dw-callout', {
      label: 'Callout Box',
      category: 'Daily Word',
      content: `
        <div style="margin:20px 0;padding:20px 24px;border-radius:16px;background:#fdf0e7;border:1px solid #f0d5c2;color:#542407;">
          <strong style="display:block;margin-bottom:6px;font-size:15px;">Important Notice</strong>
          <p style="margin:0;font-size:14px;line-height:1.6;">Share an important reminder, event time, or announcement with your readers.</p>
        </div>`,
    });
    bm.add('dw-faq', {
      label: 'FAQ Item',
      category: 'Daily Word',
      content: `
        <div style="margin:12px 0;padding:18px 22px;border-radius:14px;background:#fffdfa;border:1px solid #e8ddd0;">
          <h4 style="margin:0 0 6px;font-size:15px;font-weight:700;color:#26170f;">How do I join the 365-day plan?</h4>
          <p style="margin:0;font-size:14px;line-height:1.6;color:#74675b;">Create your free account and open your Dashboard each day for the daily chapter, study, and quiz.</p>
        </div>`,
    });
    bm.add('dw-youtube', {
      label: 'YouTube Video',
      category: 'Media',
      content: `
        <div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:16px;margin:20px 0;background:#111;">
          <iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;" allowfullscreen></iframe>
        </div>`,
    });
    bm.add('dw-divider', {
      label: 'Divider',
      category: 'Basic',
      content: '<hr style="border:0;border-top:1px solid #e8ddd0;margin:28px 0;">',
    });
    bm.add('dw-spacer', {
      label: 'Spacer',
      category: 'Basic',
      content: '<div style="height:36px;"></div>',
    });
  }

  DW.Pages.SiteStudioPage = {
    mount: function (container, ctx) {
      let alive = true;
      let activeTab = 'visual'; // 'visual' | 'builder'
      let loading = true;
      let needsSetup = false;
      let saving = false;

      let draftConfig = deepClone(DEFAULT_CONFIG);
      let publishedConfig = deepClone(DEFAULT_CONFIG);
      let hasUnpublished = false;
      let previewPageUrl = PREVIEW_PAGES[0].url;
      let previewViewport = 'desktop'; // 'desktop' | 'tablet' | 'mobile'
      let openSection = 'theme'; // 'theme' | 'announcement' | 'homepage' | 'css'

      let customPages = [];
      let selectedPageId = null;
      let pageForm = {
        title: '',
        slug: '',
        description: '',
        status: 'draft',
        show_in_nav: false,
      };
      let gjsEditor = null;
      let gjsLoading = false;
      let gjsError = '';

      function destroyEditor() {
        if (gjsEditor) {
          try {
            gjsEditor.destroy();
          } catch (_) {}
          gjsEditor = null;
        }
      }

      function computeUnpublished() {
        hasUnpublished = JSON.stringify(draftConfig) !== JSON.stringify(publishedConfig);
      }

      function sendPreviewMessage() {
        const iframe = document.getElementById('dw-studio-preview-iframe');
        if (!iframe || !iframe.contentWindow) return;
        try {
          iframe.contentWindow.postMessage(
            { type: 'DW_SITE_STUDIO_PREVIEW', config: draftConfig },
            window.location.origin
          );
        } catch (_) {}
      }

      async function loadAllData() {
        loading = true;
        needsSetup = false;
        render();
        try {
          const [settingsRes, pagesRes] = await Promise.all([
            DW.sb.from('site_settings').select('draft_config,published_config,updated_at,published_at').eq('id', 'global').maybeSingle(),
            DW.sb.from('custom_pages').select('*').order('updated_at', { ascending: false }),
          ]);
          if (!alive) return;
          if (settingsRes.error) throw settingsRes.error;
          if (pagesRes.error) throw pagesRes.error;

          draftConfig = mergeConfig(settingsRes.data && settingsRes.data.draft_config);
          publishedConfig = mergeConfig(settingsRes.data && settingsRes.data.published_config);
          computeUnpublished();

          customPages = Array.isArray(pagesRes.data) ? pagesRes.data : [];
          if (customPages.length > 0 && !selectedPageId) {
            selectPage(customPages[0], true);
          }
        } catch (err) {
          if (!alive) return;
          if (isMissingTableError(err)) {
            needsSetup = true;
          } else {
            ctx.onNotice(DW.friendlyError(err, 'Unable to load Site Studio settings.'), true);
          }
        } finally {
          if (alive) {
            loading = false;
            render();
          }
        }
      }

      function selectPage(page, skipEditorReload) {
        if (!page) {
          selectedPageId = null;
          pageForm = { title: '', slug: '', description: '', status: 'draft', show_in_nav: false };
        } else {
          selectedPageId = page.id;
          pageForm = {
            title: page.title || '',
            slug: page.slug || '',
            description: page.description || '',
            status: page.status === 'published' ? 'published' : 'draft',
            show_in_nav: Boolean(page.show_in_nav),
          };
        }
        if (!skipEditorReload && gjsEditor) {
          applyPageToEditor(page);
        }
      }

      function applyPageToEditor(page) {
        if (!gjsEditor) return;
        try {
          if (page && page.gjs_data && Object.keys(page.gjs_data).length > 0) {
            gjsEditor.loadProjectData(page.gjs_data);
          } else {
            gjsEditor.setComponents((page && page.html_content) || '<section style="padding:40px 24px;text-align:center;"><h1 style="font-size:32px;color:#542407;margin:0 0 12px;">Your new page</h1><p style="font-size:16px;color:#74675b;max-width:560px;margin:0 auto;">Drag blocks from the left panel or click any text to edit it.</p></section>');
            gjsEditor.setStyle((page && page.css_content) || '');
          }
        } catch (_) {}
      }

      async function initGrapesEditor() {
        const mountEl = document.getElementById('dw-gjs-canvas');
        if (!mountEl || gjsEditor || gjsLoading) return;
        gjsLoading = true;
        gjsError = '';
        updateBuilderStatus();

        try {
          const grapesjs = await loadGrapesJsAssets();
          if (!alive || activeTab !== 'builder') return;
          const target = document.getElementById('dw-gjs-canvas');
          if (!target) return;

          gjsEditor = grapesjs.init({
            container: target,
            height: '640px',
            width: 'auto',
            storageManager: false,
            fromElement: false,
            noticeOnUnload: false,
            canvas: {
              styles: [
                'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Lora:wght@400;600;700&display=swap',
              ],
            },
            deviceManager: {
              devices: [
                { name: 'Desktop', width: '' },
                { name: 'Tablet', width: '768px', widthMedia: '992px' },
                { name: 'Mobile', width: '375px', widthMedia: '480px' },
              ],
            },
          });

          registerDailyWordBlocks(gjsEditor);
          const currentPage = customPages.find(function (p) { return p.id === selectedPageId; }) || null;
          applyPageToEditor(currentPage);
        } catch (err) {
          gjsError = (err && err.message) || 'Could not load GrapesJS builder.';
        } finally {
          gjsLoading = false;
          updateBuilderStatus();
        }
      }

      function updateBuilderStatus() {
        const el = document.getElementById('dw-gjs-status');
        if (!el) return;
        if (gjsLoading) {
          el.innerHTML = `<div class="rounded-xl border border-[#EAE0D8] bg-[#FAF6F3] px-4 py-8 text-center text-sm text-[#756358] dark:border-[#262932] dark:bg-[#191C23] dark:text-[#9CA3AF]">Loading GrapesJS visual drag-and-drop editor…</div>`;
        } else if (gjsError) {
          el.innerHTML = `
            <div class="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#FCA5A5]">
              <p class="font-semibold">${DW.escapeHtml(gjsError)}</p>
              <button type="button" id="dw-gjs-retry-btn" class="mt-2 inline-flex h-8 items-center rounded-lg bg-[#8B3A0E] px-3 text-xs font-semibold text-white">Retry loading builder</button>
            </div>`;
          const retry = document.getElementById('dw-gjs-retry-btn');
          if (retry) retry.addEventListener('click', initGrapesEditor);
        } else {
          el.innerHTML = '';
        }
      }

      async function saveSiteConfig(publish) {
        if (saving) return;
        saving = true;
        renderToolbarState();
        try {
          const payload = {
            id: 'global',
            draft_config: draftConfig,
            updated_by: ctx.adminUserId,
            updated_at: new Date().toISOString(),
          };
          if (publish) {
            payload.published_config = draftConfig;
            payload.published_at = new Date().toISOString();
          }
          const { error } = await DW.sb.from('site_settings').upsert(payload, { onConflict: 'id' });
          if (error) throw error;
          if (publish) {
            publishedConfig = deepClone(draftConfig);
          }
          computeUnpublished();
          ctx.onNotice(publish ? 'Site changes published live to the website & app!' : 'Draft saved safely.');
        } catch (err) {
          ctx.onNotice(DW.friendlyError(err, 'Could not save site settings.'), true);
        } finally {
          saving = false;
          renderToolbarState();
        }
      }

      async function saveCustomPage(publish) {
        if (saving) return;
        const title = String(pageForm.title || '').trim();
        const slug = slugify(pageForm.slug || title);
        if (!title) {
          ctx.onNotice('Please enter a page title first.', true);
          return;
        }
        if (!slug) {
          ctx.onNotice('Please enter a valid URL slug (letters, numbers, and hyphens).', true);
          return;
        }
        if (!gjsEditor) {
          ctx.onNotice('Wait for the visual editor to finish loading before saving.', true);
          return;
        }

        saving = true;
        try {
          const html = gjsEditor.getHtml() || '';
          const css = gjsEditor.getCss() || '';
          const gjsData = gjsEditor.getProjectData ? gjsEditor.getProjectData() : {};
          const nextStatus = publish ? 'published' : (pageForm.status || 'draft');

          const row = {
            title: title,
            slug: slug,
            description: String(pageForm.description || '').trim(),
            html_content: html,
            css_content: css,
            gjs_data: gjsData,
            status: nextStatus,
            show_in_nav: Boolean(pageForm.show_in_nav),
            updated_by: ctx.adminUserId,
            updated_at: new Date().toISOString(),
          };
          if (publish || nextStatus === 'published') {
            row.published_at = new Date().toISOString();
          }

          let savedData;
          if (selectedPageId) {
            const { data, error } = await DW.sb.from('custom_pages').update(row).eq('id', selectedPageId).select().single();
            if (error) throw error;
            savedData = data;
          } else {
            const { data, error } = await DW.sb.from('custom_pages').insert(row).select().single();
            if (error) throw error;
            savedData = data;
          }

          const idx = customPages.findIndex(function (p) { return p.id === savedData.id; });
          if (idx >= 0) customPages[idx] = savedData;
          else customPages.unshift(savedData);
          selectPage(savedData, true);
          ctx.onNotice(publish ? `Page "${title}" published live!` : `Draft "${title}" saved.`);
          renderPagesSidebar();
        } catch (err) {
          ctx.onNotice(DW.friendlyError(err, 'Could not save custom page.'), true);
        } finally {
          saving = false;
        }
      }

      async function deleteSelectedPage() {
        if (!selectedPageId) return;
        const page = customPages.find(function (p) { return p.id === selectedPageId; });
        if (!page) return;
        ctx.onAskConfirm({
          title: 'Delete custom page?',
          message: `Are you sure you want to permanently delete "${page.title}"?`,
          confirmLabel: 'Delete page',
          danger: true,
          onConfirm: async function () {
            try {
              const { error } = await DW.sb.from('custom_pages').delete().eq('id', page.id);
              if (error) throw error;
              customPages = customPages.filter(function (p) { return p.id !== page.id; });
              selectPage(customPages[0] || null, false);
              ctx.onNotice(`Deleted "${page.title}".`);
              renderPagesSidebar();
              syncPageFormInputs();
            } catch (err) {
              ctx.onNotice(DW.friendlyError(err, 'Could not delete page.'), true);
            }
          },
        });
      }

      function renderToolbarState() {
        const pill = document.getElementById('dw-studio-status-pill');
        if (pill) {
          pill.textContent = hasUnpublished ? 'Unpublished draft changes' : 'Live & synced';
          pill.className = hasUnpublished
            ? 'rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] dark:bg-[#78350F]/40 dark:text-[#FCD34D]'
            : 'rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-semibold text-[#166534] dark:bg-[#14532D]/40 dark:text-[#86EFAC]';
        }
        const saveBtn = document.getElementById('dw-studio-save-draft');
        const pubBtn = document.getElementById('dw-studio-publish');
        if (saveBtn) saveBtn.disabled = saving;
        if (pubBtn) pubBtn.disabled = saving;
      }

      function renderPagesSidebar() {
        const listEl = document.getElementById('dw-gjs-page-list');
        if (!listEl) return;
        if (customPages.length === 0) {
          listEl.innerHTML = `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">No custom pages yet. Click <strong>New Page</strong> to start building!</p>`;
          return;
        }
        listEl.innerHTML = customPages.map(function (p) {
          const active = p.id === selectedPageId;
          return `
            <button
              type="button"
              data-gjs-page-id="${DW.escapeHtml(p.id)}"
              class="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                active
                  ? 'border-[#8B3A0E] bg-[#FDF0E7] text-[#542407] dark:border-[#FB923C] dark:bg-[#EA6A2C]/15 dark:text-[#F4F5F7]'
                  : 'border-[#EAE0D8] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#262932] dark:bg-[#191C23] dark:text-[#E5E7EB]'
              }"
            >
              <span class="min-w-0 truncate font-semibold">${DW.escapeHtml(p.title)}</span>
              <span class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                p.status === 'published'
                  ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#14532D]/50 dark:text-[#86EFAC]'
                  : 'bg-[#F3ECE7] text-[#756358] dark:bg-[#262932] dark:text-[#9CA3AF]'
              }">${DW.escapeHtml(p.status)}</span>
            </button>`;
        }).join('');
        listEl.querySelectorAll('[data-gjs-page-id]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const id = btn.getAttribute('data-gjs-page-id');
            const found = customPages.find(function (p) { return p.id === id; });
            if (found) {
              selectPage(found, false);
              renderPagesSidebar();
              syncPageFormInputs();
            }
          });
        });
      }

      function syncPageFormInputs() {
        const titleEl = document.getElementById('dw-gjs-title');
        const slugEl = document.getElementById('dw-gjs-slug');
        const descEl = document.getElementById('dw-gjs-desc');
        const navEl = document.getElementById('dw-gjs-nav');
        const linkEl = document.getElementById('dw-gjs-live-link');
        const delBtn = document.getElementById('dw-gjs-delete');
        if (titleEl) titleEl.value = pageForm.title;
        if (slugEl) slugEl.value = pageForm.slug;
        if (descEl) descEl.value = pageForm.description;
        if (navEl) navEl.checked = Boolean(pageForm.show_in_nav);
        if (delBtn) delBtn.classList.toggle('hidden', !selectedPageId);
        if (linkEl) {
          const cleanSlug = slugify(pageForm.slug || pageForm.title);
          linkEl.href = cleanSlug ? `../page.html?slug=${encodeURIComponent(cleanSlug)}` : '#';
          linkEl.classList.toggle('hidden', !cleanSlug);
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
                <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">Site Studio database setup required</h2>
                <p class="text-sm leading-relaxed text-[#6B442E] dark:text-[#C5B3A7]">
                  To save visual edits and GrapesJS custom pages live to your website and app, run the SQL setup script once in Supabase:
                </p>
                <ol class="list-decimal space-y-1 pl-5 text-sm text-[#542407] dark:text-[#E5D5C8]">
                  <li>Open <strong>Supabase Dashboard &rarr; SQL Editor</strong>.</li>
                  <li>Run <code class="rounded bg-[#F3E5DA] px-1.5 py-0.5 font-mono text-xs dark:bg-[#2C201B]">supabase/site_studio_setup.sql</code>.</li>
                  <li>Click <strong>Check again</strong> below.</li>
                </ol>
                <button type="button" id="dw-studio-setup-retry" class="mt-2 inline-flex h-10 items-center gap-2 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white">
                  ${DW.icon('refresh-cw', 'h-3.5 w-3.5')}
                  <span>Check again</span>
                </button>
              </div>
            </div>
          </div>`;
      }

      function renderColorRow(label, path, value) {
        return `
          <label class="flex items-center justify-between gap-2 text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
            <span class="truncate">${DW.escapeHtml(label)}</span>
            <span class="flex items-center gap-1.5">
              <input type="color" data-studio-color="${path}" value="${DW.escapeHtml(value || '#8b3a0e')}" class="h-7 w-9 cursor-pointer rounded border border-[#E7DCD4] bg-transparent p-0.5 dark:border-[#2F333E]" />
              <input type="text" data-studio-field="${path}" value="${DW.escapeHtml(value || '')}" class="h-7 w-20 rounded-lg border border-[#E7DCD4] bg-[#FAF6F3] px-1.5 font-mono text-[11px] dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
            </span>
          </label>`;
      }

      function renderVisualTab() {
        const t = draftConfig.theme;
        const a = draftConfig.announcement;
        const hp = draftConfig.homepage;
        const frameWidth =
          previewViewport === 'mobile' ? '375px' : previewViewport === 'tablet' ? '768px' : '100%';

        return `
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D]">
              <div class="flex flex-wrap items-center gap-2">
                <span id="dw-studio-status-pill" class="${
                  hasUnpublished
                    ? 'rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] dark:bg-[#78350F]/40 dark:text-[#FCD34D]'
                    : 'rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-semibold text-[#166534] dark:bg-[#14532D]/40 dark:text-[#86EFAC]'
                }">${hasUnpublished ? 'Unpublished draft changes' : 'Live & synced'}</span>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" id="dw-studio-reset" class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#542407] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7]">
                  ${DW.icon('rotate-ccw', 'h-3.5 w-3.5')}<span>Reset</span>
                </button>
                <button type="button" id="dw-studio-save-draft" ${saving ? 'disabled' : ''} class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-60 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7]">
                  ${DW.icon('save', 'h-3.5 w-3.5')}<span>Save Draft</span>
                </button>
                <button type="button" id="dw-studio-publish" ${saving ? 'disabled' : ''} class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white hover:bg-[#702D09] disabled:opacity-60 dark:bg-[#EA6A2C]">
                  ${DW.icon('rocket', 'h-3.5 w-3.5')}<span>Publish Live</span>
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <!-- Controls panel -->
              <div class="space-y-3 xl:col-span-4">
                <!-- Theme Accordion -->
                <section class="overflow-hidden rounded-2xl border border-[#EAE0D8] bg-white dark:border-[#262932] dark:bg-[#16181D]">
                  <button type="button" data-studio-acc="theme" class="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-[#542407] dark:text-[#F4F5F7]">
                    <span class="flex items-center gap-2">${DW.icon('palette', 'h-4 w-4 text-[#E86324]')} Global Brand Theme</span>
                    ${DW.icon('chevron-down', `h-4 w-4 transition-transform ${openSection === 'theme' ? 'rotate-180' : ''}`)}
                  </button>
                  ${openSection === 'theme' ? `
                    <div class="space-y-3 border-t border-[#F3ECE7] px-4 py-3.5 dark:border-[#23262F]">
                      ${renderColorRow('Brand color', 'theme.primaryColor', t.primaryColor)}
                      ${renderColorRow('Button accent', 'theme.accentColor', t.accentColor)}
                      ${renderColorRow('Light background', 'theme.lightBg', t.lightBg)}
                      ${renderColorRow('Card surface', 'theme.lightSurface', t.lightSurface)}
                      ${renderColorRow('Light text color', 'theme.lightText', t.lightText)}
                      ${renderColorRow('Dark background', 'theme.darkBg', t.darkBg)}
                      ${renderColorRow('Dark card surface', 'theme.darkSurface', t.darkSurface)}
                      ${renderColorRow('Dark accent', 'theme.darkAccent', t.darkAccent)}

                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Heading font
                        <select data-studio-field="theme.headingFont" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]">
                          ${FONT_CHOICES.map(function (f) {
                            return `<option value="${DW.escapeHtml(f.value)}" ${t.headingFont === f.value ? 'selected' : ''}>${DW.escapeHtml(f.label)}</option>`;
                          }).join('')}
                        </select>
                      </label>

                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Body font
                        <select data-studio-field="theme.bodyFont" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]">
                          ${FONT_CHOICES.map(function (f) {
                            return `<option value="${DW.escapeHtml(f.value)}" ${t.bodyFont === f.value ? 'selected' : ''}>${DW.escapeHtml(f.label)}</option>`;
                          }).join('')}
                        </select>
                      </label>

                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Corner style
                        <select data-studio-field="theme.borderRadius" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]">
                          <option value="sharp" ${t.borderRadius === 'sharp' ? 'selected' : ''}>Sharp (4px)</option>
                          <option value="soft" ${t.borderRadius === 'soft' ? 'selected' : ''}>Soft (10px)</option>
                          <option value="rounded" ${t.borderRadius === 'rounded' ? 'selected' : ''}>Rounded (Default)</option>
                          <option value="pill" ${t.borderRadius === 'pill' ? 'selected' : ''}>Extra Rounded / Pill</option>
                        </select>
                      </label>
                    </div>
                  ` : ''}
                </section>

                <!-- Announcement Bar Accordion -->
                <section class="overflow-hidden rounded-2xl border border-[#EAE0D8] bg-white dark:border-[#262932] dark:bg-[#16181D]">
                  <button type="button" data-studio-acc="announcement" class="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-[#542407] dark:text-[#F4F5F7]">
                    <span class="flex items-center gap-2">${DW.icon('megaphone', 'h-4 w-4 text-[#E86324]')} Top Announcement Bar</span>
                    ${DW.icon('chevron-down', `h-4 w-4 transition-transform ${openSection === 'announcement' ? 'rotate-180' : ''}`)}
                  </button>
                  ${openSection === 'announcement' ? `
                    <div class="space-y-3 border-t border-[#F3ECE7] px-4 py-3.5 dark:border-[#23262F]">
                      <label class="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                        <input type="checkbox" data-studio-check="announcement.enabled" ${a.enabled ? 'checked' : ''} class="h-4 w-4 accent-[#8B3A0E]" />
                        Show announcement bar across entire site
                      </label>
                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Banner message
                        <input type="text" data-studio-field="announcement.text" value="${DW.escapeHtml(a.text)}" placeholder="e.g. Join our 2027 Bible Reading Journey!" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                      </label>
                      <div class="grid grid-cols-2 gap-2">
                        <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                          Link label
                          <input type="text" data-studio-field="announcement.linkLabel" value="${DW.escapeHtml(a.linkLabel)}" placeholder="Learn more" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                        </label>
                        <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                          Link URL
                          <input type="text" data-studio-field="announcement.linkUrl" value="${DW.escapeHtml(a.linkUrl)}" placeholder="/auth/register.html" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                        </label>
                      </div>
                      ${renderColorRow('Banner background', 'announcement.bgColor', a.bgColor)}
                      ${renderColorRow('Banner text color', 'announcement.textColor', a.textColor)}
                    </div>
                  ` : ''}
                </section>

                <!-- Homepage Accordion -->
                <section class="overflow-hidden rounded-2xl border border-[#EAE0D8] bg-white dark:border-[#262932] dark:bg-[#16181D]">
                  <button type="button" data-studio-acc="homepage" class="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-[#542407] dark:text-[#F4F5F7]">
                    <span class="flex items-center gap-2">${DW.icon('home', 'h-4 w-4 text-[#E86324]')} Homepage Content &amp; Sections</span>
                    ${DW.icon('chevron-down', `h-4 w-4 transition-transform ${openSection === 'homepage' ? 'rotate-180' : ''}`)}
                  </button>
                  ${openSection === 'homepage' ? `
                    <div class="space-y-3 border-t border-[#F3ECE7] px-4 py-3.5 dark:border-[#23262F]">
                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Hero eyebrow label
                        <input type="text" data-studio-field="homepage.eyebrow" value="${DW.escapeHtml(hp.eyebrow)}" placeholder="A 365-DAY JOURNEY THROUGH SCRIPTURE" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                      </label>
                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Hero headline
                        <input type="text" data-studio-field="homepage.title" value="${DW.escapeHtml(hp.title)}" placeholder="Grow deeper in God's Word, one day at a time." class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                      </label>
                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Hero description
                        <textarea rows="3" data-studio-field="homepage.subtitle" placeholder="Leave blank to use default wording" class="mt-1 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] p-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]">${DW.escapeHtml(hp.subtitle)}</textarea>
                      </label>
                      <div class="grid grid-cols-2 gap-2">
                        <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                          Main button text
                          <input type="text" data-studio-field="homepage.primaryCtaLabel" value="${DW.escapeHtml(hp.primaryCtaLabel)}" placeholder="Create your account" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                        </label>
                        <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                          Main button link
                          <input type="text" data-studio-field="homepage.primaryCtaHref" value="${DW.escapeHtml(hp.primaryCtaHref)}" placeholder="auth/register.html" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                        </label>
                      </div>
                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Footer tagline
                        <input type="text" data-studio-field="homepage.footerText" value="${DW.escapeHtml(hp.footerText)}" placeholder="2027 Bible Study Journey" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                      </label>
                      <div class="space-y-1.5 pt-1">
                        <p class="text-[11px] font-bold uppercase tracking-wide text-[#756358] dark:text-[#9CA3AF]">Show / hide sections</p>
                        <label class="flex cursor-pointer items-center gap-2 text-xs text-[#23150E] dark:text-[#E5E7EB]">
                          <input type="checkbox" data-studio-check="homepage.showHeroImage" ${hp.showHeroImage !== false ? 'checked' : ''} class="h-3.5 w-3.5 accent-[#8B3A0E]" /> Hero Image
                        </label>
                        <label class="flex cursor-pointer items-center gap-2 text-xs text-[#23150E] dark:text-[#E5E7EB]">
                          <input type="checkbox" data-studio-check="homepage.showVerseCard" ${hp.showVerseCard !== false ? 'checked' : ''} class="h-3.5 w-3.5 accent-[#8B3A0E]" /> Verse of the Day Card
                        </label>
                        <label class="flex cursor-pointer items-center gap-2 text-xs text-[#23150E] dark:text-[#E5E7EB]">
                          <input type="checkbox" data-studio-check="homepage.showFeatures" ${hp.showFeatures !== false ? 'checked' : ''} class="h-3.5 w-3.5 accent-[#8B3A0E]" /> Feature Highlights
                        </label>
                        <label class="flex cursor-pointer items-center gap-2 text-xs text-[#23150E] dark:text-[#E5E7EB]">
                          <input type="checkbox" data-studio-check="homepage.showCommunity" ${hp.showCommunity !== false ? 'checked' : ''} class="h-3.5 w-3.5 accent-[#8B3A0E]" /> Community Reflections Section
                        </label>
                      </div>
                      <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                        Extra GrapesJS block on Homepage
                        <select data-studio-field="homepage.customBlockSlug" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]">
                          <option value="">None</option>
                          ${customPages.filter(function (p) { return p.status === 'published'; }).map(function (p) {
                            return `<option value="${DW.escapeHtml(p.slug)}" ${hp.customBlockSlug === p.slug ? 'selected' : ''}>${DW.escapeHtml(p.title)}</option>`;
                          }).join('')}
                        </select>
                      </label>
                    </div>
                  ` : ''}
                </section>

                <!-- Custom CSS Accordion -->
                <section class="overflow-hidden rounded-2xl border border-[#EAE0D8] bg-white dark:border-[#262932] dark:bg-[#16181D]">
                  <button type="button" data-studio-acc="css" class="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-[#542407] dark:text-[#F4F5F7]">
                    <span class="flex items-center gap-2">${DW.icon('code-2', 'h-4 w-4 text-[#E86324]')} Advanced Custom CSS</span>
                    ${DW.icon('chevron-down', `h-4 w-4 transition-transform ${openSection === 'css' ? 'rotate-180' : ''}`)}
                  </button>
                  ${openSection === 'css' ? `
                    <div class="border-t border-[#F3ECE7] px-4 py-3.5 dark:border-[#23262F]">
                      <p class="mb-2 text-[11px] text-[#756358] dark:text-[#9CA3AF]">Applies to the public website &amp; app only (never affects Admin).</p>
                      <textarea rows="6" data-studio-field="customCss" placeholder=".public-hero h1 { letter-spacing: -1px; }" class="w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] p-2.5 font-mono text-[11px] dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]">${DW.escapeHtml(draftConfig.customCss || '')}</textarea>
                    </div>
                  ` : ''}
                </section>
              </div>

              <!-- Live interactive preview panel -->
              <section class="flex flex-col overflow-hidden rounded-2xl border border-[#EAE0D8] bg-white dark:border-[#262932] dark:bg-[#16181D] xl:col-span-8">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3ECE7] px-3.5 py-2.5 dark:border-[#23262F]">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-bold text-[#542407] dark:text-[#F4F5F7]">Live Preview</span>
                    <select id="dw-studio-preview-page" aria-label="Preview page" class="h-8 rounded-lg border border-[#E7DCD4] bg-[#FAF6F3] px-2 text-xs font-semibold text-[#23150E] dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]">
                      ${PREVIEW_PAGES.map(function (pg) {
                        return `<option value="${DW.escapeHtml(pg.url)}" ${previewPageUrl === pg.url ? 'selected' : ''}>${DW.escapeHtml(pg.label)}</option>`;
                      }).join('')}
                    </select>
                  </div>
                  <div class="inline-flex rounded-lg bg-[#FAF6F3] p-0.5 dark:bg-[#101115]">
                    ${['desktop', 'tablet', 'mobile'].map(function (vp) {
                      return `<button type="button" data-studio-vp="${vp}" class="rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize ${
                        previewViewport === vp
                          ? 'bg-white text-[#542407] shadow-xs dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                          : 'text-[#756358] dark:text-[#9CA3AF]'
                      }">${vp}</button>`;
                    }).join('')}
                  </div>
                </div>
                <div class="flex min-h-[560px] flex-1 justify-center overflow-auto bg-[#EFE7DF] p-3 dark:bg-[#0D0F13]">
                  <iframe
                    id="dw-studio-preview-iframe"
                    title="Live website preview"
                    src="${DW.escapeHtml(previewPageUrl)}"
                    style="width:${frameWidth};min-height:540px;height:100%;border:1px solid #d9ccc1;border-radius:14px;background:#faf6ee;"
                  ></iframe>
                </div>
              </section>
            </div>
          </div>`;
      }

      function renderBuilderTab() {
        const cleanSlug = slugify(pageForm.slug || pageForm.title);
        return `
          <div class="space-y-4">
            <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <aside class="space-y-3 rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] lg:col-span-3">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7]">Custom Pages</h3>
                  <button type="button" id="dw-gjs-new-page" class="inline-flex h-8 items-center gap-1 rounded-lg bg-[#8B3A0E] px-2.5 text-[11px] font-semibold text-white">
                    ${DW.icon('plus', 'h-3.5 w-3.5')} New
                  </button>
                </div>
                <div id="dw-gjs-page-list" class="max-h-64 space-y-1.5 overflow-y-auto"></div>
              </aside>

              <section class="space-y-3 rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] lg:col-span-9">
                <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                    Page title
                    <input type="text" id="dw-gjs-title" value="${DW.escapeHtml(pageForm.title)}" placeholder="e.g. About Us" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                  </label>
                  <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                    URL slug
                    <input type="text" id="dw-gjs-slug" value="${DW.escapeHtml(pageForm.slug)}" placeholder="about-us" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 font-mono text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                  </label>
                  <label class="block text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                    Short description (SEO)
                    <input type="text" id="dw-gjs-desc" value="${DW.escapeHtml(pageForm.description)}" placeholder="Optional summary" class="mt-1 h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs dark:border-[#2F333E] dark:bg-[#191C23] dark:text-[#F4F5F7]" />
                  </label>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[#F3ECE7] pt-3 dark:border-[#23262F]">
                  <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#23150E] dark:text-[#E5E7EB]">
                    <input type="checkbox" id="dw-gjs-nav" ${pageForm.show_in_nav ? 'checked' : ''} class="h-4 w-4 accent-[#8B3A0E]" />
                    Show link in top navigation
                  </label>
                  <div class="flex flex-wrap items-center gap-2">
                    <a id="dw-gjs-live-link" href="${cleanSlug ? `../page.html?slug=${encodeURIComponent(cleanSlug)}` : '#'}" target="_blank" rel="noopener" class="${cleanSlug ? '' : 'hidden'} inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-[11px] font-semibold text-[#542407] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7]">
                      ${DW.icon('external-link', 'h-3 w-3')} Open page
                    </a>
                    <button type="button" id="dw-gjs-delete" class="${selectedPageId ? '' : 'hidden'} inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11px] font-semibold text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#FCA5A5]">
                      ${DW.icon('trash-2', 'h-3 w-3')} Delete
                    </button>
                    <button type="button" id="dw-gjs-save-draft" class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7]">
                      ${DW.icon('save', 'h-3.5 w-3.5')} Save Draft
                    </button>
                    <button type="button" id="dw-gjs-publish" class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white">
                      ${DW.icon('rocket', 'h-3.5 w-3.5')} Publish Page
                    </button>
                  </div>
                </div>

                <div id="dw-gjs-status"></div>
                <div class="overflow-hidden rounded-xl border border-[#EAE0D8] dark:border-[#262932]">
                  <div id="dw-gjs-canvas"></div>
                </div>
                <p class="text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                  Tip: Drag blocks onto the canvas, click any text or image to edit it, and use the top toolbar inside the builder to switch Desktop / Tablet / Mobile views or Undo/Redo. Published pages also appear under <strong>Homepage → Extra GrapesJS block</strong>.
                </p>
              </section>
            </div>
          </div>`;
      }

      function render() {
        if (!alive) return;
        if (activeTab !== 'builder') destroyEditor();

        container.innerHTML = `
          <div class="space-y-4 sm:space-y-5">
            <!-- Tabs header -->
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D]">
              <div class="inline-flex rounded-xl bg-[#FAF6F3] p-1 dark:bg-[#101115]" role="tablist">
                <button type="button" data-studio-tab="visual" role="tab" class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                  activeTab === 'visual'
                    ? 'bg-white text-[#542407] shadow-xs dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                    : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF]'
                }">
                  ${DW.icon('sliders-horizontal', 'h-3.5 w-3.5')} Visual Site Editor
                </button>
                <button type="button" data-studio-tab="builder" role="tab" class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                  activeTab === 'builder'
                    ? 'bg-white text-[#542407] shadow-xs dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                    : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF]'
                }">
                  ${DW.icon('layout-template', 'h-3.5 w-3.5')} GrapesJS Page Builder
                </button>
              </div>
              <a href="../index.html" target="_blank" rel="noopener" class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#542407] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7]">
                ${DW.icon('external-link', 'h-3.5 w-3.5')} Open live site
              </a>
            </div>

            ${loading ? `<div class="rounded-2xl border border-[#EAE0D8] bg-white p-8 text-center text-sm text-[#756358] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#9CA3AF]">Loading Site Studio…</div>` : ''}
            ${!loading && needsSetup ? renderSetupState() : ''}
            ${!loading && !needsSetup ? (activeTab === 'visual' ? renderVisualTab() : renderBuilderTab()) : ''}
          </div>`;
        DW.renderIcons();

        container.querySelectorAll('[data-studio-tab]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const next = btn.getAttribute('data-studio-tab');
            if (next === activeTab) return;
            activeTab = next;
            render();
          });
        });

        const retrySetup = document.getElementById('dw-studio-setup-retry');
        if (retrySetup) retrySetup.addEventListener('click', loadAllData);

        if (loading || needsSetup) return;

        if (activeTab === 'visual') {
          bindVisualTabEvents();
        } else {
          renderPagesSidebar();
          bindBuilderTabEvents();
          initGrapesEditor();
        }
      }

      function setByPath(obj, path, value) {
        const parts = path.split('.');
        let curr = obj;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!curr[parts[i]] || typeof curr[parts[i]] !== 'object') curr[parts[i]] = {};
          curr = curr[parts[i]];
        }
        curr[parts[parts.length - 1]] = value;
      }

      function bindVisualTabEvents() {
        container.querySelectorAll('[data-studio-acc]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const key = btn.getAttribute('data-studio-acc');
            openSection = openSection === key ? '' : key;
            render();
          });
        });

        container.querySelectorAll('[data-studio-color]').forEach(function (input) {
          input.addEventListener('input', function () {
            const path = input.getAttribute('data-studio-color');
            setByPath(draftConfig, path, input.value);
            const peer = container.querySelector(`[data-studio-field="${path}"]`);
            if (peer) peer.value = input.value;
            computeUnpublished();
            renderToolbarState();
            sendPreviewMessage();
          });
        });

        container.querySelectorAll('[data-studio-field]').forEach(function (el) {
          const handler = function () {
            const path = el.getAttribute('data-studio-field');
            setByPath(draftConfig, path, el.value);
            const colorPeer = container.querySelector(`[data-studio-color="${path}"]`);
            if (colorPeer && /^#([0-9a-f]{6})$/i.test(el.value)) {
              colorPeer.value = el.value;
            }
            computeUnpublished();
            renderToolbarState();
            sendPreviewMessage();
          };
          el.addEventListener('input', handler);
          el.addEventListener('change', handler);
        });

        container.querySelectorAll('[data-studio-check]').forEach(function (el) {
          el.addEventListener('change', function () {
            setByPath(draftConfig, el.getAttribute('data-studio-check'), Boolean(el.checked));
            computeUnpublished();
            renderToolbarState();
            sendPreviewMessage();
          });
        });

        const pageSel = document.getElementById('dw-studio-preview-page');
        if (pageSel) {
          pageSel.addEventListener('change', function () {
            previewPageUrl = pageSel.value;
            const iframe = document.getElementById('dw-studio-preview-iframe');
            if (iframe) iframe.src = previewPageUrl;
          });
        }

        container.querySelectorAll('[data-studio-vp]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            previewViewport = btn.getAttribute('data-studio-vp');
            render();
          });
        });

        const iframe = document.getElementById('dw-studio-preview-iframe');
        if (iframe) {
          iframe.addEventListener('load', function () {
            window.setTimeout(sendPreviewMessage, 120);
          });
        }

        const resetBtn = document.getElementById('dw-studio-reset');
        if (resetBtn) {
          resetBtn.addEventListener('click', function () {
            ctx.onAskConfirm({
              title: 'Reset to default design?',
              message: 'This resets your draft colors, fonts, announcement bar, and homepage wording back to defaults. Click Publish Live afterwards to apply.',
              confirmLabel: 'Reset draft',
              danger: true,
              onConfirm: function () {
                draftConfig = deepClone(DEFAULT_CONFIG);
                computeUnpublished();
                render();
                sendPreviewMessage();
              },
            });
          });
        }

        const saveBtn = document.getElementById('dw-studio-save-draft');
        if (saveBtn) saveBtn.addEventListener('click', function () { saveSiteConfig(false); });

        const pubBtn = document.getElementById('dw-studio-publish');
        if (pubBtn) pubBtn.addEventListener('click', function () { saveSiteConfig(true); });
      }

      function bindBuilderTabEvents() {
        const newBtn = document.getElementById('dw-gjs-new-page');
        const titleEl = document.getElementById('dw-gjs-title');
        const slugEl = document.getElementById('dw-gjs-slug');
        const descEl = document.getElementById('dw-gjs-desc');
        const navEl = document.getElementById('dw-gjs-nav');
        const saveBtn = document.getElementById('dw-gjs-save-draft');
        const pubBtn = document.getElementById('dw-gjs-publish');
        const delBtn = document.getElementById('dw-gjs-delete');

        if (newBtn) {
          newBtn.addEventListener('click', function () {
            selectPage(null, false);
            syncPageFormInputs();
            renderPagesSidebar();
          });
        }
        if (titleEl) {
          titleEl.addEventListener('input', function () {
            pageForm.title = titleEl.value;
            if (!selectedPageId && slugEl && !slugEl.dataset.touched) {
              pageForm.slug = slugify(titleEl.value);
              slugEl.value = pageForm.slug;
            }
          });
        }
        if (slugEl) {
          slugEl.addEventListener('input', function () {
            slugEl.dataset.touched = '1';
            pageForm.slug = slugEl.value;
          });
        }
        if (descEl) {
          descEl.addEventListener('input', function () { pageForm.description = descEl.value; });
        }
        if (navEl) {
          navEl.addEventListener('change', function () { pageForm.show_in_nav = Boolean(navEl.checked); });
        }
        if (saveBtn) saveBtn.addEventListener('click', function () { saveCustomPage(false); });
        if (pubBtn) pubBtn.addEventListener('click', function () { saveCustomPage(true); });
        if (delBtn) delBtn.addEventListener('click', deleteSelectedPage);
      }

      const onWindowMsg = function (event) {
        if (event.origin !== window.location.origin) return;
        if (event.data && event.data.type === 'DW_SITE_STUDIO_PREVIEW_READY') {
          sendPreviewMessage();
        }
      };
      window.addEventListener('message', onWindowMsg);

      loadAllData();
      return {
        update: render,
        unmount: function () {
          alive = false;
          window.removeEventListener('message', onWindowMsg);
          destroyEditor();
        },
      };
    },
  };
})(window);
