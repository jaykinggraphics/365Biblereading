/* =========================================================
   DAILY WORD — VISUAL EDITOR LOADER
   File: js/site-builder/loader.js

   Loaded first in <head> of every editable page. It applies the
   content published from the visual editor, then starts the page's
   own scripts (which are marked type="text/x-de" so the browser
   does not run them before the published content is in place).

   ?de-edit=1     used by the editor canvas: page scripts never run
   ?de-preview=1  shows the latest saved draft (admins only)
   ========================================================= */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
  var AUTH_STORAGE_KEY = 'sb-rziqsnbvitjjhxqofvrb-auth-token';
  var FETCH_TIMEOUT_MS = 2500;
  var CACHE_FRESH_MS = 0; // Always fetch the latest published editor content; keep cache only as network-failure fallback.

  var html = document.documentElement;
  var params = new URLSearchParams(location.search);
  var mode = params.has('de-edit') ? 'edit' : params.has('de-preview') ? 'preview' : 'live';
  var pageKey = html.getAttribute('data-de-page') || location.pathname;
  if (pageKey === 'custom') pageKey = 'custom:' + (params.get('slug') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');

  window.__DE = { mode: mode, pageKey: pageKey, ready: false };

  var boot = document.createElement('style');
  boot.id = 'de-boot';
  boot.textContent =
    'html.de-loading body{opacity:0!important}' +
    '[data-de-anim]{transition:opacity .7s ease,transform .7s ease}' +
    '[data-de-anim]:not([data-de-in]){opacity:0}' +
    '[data-de-anim="fade-up"]:not([data-de-in]){transform:translateY(28px)}' +
    '[data-de-anim="fade-down"]:not([data-de-in]){transform:translateY(-28px)}' +
    '[data-de-anim="fade-left"]:not([data-de-in]){transform:translateX(28px)}' +
    '[data-de-anim="fade-right"]:not([data-de-in]){transform:translateX(-28px)}' +
    '[data-de-anim="zoom-in"]:not([data-de-in]){transform:scale(.92)}' +
    '@media (prefers-reduced-motion:reduce){[data-de-anim]{transition:none!important;opacity:1!important;transform:none!important}}';
  document.head.appendChild(boot);
  if (mode !== 'edit') html.classList.add('de-loading');
  var failsafe = setTimeout(reveal, 4000);

  function reveal() {
    clearTimeout(failsafe);
    html.classList.remove('de-loading');
  }

  function accessToken() {
    try {
      var stored = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || 'null');
      return stored && stored.access_token ? stored.access_token : null;
    } catch (e) { return null; }
  }

  function rest(path, token) {
    var controller = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, FETCH_TIMEOUT_MS);
    return fetch(SUPABASE_URL + '/rest/v1/' + path, {
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + (token || SUPABASE_KEY), Accept: 'application/json' },
      signal: controller ? controller.signal : undefined,
      cache: 'no-store'
    }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function readCache() {
    try { return JSON.parse(localStorage.getItem('de-cache:' + pageKey) || 'null'); } catch (e) { return null; }
  }
  function writeCache(value) {
    try { localStorage.setItem('de-cache:' + pageKey, JSON.stringify({ at: Date.now(), value: value })); } catch (e) { /* storage full or private mode */ }
  }

  function loadContent() {
    var key = encodeURIComponent(pageKey);
    if (mode === 'preview') {
      var token = accessToken();
      return Promise.all([
        rest('site_page_drafts?page_key=eq.' + key + '&select=html,css,meta', token).catch(function () { return []; }),
        rest('site_pages?page_key=eq.' + key + '&select=html,css,meta').catch(function () { return []; }),
        rest('site_global?id=eq.1&select=css').catch(function () { return []; })
      ]).then(function (r) {
        return { page: r[0][0] || r[1][0] || null, globalCss: r[2][0] ? r[2][0].css : '' };
      });
    }
    var cached = readCache();
    if (cached && Date.now() - cached.at < CACHE_FRESH_MS) return Promise.resolve(cached.value);
    return Promise.all([
      rest('site_pages?page_key=eq.' + key + '&select=html,css,meta'),
      rest('site_global?id=eq.1&select=css').catch(function () { return []; })
    ]).then(function (r) {
      var value = { page: r[0][0] || null, globalCss: r[1][0] ? r[1][0].css : '' };
      writeCache(value);
      return value;
    }).catch(function () {
      return cached ? cached.value : { page: null, globalCss: '' };
    });
  }

  function addStyle(id, css) {
    if (!css) return;
    var el = document.getElementById(id) || document.createElement('style');
    el.id = id;
    el.textContent = css;
    document.head.appendChild(el);
  }

  function applyMeta(meta) {
    if (!meta) return;
    if (meta.title) document.title = meta.title;
    if (meta.description) {
      var tag = document.querySelector('meta[name="description"]');
      if (!tag) { tag = document.createElement('meta'); tag.name = 'description'; document.head.appendChild(tag); }
      tag.content = meta.description;
    }
    if (meta.bodyDe) document.body.setAttribute('data-de', meta.bodyDe);
  }

  function runScripts(list, index) {
    if (index >= list.length) {
      window.__DE.ready = true;
      window.dispatchEvent(new Event('de:ready'));
      return;
    }
    var source = list[index];
    var script = document.createElement('script');
    for (var i = 0; i < source.attributes.length; i++) {
      var attr = source.attributes[i];
      if (attr.name !== 'type' && attr.name !== 'data-de-module') script.setAttribute(attr.name, attr.value);
    }
    if (source.hasAttribute('data-de-module')) script.type = 'module';
    var next = function () { runScripts(list, index + 1); };
    if (source.src) {
      script.onload = next;
      script.onerror = next;
      script.src = source.getAttribute('src');
      document.body.appendChild(script);
    } else {
      script.textContent = source.textContent;
      document.body.appendChild(script);
      next();
    }
  }

  function startAnimations() {
    var targets = document.querySelectorAll('[data-de-anim]');
    if (!targets.length) return;
    if (!('IntersectionObserver' in window)) {
      targets.forEach(function (el) { el.setAttribute('data-de-in', ''); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.setAttribute('data-de-in', ''); observer.unobserve(entry.target); }
      });
    }, { threshold: 0.12 });
    targets.forEach(function (el) { observer.observe(el); });
  }

  function whenParsed(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  if (mode === 'edit') {
    whenParsed(function () {
      window.__DE.ready = true;
      window.dispatchEvent(new Event('de:ready'));
    });
    return;
  }

  var contentPromise = loadContent();
  whenParsed(function () {
    var scripts = Array.prototype.slice.call(document.querySelectorAll('script[type="text/x-de"]'));
    contentPromise.then(function (content) {
      addStyle('de-global-css', content.globalCss);
      var page = content.page;
      if (page && page.html) {
        scripts.forEach(function (s) { s.remove(); });
        document.body.innerHTML = page.html;
        addStyle('de-page-css', page.css);
        applyMeta(page.meta);
      } else if (pageKey.indexOf('custom:') === 0) {
        document.body.innerHTML = '<main style="padding:80px 24px;text-align:center;font-family:sans-serif"><h1>Page not found</h1><p><a href="index.html">Return home</a></p></main>';
      }
    }).catch(function (err) {
      console.error('Visual editor content could not be applied:', err);
    }).then(function () {
      reveal();
      startAnimations();
      runScripts(scripts, 0);
    });
  });
})();
