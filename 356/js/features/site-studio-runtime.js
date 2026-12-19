/* =========================================================
   DAILY WORD — SITE STUDIO RUNTIME
   File: js/features/site-studio-runtime.js
   Applies published Visual Site Editor theme, typography,
   announcement bar, homepage copy/toggles, custom nav links,
   and optional GrapesJS homepage section across the website.
   Strictly skips /admin/* so admin stays isolated and safe.
   ========================================================= */
(function () {
  if (window.__DW_SITE_STUDIO_LOADED__) return;
  window.__DW_SITE_STUDIO_LOADED__ = true;

  var pathname = String(window.location.pathname || '/');
  if (pathname === '/admin' || pathname.indexOf('/admin/') === 0) return;

  var SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
  var CACHE_KEY = 'dw-site-config-v1';
  var NAV_CACHE_KEY = 'dw-site-nav-pages-v1';
  var BANNER_DISMISS_PREFIX = 'dw-announce-dismissed:';

  var FONT_OPTIONS = {
    '': { name: 'Default (Ranade)', css: "'Ranade', sans-serif", google: '' },
    'Inter': { name: 'Inter', css: "'Inter', sans-serif", google: 'family=Inter:wght@400;500;600;700;800' },
    'Plus Jakarta Sans': { name: 'Plus Jakarta Sans', css: "'Plus Jakarta Sans', sans-serif", google: 'family=Plus+Jakarta+Sans:wght@400;500;600;700;800' },
    'DM Sans': { name: 'DM Sans', css: "'DM Sans', sans-serif", google: 'family=DM+Sans:wght@400;500;600;700' },
    'Poppins': { name: 'Poppins', css: "'Poppins', sans-serif", google: 'family=Poppins:wght@400;500;600;700;800' },
    'Lora': { name: 'Lora (Serif)', css: "'Lora', Georgia, serif", google: 'family=Lora:wght@400;500;600;700' },
    'Merriweather': { name: 'Merriweather (Serif)', css: "'Merriweather', Georgia, serif", google: 'family=Merriweather:wght@400;700' },
    'Playfair Display': { name: 'Playfair Display (Serif)', css: "'Playfair Display', Georgia, serif", google: 'family=Playfair+Display:wght@500;600;700;800' }
  };

  var RADIUS_MAP = {
    sharp: { card: '4px', btn: '4px', image: '6px' },
    soft: { card: '10px', btn: '8px', image: '14px' },
    rounded: { card: '19px', btn: '12px', image: '28px' },
    pill: { card: '24px', btn: '9999px', image: '32px' }
  };

  var isPreviewMode = false;
  try {
    isPreviewMode = new URLSearchParams(window.location.search).get('dwPreview') === '1';
  } catch (_) {}

  function isValidColor(val) {
    var s = String(val || '').trim();
    return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) || /^rgb\(/i.test(s) || /^rgba\(/i.test(s);
  }

  function isSafeHref(url) {
    var s = String(url || '').trim();
    if (!s) return false;
    if (s.charAt(0) === '/' || s.charAt(0) === '#' || s.charAt(0) === '?') return true;
    if (/^[a-z0-9][a-z0-9_\-/.?#=&]*$/i.test(s)) return true;
    return /^(https?:|mailto:|tel:)/i.test(s);
  }

  function sanitizeCss(css) {
    return String(css || '')
      .replace(/@import[^;]*;?/gi, '')
      .replace(/expression\s*\(/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/<\/style/gi, '')
      .slice(0, 24000);
  }

  function sanitizeHtml(rawHtml) {
    var html = String(rawHtml || '');
    if (!html) return '';
    try {
      var tpl = document.createElement('template');
      tpl.innerHTML = html;

      // Remove unsafe elements completely
      var blocked = tpl.content.querySelectorAll('script, object, embed, applet, base, meta, link[rel="import"], form, input[type="password"]');
      for (var i = 0; i < blocked.length; i++) {
        blocked[i].remove();
      }

      // Only allow YouTube / Vimeo iframes
      var iframes = tpl.content.querySelectorAll('iframe');
      for (var j = 0; j < iframes.length; j++) {
        var src = String(iframes[j].getAttribute('src') || '');
        if (!/^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|player\.vimeo\.com)\//i.test(src)) {
          iframes[j].remove();
        } else {
          iframes[j].setAttribute('loading', 'lazy');
          iframes[j].setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
          iframes[j].setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
        }
      }

      // Strip event handlers and unsafe URLs
      var all = tpl.content.querySelectorAll('*');
      for (var k = 0; k < all.length; k++) {
        var el = all[k];
        var attrs = el.attributes;
        for (var a = attrs.length - 1; a >= 0; a--) {
          var name = attrs[a].name.toLowerCase();
          var val = String(attrs[a].value || '').trim();
          if (name.indexOf('on') === 0) {
            el.removeAttribute(attrs[a].name);
          } else if ((name === 'href' || name === 'src' || name === 'xlink:href') && /^\s*(javascript|data:text\/html|vbscript):/i.test(val)) {
            el.removeAttribute(attrs[a].name);
          }
        }
      }
      return tpl.innerHTML;
    } catch (_) {
      return '';
    }
  }

  function loadGoogleFontIfNeeded(fontKey) {
    var entry = FONT_OPTIONS[fontKey];
    if (!entry || !entry.google) return;
    var linkId = 'dw-site-font-' + fontKey.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (document.getElementById(linkId)) return;
    var link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?' + entry.google + '&display=swap';
    (document.head || document.documentElement).appendChild(link);
  }

  function buildThemeCss(cfg) {
    if (!cfg || typeof cfg !== 'object') return '';
    var t = cfg.theme || {};
    var hp = cfg.homepage || {};
    var css = [];

    // Light mode CSS variables
    var lightVars = [];
    if (isValidColor(t.primaryColor)) {
      lightVars.push('--blue:' + t.primaryColor + ';');
      lightVars.push('--blue-dark:' + t.primaryColor + ';');
    }
    if (isValidColor(t.accentColor)) {
      lightVars.push('--burnt:' + t.accentColor + ';');
    }
    if (isValidColor(t.lightBg)) {
      lightVars.push('--bg:' + t.lightBg + ';');
      lightVars.push('--cream:' + t.lightBg + ';');
    }
    if (isValidColor(t.lightSurface)) {
      lightVars.push('--surface:' + t.lightSurface + ';');
    }
    if (isValidColor(t.lightText)) {
      lightVars.push('--ink:' + t.lightText + ';');
    }
    if (lightVars.length) {
      css.push(':root:not([data-theme="dark"]){' + lightVars.join('') + '}');
    }

    // Dark mode CSS variables
    var darkVars = [];
    if (isValidColor(t.darkBg)) {
      darkVars.push('--bg:' + t.darkBg + ';');
    }
    if (isValidColor(t.darkSurface)) {
      darkVars.push('--surface:' + t.darkSurface + ';');
    }
    if (isValidColor(t.darkAccent)) {
      darkVars.push('--blue:' + t.darkAccent + ';');
      darkVars.push('--burnt:' + t.darkAccent + ';');
    }
    if (darkVars.length) {
      css.push(':root[data-theme="dark"]{' + darkVars.join('') + '}');
    }

    // Fonts
    var bodyFont = t.bodyFont && FONT_OPTIONS[t.bodyFont] ? FONT_OPTIONS[t.bodyFont] : null;
    var headingFont = t.headingFont && FONT_OPTIONS[t.headingFont] ? FONT_OPTIONS[t.headingFont] : null;
    if (bodyFont && bodyFont.google) {
      loadGoogleFontIfNeeded(t.bodyFont);
      css.push('html,body,button,input,select,textarea,p,span,label,a,small,strong,em,li,.eyebrow{font-family:' + bodyFont.css + ' !important;}');
    }
    if (headingFont && headingFont.google) {
      loadGoogleFontIfNeeded(t.headingFont);
      css.push('h1,h2,h3,h4,h5,h6,.brand,.card h2,.section-heading h2{font-family:' + headingFont.css + ' !important;}');
    }

    // Border radius
    var rad = RADIUS_MAP[t.borderRadius];
    if (rad) {
      css.push('.card,.empty-reflections,.dw-custom-section{border-radius:' + rad.card + ' !important;}');
      css.push('.primary-btn,.secondary-btn{border-radius:' + rad.btn + ' !important;}');
      css.push('.public-image{border-radius:' + rad.image + ' !important;}');
    }

    // Homepage section visibility toggles
    if (hp.showHeroImage === false) {
      css.push('.public-hero .public-image{display:none !important;} .public-hero{grid-template-columns:1fr !important;}');
    }
    if (hp.showVerseCard === false) {
      css.push('.public-verse-card{display:none !important;}');
    }
    if (hp.showFeatures === false) {
      css.push('.public-features{display:none !important;}');
    }
    if (hp.showCommunity === false) {
      css.push('.public-community{display:none !important;}');
    }

    // Optional custom CSS
    if (cfg.customCss) {
      css.push(sanitizeCss(cfg.customCss));
    }

    return css.join('\n');
  }

  function applyStyleTag(cssText) {
    var existing = document.getElementById('dw-site-studio-theme');
    if (!cssText) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) {
      existing = document.createElement('style');
      existing.id = 'dw-site-studio-theme';
      (document.head || document.documentElement).appendChild(existing);
    }
    existing.textContent = cssText;
  }

  function applyAnnouncementBar(cfg) {
    var existing = document.getElementById('dw-site-announcement');
    var bar = (cfg && cfg.announcement) || {};
    var text = String(bar.text || '').trim();
    if (!bar.enabled || !text) {
      if (existing) existing.remove();
      return;
    }

    var dismissKey = BANNER_DISMISS_PREFIX + text.slice(0, 48);
    if (!isPreviewMode) {
      try {
        if (sessionStorage.getItem(dismissKey) === '1') {
          if (existing) existing.remove();
          return;
        }
      } catch (_) {}
    }

    if (!document.body) return;
    if (!existing) {
      existing = document.createElement('div');
      existing.id = 'dw-site-announcement';
      existing.setAttribute('role', 'region');
      existing.setAttribute('aria-label', 'Site announcement');
      document.body.insertBefore(existing, document.body.firstChild);
    }

    var bg = isValidColor(bar.bgColor) ? bar.bgColor : '#8b3a0e';
    var fg = isValidColor(bar.textColor) ? bar.textColor : '#ffffff';
    existing.style.cssText = [
      'position:relative;z-index:1200;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;',
      'padding:9px 40px 9px 14px;text-align:center;font-size:13px;font-weight:600;line-height:1.35;',
      'background:' + bg + ';color:' + fg + ';'
    ].join('');

    existing.innerHTML = '';
    var msgSpan = document.createElement('span');
    msgSpan.textContent = text;
    existing.appendChild(msgSpan);

    var linkLabel = String(bar.linkLabel || '').trim();
    var linkUrl = String(bar.linkUrl || '').trim();
    if (linkLabel && linkUrl && isSafeHref(linkUrl)) {
      var a = document.createElement('a');
      a.href = linkUrl;
      a.textContent = linkLabel;
      a.style.cssText = 'color:' + fg + ';text-decoration:underline;font-weight:800;white-space:nowrap;';
      existing.appendChild(a);
    }

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Dismiss announcement');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'position:absolute;right:10px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:' + fg + ';font-size:20px;line-height:1;cursor:pointer;padding:2px 6px;opacity:0.85;';
    closeBtn.addEventListener('click', function () {
      existing.remove();
      try {
        sessionStorage.setItem(dismissKey, '1');
      } catch (_) {}
    });
    existing.appendChild(closeBtn);
  }

  function applyHomepageCopy(cfg) {
    if (!document.body) return;
    var isHome = pathname === '/' || pathname === '/index.html';
    if (!isHome) return;

    var hp = (cfg && cfg.homepage) || {};
    var eyebrow = document.querySelector('.public-hero .public-copy .eyebrow');
    var heading = document.querySelector('.public-hero .public-copy h1');
    var subtitle = document.querySelector('.public-hero .public-copy > p');
    var primaryBtn = document.querySelector('#publicHeroAuthActions .primary-btn');
    var secondaryBtn = document.querySelector('#publicHeroAuthActions .secondary-btn');
    var footerLabel = document.querySelector('.public-footer > span');

    function setOrRestore(el, nextText, isHref, nextHref) {
      if (!el) return;
      if (!el.dataset.dwOrigText) el.dataset.dwOrigText = el.textContent;
      if (typeof nextText === 'string' && nextText.trim()) {
        el.textContent = nextText.trim();
      } else if (el.dataset.dwOrigText) {
        el.textContent = el.dataset.dwOrigText;
      }
      if (isHref && el.tagName === 'A') {
        if (!el.dataset.dwOrigHref) el.dataset.dwOrigHref = el.getAttribute('href') || '';
        if (typeof nextHref === 'string' && nextHref.trim() && isSafeHref(nextHref.trim())) {
          el.setAttribute('href', nextHref.trim());
        } else if (el.dataset.dwOrigHref) {
          el.setAttribute('href', el.dataset.dwOrigHref);
        }
      }
    }

    setOrRestore(eyebrow, hp.eyebrow);
    setOrRestore(heading, hp.title);
    setOrRestore(subtitle, hp.subtitle);
    setOrRestore(primaryBtn, hp.primaryCtaLabel, true, hp.primaryCtaHref);
    setOrRestore(secondaryBtn, hp.secondaryCtaLabel, true, hp.secondaryCtaHref);
    setOrRestore(footerLabel, hp.footerText);
  }

  function renderHomepageCustomBlock(pageData) {
    var main = document.querySelector('main.public-main');
    if (!main) return;
    var slot = document.getElementById('dwSiteStudioHomepageSlot');
    var styleEl = document.getElementById('dwSiteStudioHomepageBlockCss');

    if (!pageData || !pageData.html_content) {
      if (slot) slot.remove();
      if (styleEl) styleEl.remove();
      return;
    }

    if (!slot) {
      slot = document.createElement('section');
      slot.id = 'dwSiteStudioHomepageSlot';
      slot.className = 'dw-custom-section';
      slot.style.cssText = 'margin:24px 0;';
      var community = main.querySelector('.public-community');
      if (community && community.parentNode === main) {
        main.insertBefore(slot, community);
      } else {
        main.appendChild(slot);
      }
    }

    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dwSiteStudioHomepageBlockCss';
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = sanitizeCss(pageData.css_content || '');
    slot.innerHTML = sanitizeHtml(pageData.html_content);
  }

  function fetchCustomPageBySlug(slug) {
    var clean = String(slug || '').trim().toLowerCase();
    if (!clean) {
      renderHomepageCustomBlock(null);
      return;
    }
    fetch(SUPABASE_URL + '/rest/v1/rpc/get_published_custom_page', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + SUPABASE_KEY
      },
      body: JSON.stringify({ p_slug: clean }),
      credentials: 'omit'
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        renderHomepageCustomBlock(data);
      })
      .catch(function () {});
  }

  function injectNavLinks(pages) {
    if (!Array.isArray(pages) || !pages.length) return;
    var nav = document.querySelector('header.public-nav > div, .public-nav > div');
    if (!nav) return;
    // Remove previous injected links
    var old = nav.querySelectorAll('[data-dw-custom-nav]');
    for (var i = 0; i < old.length; i++) old[i].remove();

    var anchor = nav.querySelector('.login-link, .primary-btn');
    pages.slice(0, 4).forEach(function (p) {
      if (!p || !p.slug || !p.title) return;
      var a = document.createElement('a');
      a.className = 'login-link dw-custom-nav-link';
      a.setAttribute('data-dw-custom-nav', p.slug);
      a.href = '/page.html?slug=' + encodeURIComponent(p.slug);
      a.textContent = p.title;
      a.style.whiteSpace = 'nowrap';
      if (anchor && anchor.parentNode === nav) {
        nav.insertBefore(a, anchor);
      } else {
        nav.appendChild(a);
      }
    });
  }

  function applyConfig(cfg, skipCustomBlockFetch) {
    if (!cfg || typeof cfg !== 'object') cfg = {};
    applyStyleTag(buildThemeCss(cfg));
    if (document.body) {
      applyAnnouncementBar(cfg);
      applyHomepageCopy(cfg);
    }
    var isHome = pathname === '/' || pathname === '/index.html';
    if (isHome && !skipCustomBlockFetch) {
      var blockSlug = cfg.homepage && cfg.homepage.customBlockSlug;
      if (blockSlug) {
        fetchCustomPageBySlug(blockSlug);
      } else {
        renderHomepageCustomBlock(null);
      }
    }
  }

  // Expose safe helpers for page.html viewer
  window.DWSiteStudio = {
    sanitizeHtml: sanitizeHtml,
    sanitizeCss: sanitizeCss,
    applyConfig: applyConfig,
    SUPABASE_URL: SUPABASE_URL,
    SUPABASE_KEY: SUPABASE_KEY
  };

  // 1. Apply cached config immediately (no flash of old colors)
  var cachedCfg = null;
  try {
    var raw = localStorage.getItem(CACHE_KEY);
    if (raw) cachedCfg = JSON.parse(raw);
  } catch (_) {}
  if (cachedCfg) applyStyleTag(buildThemeCss(cachedCfg));

  function onDomReady() {
    if (cachedCfg) applyConfig(cachedCfg, false);

    try {
      var rawNav = localStorage.getItem(NAV_CACHE_KEY);
      if (rawNav) injectNavLinks(JSON.parse(rawNav));
    } catch (_) {}

    if (isPreviewMode) {
      // Let Admin iframe push live edits instantaneously
      window.addEventListener('message', function (event) {
        if (event.origin !== window.location.origin) return;
        var data = event.data;
        if (!data || typeof data !== 'object') return;
        if (data.type === 'DW_SITE_STUDIO_PREVIEW' && data.config) {
          applyConfig(data.config, false);
        }
      });
      try {
        window.parent.postMessage({ type: 'DW_SITE_STUDIO_PREVIEW_READY' }, window.location.origin);
      } catch (_) {}
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    // 2. Refresh latest published config quietly from Supabase
    fetch(SUPABASE_URL + '/rest/v1/rpc/get_published_site_config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + SUPABASE_KEY
      },
      body: '{}',
      credentials: 'omit'
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || typeof cfg !== 'object') return;
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(cfg));
        } catch (_) {}
        applyConfig(cfg, false);
      })
      .catch(function () {});

    // 3. Refresh custom nav links
    if (document.querySelector('header.public-nav > div, .public-nav > div')) {
      fetch(SUPABASE_URL + '/rest/v1/rpc/get_published_nav_pages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_KEY,
          Authorization: 'Bearer ' + SUPABASE_KEY
        },
        body: '{}',
        credentials: 'omit'
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (pages) {
          if (!Array.isArray(pages)) return;
          try {
            localStorage.setItem(NAV_CACHE_KEY, JSON.stringify(pages));
          } catch (_) {}
          injectNavLinks(pages);
        })
        .catch(function () {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  } else {
    onDomReady();
  }
})();
