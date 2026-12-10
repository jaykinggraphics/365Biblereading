import {
  sb, CORE_PAGES, getAdmin, listCustomPages, loadPageData, saveDraft, publish, unpublishToCode,
  listRevisions, getRevision, loadGlobal, saveGlobal, heartbeat, releaseLock, listMedia, uploadMedia
} from './builder/store.js';
import { DEVICES, STYLE_GROUPS, FONT_OPTIONS, generateCss, generateGlobalCss, readRootVariables, isColor, toHex } from './builder/styles.js';
import { WIDGETS, getWidget, icon } from './builder/widgets.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => 'e' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
const isMod = e => e.metaKey || e.ctrlKey;

const S = {
  user: null, role: null, pages: [], page: null,
  frame: $('#canvas'), doc: null, win: null,
  styles: {}, meta: {}, original: '',
  device: 'desktop', selected: null, hovered: null, editing: null, editingBefore: '',
  undo: [], redo: [], dirty: false,
  global: { vars: {}, fonts: {} }, rootVars: {},
  copiedStyle: null, drag: null, collapsed: new Set(), leftTab: 'elements'
};

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BR', 'LINK', 'META']);
const INLINE_TAGS = new Set(['SPAN', 'A', 'STRONG', 'EM', 'B', 'I', 'BR', 'SMALL', 'U', 'MARK', 'SUP', 'SUB', 'CODE', 'ABBR', 'CITE', 'TIME', 'S']);
const TEXT_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'SPAN', 'A', 'BUTTON', 'LI', 'BLOCKQUOTE', 'LABEL', 'SMALL', 'STRONG', 'EM', 'B', 'I', 'TD', 'TH', 'FIGCAPTION', 'CITE', 'DT', 'DD', 'SUMMARY', 'DIV', 'LEGEND', 'OPTION', 'TIME']);
const NO_CHILDREN = new Set(['IMG', 'INPUT', 'TEXTAREA', 'SELECT', 'HR', 'IFRAME', 'VIDEO', 'svg', 'SVG', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BUTTON', 'A', 'SPAN', 'LABEL']);

/* ---------- Toast & dialogs ---------- */
let toastTimer;
function toast(message, isError = false) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('error', isError);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, isError ? 6000 : 2600);
}

function ask({ title, text = '', fields = [], actions = [{ label: 'OK', value: 'ok', kind: 'primary' }, { label: 'Cancel', value: null, kind: 'ghost' }] }) {
  const dialog = $('#promptDialog');
  $('#promptTitle').textContent = title;
  $('#promptText').textContent = text;
  $('#promptText').hidden = !text;
  $('#promptFields').innerHTML = fields.map(f => `<label>${esc(f.label)}<input name="${esc(f.name)}" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''}></label>`).join('');
  $('#promptActions').innerHTML = actions.map((a, i) => `<button class="btn ${a.kind || 'secondary'}" value="${i}" ${a.value === null ? 'formnovalidate' : ''}>${esc(a.label)}</button>`).join('');
  dialog.showModal();
  $('#promptFields input')?.focus();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      const action = actions[Number(dialog.returnValue)];
      if (!action || action.value === null) return resolve(null);
      const values = {};
      dialog.querySelectorAll('#promptFields input').forEach(i => { values[i.name] = i.value.trim(); });
      resolve({ action: action.value, values });
    }, { once: true });
  });
}
document.querySelectorAll('dialog [data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

/* ---------- Auth ---------- */
async function boot() {
  const { data } = await sb.auth.getSession();
  if (data.session) {
    try { await enter(data.session.user); return; } catch (err) { $('#loginError').textContent = err.message; await sb.auth.signOut(); }
  }
  $('#bootView').hidden = true;
  $('#loginView').hidden = false;
}

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const button = $('#loginButton');
  button.disabled = true;
  $('#loginError').textContent = '';
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email: $('#loginEmail').value.trim(), password: $('#loginPassword').value });
    if (error) throw error;
    await enter(data.user);
  } catch (err) {
    $('#loginError').textContent = err.message || 'Sign in failed.';
    await sb.auth.signOut();
  } finally {
    button.disabled = false;
  }
});

async function enter(user) {
  S.role = await getAdmin(user);
  S.user = user;
  $('#bootView').hidden = true;
  $('#loginView').hidden = true;
  $('#appView').hidden = false;
  renderWidgets();
  try { S.global = { vars: {}, fonts: {}, ...(await loadGlobal()) }; } catch (err) { toast(err.message, true); }
  let custom = [];
  try { custom = await listCustomPages(); } catch (err) { toast(err.message, true); }
  S.pages = [...CORE_PAGES, ...custom];
  renderPageSelect();
  const requested = new URLSearchParams(location.search).get('page');
  openPage(S.pages.find(p => p.key === requested) || S.pages[0]);
  setInterval(autosave, 60000);
  setInterval(lockTick, 30000);
}

/* ---------- Pages ---------- */
function renderPageSelect() {
  const core = S.pages.filter(p => !p.custom);
  const custom = S.pages.filter(p => p.custom);
  $('#pageSelect').innerHTML =
    `<optgroup label="Site pages">${core.map(p => `<option value="${esc(p.key)}">${esc(p.title)}</option>`).join('')}</optgroup>` +
    (custom.length ? `<optgroup label="Custom pages">${custom.map(p => `<option value="${esc(p.key)}">${esc(p.title)}</option>`).join('')}</optgroup>` : '');
  if (S.page) $('#pageSelect').value = S.page.key;
}

$('#pageSelect').addEventListener('change', async e => {
  const next = S.pages.find(p => p.key === e.target.value);
  if (!(await confirmDiscard())) { e.target.value = S.page.key; return; }
  openPage(next);
});

async function confirmDiscard() {
  if (!S.dirty) return true;
  const r = await ask({
    title: 'Unsaved changes', text: 'Save your changes as a draft before leaving this page?',
    actions: [{ label: 'Save draft', value: 'save', kind: 'primary' }, { label: 'Discard', value: 'discard', kind: 'danger' }, { label: 'Cancel', value: null, kind: 'ghost' }]
  });
  if (!r) return false;
  if (r.action === 'save') return saveCurrent();
  return true;
}

function openPage(page) {
  if (S.page && S.user) releaseLock(S.page.key, S.user).catch(() => {});
  S.page = page;
  S.selected = S.hovered = S.editing = null;
  S.dirty = false;
  $('#pageSelect').value = page.key;
  $('#canvasLoading').hidden = false;
  $('#lockBanner').hidden = true;
  history.replaceState(null, '', `?page=${encodeURIComponent(page.key)}`);
  const join = page.url.includes('?') ? '&' : '?';
  S.frame.onload = () => onFrameLoad().catch(err => { console.error(err); toast(err.message, true); });
  S.frame.src = `${page.url}${join}de-edit=1&t=${Date.now()}`;
}

async function onFrameLoad() {
  const doc = S.frame.contentDocument;
  const win = S.frame.contentWindow;
  if (!win.__DE) throw new Error('This page is missing the editor loader script (js/site-builder/loader.js).');
  S.doc = doc;
  S.win = win;
  doc.querySelectorAll('[data-de]').forEach(el => el.removeAttribute('data-de'));
  S.original = serialize();

  let content = null;
  try {
    const { draft, published } = await loadPageData(S.page.key);
    content = draft || published;
    setStatus(draft ? `Draft · ${draft.updated_by_email || ''} · ${new Date(draft.updated_at).toLocaleString()}` : published ? `Published ${new Date(published.published_at).toLocaleString()}` : 'Original code version');
  } catch (err) {
    toast(err.message, true);
    setStatus('Original code version');
  }

  S.styles = content?.styles || {};
  S.meta = content?.meta || {};
  if (content?.html) doc.body.innerHTML = content.html;
  S.meta.bodyDe ||= newId();
  doc.body.setAttribute('data-de', S.meta.bodyDe);
  if (!content?.html && S.page.custom && !doc.body.children.length) insertWidget('section', doc.body, 'inside', { silent: true });

  assignIds(doc.body);
  installCanvas();
  applyCss();
  S.rootVars = readRootVariables(doc);
  S.undo = [snapshot()];
  S.redo = [];
  setDirty(false);
  renderSitePanel();
  renderLayers();
  renderInspector();
  $('#canvasLoading').hidden = true;
  lockTick();
}

function assignIds(root) {
  const visit = el => {
    if (SKIP_TAGS.has(el.tagName)) return;
    if (el !== S.doc.body && !el.hasAttribute('data-de')) el.setAttribute('data-de', newId());
    if (el.tagName.toLowerCase() === 'svg') return;
    for (const child of el.children) visit(child);
  };
  visit(root);
}

function serialize() {
  const clone = S.doc.body.cloneNode(true);
  clone.querySelectorAll('script, #de-overlay').forEach(n => n.remove());
  clone.querySelectorAll('[contenteditable]').forEach(n => n.removeAttribute('contenteditable'));
  clone.querySelectorAll('[data-de-in]').forEach(n => n.removeAttribute('data-de-in'));
  return clone.innerHTML.trim();
}

function currentContent() {
  return { html: serialize(), css: generateCss(S.styles), styles: S.styles, meta: S.meta };
}

function applyCss() {
  const doc = S.doc;
  if (!doc) return;
  const put = (id, css) => {
    let el = doc.getElementById(id);
    if (!el) { el = doc.createElement('style'); el.id = id; doc.head.appendChild(el); }
    el.textContent = css;
  };
  put('de-global-css', generateGlobalCss(S.global));
  put('de-page-css', generateCss(S.styles, { editMode: true }));
}

/* ---------- History ---------- */
function snapshot() {
  return { html: serialize(), styles: JSON.stringify(S.styles), meta: JSON.stringify(S.meta), sel: S.selected?.getAttribute('data-de') || null };
}

function commit() {
  const snap = snapshot();
  const last = S.undo[S.undo.length - 1];
  if (last && last.html === snap.html && last.styles === snap.styles && last.meta === snap.meta) return;
  S.undo.push(snap);
  if (S.undo.length > 150) S.undo.shift();
  S.redo = [];
  setDirty(true);
  renderLayers();
}

function restore(snap) {
  stopEditing(false);
  S.doc.body.innerHTML = snap.html;
  S.styles = JSON.parse(snap.styles);
  S.meta = JSON.parse(snap.meta);
  S.doc.body.setAttribute('data-de', S.meta.bodyDe);
  installOverlay();
  applyCss();
  const el = snap.sel ? S.doc.querySelector(`[data-de="${snap.sel}"]`) : null;
  S.selected = el;
  S.hovered = null;
  setDirty(true);
  renderLayers();
  renderInspector();
}

function undo() {
  if (S.undo.length < 2) return;
  S.redo.push(S.undo.pop());
  restore(S.undo[S.undo.length - 1]);
}
function redo() {
  const snap = S.redo.pop();
  if (!snap) return;
  S.undo.push(snap);
  restore(snap);
}
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);

function setDirty(value) {
  S.dirty = value;
  $('#undoBtn').disabled = S.undo.length < 2;
  $('#redoBtn').disabled = !S.redo.length;
  if (value) setStatus('Unsaved changes', true);
}
function setStatus(text, dirty = false) {
  const el = $('#statusText');
  el.textContent = text;
  el.classList.toggle('dirty', dirty);
}
window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- Canvas: overlay, selection, inline editing ---------- */
const TOOLBAR = [
  ['parent', 'Select parent', '<path d="M12 19V5M5 12l7-7 7 7"/>'],
  ['drag', 'Drag to move', '<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>'],
  ['up', 'Move up', '<path d="m18 15-6-6-6 6"/>'],
  ['down', 'Move down', '<path d="m6 9 6 6 6-6"/>'],
  ['dup', 'Duplicate (Ctrl+D)', '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>'],
  ['del', 'Delete (Del)', '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>']
];

function installCanvas() {
  const doc = S.doc;
  const style = doc.createElement('style');
  style.id = 'de-editor-style';
  style.textContent = `
    #de-overlay{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:system-ui,sans-serif}
    #de-overlay .de-box{position:fixed;display:none;pointer-events:none;border:1px dashed #e0813a}
    #de-overlay .de-sel{border:2px solid #e0813a}
    #de-overlay .de-tag{position:absolute;left:-2px;top:-21px;background:#e0813a;color:#1a0d08;font:600 11px/21px system-ui,sans-serif;padding:0 7px;border-radius:4px 4px 0 0;white-space:nowrap}
    #de-overlay .de-toolbar{position:fixed;display:none;pointer-events:auto;gap:1px;padding:3px;background:#1e1713;border:1px solid #3a2d24;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.35)}
    #de-overlay .de-toolbar button{all:unset;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:5px;color:#f2e8dc;cursor:pointer}
    #de-overlay .de-toolbar button:hover{background:#3a2d24}
    #de-overlay .de-toolbar button[data-act=drag]{cursor:grab}
    #de-overlay .de-toolbar button[data-act=del]:hover{background:#ef6a5a}
    #de-overlay .de-drop{position:fixed;display:none;pointer-events:none;background:#3b9eff;border-radius:2px}
    #de-overlay .de-drop.inside{background:rgba(59,158,255,.12);border:2px dashed #3b9eff}
    [contenteditable=true]{outline:2px solid #3b9eff!important;outline-offset:2px;cursor:text!important}
    [data-de-anim]{opacity:1!important;transform:none!important}
    html.de-dragging,html.de-dragging *{cursor:grabbing!important;user-select:none!important}
    a,button,input,select,label,summary{cursor:default}
    [data-de]:empty:not(img,hr,input,iframe,br,textarea,select,video){min-height:40px;outline:1px dashed rgba(224,129,58,.45);outline-offset:-1px}`;
  doc.head.appendChild(style);
  installOverlay();

  doc.addEventListener('mouseover', e => { if (!S.drag) S.hovered = pick(e.target); }, true);
  doc.addEventListener('mouseleave', () => { S.hovered = null; });
  doc.addEventListener('mousedown', e => {
    if (e.target.closest?.('#de-overlay')) return;
    if (S.editing && S.editing.contains(e.target)) return;
    e.preventDefault();
  }, true);
  doc.addEventListener('click', e => {
    const tool = e.target.closest?.('.de-toolbar button');
    if (tool) { e.preventDefault(); e.stopPropagation(); toolbarAction(tool.dataset.act); return; }
    if (S.editing && S.editing.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    stopEditing();
    select(pick(e.target));
  }, true);
  doc.addEventListener('dblclick', e => {
    const el = pick(e.target);
    if (el && isTextual(el)) { e.preventDefault(); startEditing(el); }
  }, true);
  doc.addEventListener('submit', e => e.preventDefault(), true);
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('paste', e => {
    if (!S.editing) return;
    e.preventDefault();
    doc.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });
  doc.addEventListener('pointerdown', e => {
    const handle = e.target.closest?.('.de-toolbar button[data-act=drag]');
    if (handle && S.selected && S.selected !== doc.body) { e.preventDefault(); beginDrag({ kind: 'move', el: S.selected }, e.clientX, e.clientY, true); }
  }, true);
  doc.addEventListener('pointermove', e => { if (S.drag?.inFrame) dragMove(e.clientX, e.clientY); });
  doc.addEventListener('pointerup', e => { if (S.drag?.inFrame) dragEnd(); });
  tick();
}

function installOverlay() {
  const doc = S.doc;
  doc.getElementById('de-overlay')?.remove();
  const overlay = doc.createElement('div');
  overlay.id = 'de-overlay';
  overlay.innerHTML = `<div class="de-box de-hover"></div><div class="de-box de-sel"><span class="de-tag"></span></div>
    <div class="de-toolbar">${TOOLBAR.map(([act, label, path]) => `<button data-act="${act}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg></button>`).join('')}</div>
    <div class="de-drop"></div>`;
  doc.documentElement.appendChild(overlay);
}

function overlayPart(cls) { return S.doc?.querySelector(`#de-overlay .${cls}`); }

function placeBox(box, el) {
  if (!box) return null;
  if (!el || !el.isConnected) { box.style.display = 'none'; return null; }
  const r = el.getBoundingClientRect();
  Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  return r;
}

function tick() {
  if (S.doc && S.frame.contentDocument === S.doc) {
    placeBox(overlayPart('de-hover'), S.hovered && S.hovered !== S.selected && !S.drag ? S.hovered : null);
    const sel = overlayPart('de-sel');
    const r = placeBox(sel, S.selected);
    const tb = overlayPart('de-toolbar');
    if (tb) {
      if (r && !S.drag && !S.editing) {
        const isBody = S.selected === S.doc.body;
        tb.querySelectorAll('button').forEach(b => { b.style.display = isBody && b.dataset.act !== 'parent' ? 'none' : 'flex'; });
        tb.style.display = isBody ? 'none' : 'flex';
        const w = tb.offsetWidth || 170;
        const vw = S.doc.documentElement.clientWidth;
        tb.style.left = Math.max(4, Math.min(r.right - w, vw - w - 4)) + 'px';
        tb.style.top = (r.top > 40 ? r.top - 36 : Math.max(4, r.top + 4)) + 'px';
      } else tb.style.display = 'none';
      const tag = sel?.querySelector('.de-tag');
      if (tag && S.selected) {
        tag.textContent = nameOf(S.selected);
        tag.style.top = r && r.top < 22 ? '0px' : '-21px';
      }
    }
  }
  requestAnimationFrame(tick);
}

function pick(target) {
  if (!target || target.nodeType !== 1) return null;
  if (target.closest('#de-overlay')) return null;
  let el = target;
  const svg = el.closest('svg');
  if (svg) { el = svg; while (el.parentElement?.closest('svg')) el = el.parentElement.closest('svg'); }
  if (el === S.doc.documentElement || el === S.doc.body) return S.doc.body;
  while (el && !el.hasAttribute('data-de') && el !== S.doc.body) el = el.parentElement;
  return el || S.doc.body;
}

function isTextual(el) {
  if (!TEXT_TAGS.has(el.tagName) || !el.textContent.trim()) return false;
  return Array.from(el.querySelectorAll('*')).every(c => INLINE_TAGS.has(c.tagName) || c.closest('svg'));
}

function select(el, { scroll = false } = {}) {
  S.selected = el;
  if (el && scroll && el !== S.doc.body) {
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > S.win.innerHeight) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  if (el) {
    let p = el.parentElement;
    while (p) { S.collapsed.delete(p.getAttribute('data-de')); p = p.parentElement; }
  }
  renderLayers();
  renderInspector();
}

function startEditing(el) {
  stopEditing();
  S.selected = el;
  S.editing = el;
  S.editingBefore = el.innerHTML;
  el.setAttribute('contenteditable', 'true');
  el.focus();
  el.addEventListener('blur', () => stopEditing(), { once: true });
  renderInspector();
}

function stopEditing(save = true) {
  const el = S.editing;
  if (!el) return;
  S.editing = null;
  el.removeAttribute('contenteditable');
  if (save && el.innerHTML !== S.editingBefore) { commit(); renderInspector(); }
}

/* ---------- Element operations ---------- */
function nameOf(el) {
  if (!el) return '';
  if (el === S.doc.body) return 'Page body';
  const tag = el.tagName.toLowerCase();
  if (el.hasAttribute('data-de-video')) return 'Video';
  if (el.hasAttribute('data-de-html')) return 'Custom HTML';
  const names = { h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', h5: 'Heading 5', h6: 'Heading 6', p: 'Text', img: 'Image', button: 'Button', section: 'Section', header: 'Header', footer: 'Footer', nav: 'Navigation', main: 'Main', ul: 'List', ol: 'List', li: 'List item', blockquote: 'Quote', form: 'Form', input: 'Input', textarea: 'Text area', select: 'Dropdown', label: 'Label', hr: 'Divider', iframe: 'Embed', svg: 'Icon', span: 'Text', article: 'Article', aside: 'Aside', table: 'Table', figure: 'Figure', small: 'Small text', strong: 'Bold text', dialog: 'Popup' };
  if (tag === 'a') return getComputedStyleSafe(el).display.includes('inline-block') || el.className.match(/btn|button/i) ? 'Button' : 'Link';
  return names[tag] || 'Container';
}
function getComputedStyleSafe(el) { try { return S.win.getComputedStyle(el); } catch { return { display: '' }; } }

function hasScriptIds(el) {
  return !!(el.id || el.querySelector('[id]'));
}

function siblingOf(el, dir) {
  let s = dir < 0 ? el.previousElementSibling : el.nextElementSibling;
  while (s && (SKIP_TAGS.has(s.tagName) || s.id === 'de-overlay')) s = dir < 0 ? s.previousElementSibling : s.nextElementSibling;
  return s;
}

async function toolbarAction(act) {
  const el = S.selected;
  if (!el) return;
  if (act === 'parent') { if (el !== S.doc.body) select(pick(el.parentElement)); return; }
  if (el === S.doc.body) return;
  if (act === 'up') { const s = siblingOf(el, -1); if (s) { s.before(el); commit(); } }
  if (act === 'down') { const s = siblingOf(el, 1); if (s) { s.after(el); commit(); } }
  if (act === 'dup') duplicate(el);
  if (act === 'del') await removeElement(el);
}

function duplicate(el) {
  const clone = el.cloneNode(true);
  const all = [clone, ...clone.querySelectorAll('[data-de]')];
  for (const node of all) {
    node.removeAttribute('id');
    const old = node.getAttribute('data-de');
    if (!old) continue;
    const id = newId();
    node.setAttribute('data-de', id);
    if (S.styles[old]) S.styles[id] = structuredClone(S.styles[old]);
  }
  el.after(clone);
  applyCss();
  commit();
  select(clone);
  toast('Duplicated. IDs were removed from the copy so page scripts keep working.');
}

async function removeElement(el) {
  if (hasScriptIds(el)) {
    const r = await ask({
      title: 'This element is used by page scripts',
      text: 'It (or something inside it) has an ID that your JavaScript may rely on. Deleting it could break features on this page. Hiding it is safer.',
      actions: [{ label: 'Hide on all devices', value: 'hide', kind: 'primary' }, { label: 'Delete anyway', value: 'delete', kind: 'danger' }, { label: 'Cancel', value: null, kind: 'ghost' }]
    });
    if (!r) return;
    if (r.action === 'hide') {
      const id = el.getAttribute('data-de');
      (S.styles[id] ||= {}).hide = { desktop: true, tablet: true, mobile: true };
      applyCss(); commit(); renderInspector();
      return;
    }
  }
  const next = pick(siblingOf(el, 1) || siblingOf(el, -1) || el.parentElement);
  el.remove();
  commit();
  select(next);
}

function insertWidget(type, target, position, { silent = false } = {}) {
  const widget = getWidget(type);
  const tpl = S.doc.createElement('template');
  tpl.innerHTML = widget.build(S.page.root || '');
  const node = tpl.content.firstElementChild;
  if (position === 'inside') target.appendChild(node);
  else if (position === 'before') target.before(node);
  else target.after(node);
  assignIds(node);
  for (const el of [node, ...node.querySelectorAll('[data-w]')]) {
    const key = el.getAttribute('data-w');
    if (!key) continue;
    if (widget.styles?.[key]) S.styles[el.getAttribute('data-de')] = structuredClone(widget.styles[key]);
    el.removeAttribute('data-w');
  }
  if (silent) return node;
  applyCss();
  commit();
  select(node, { scroll: true });
  return node;
}

function defaultDropFor() {
  const sel = S.selected;
  if (sel && sel !== S.doc.body) {
    if (!NO_CHILDREN.has(sel.tagName) && !isTextual(sel) && !sel.children.length) return { target: sel, pos: 'inside' };
    return { target: sel, pos: 'after' };
  }
  return { target: S.doc.querySelector('main') || S.doc.body, pos: 'inside' };
}

/* ---------- Drag & drop ---------- */
function beginDrag(info, x, y, inFrame) {
  S.drag = { ...info, inFrame, startX: x, startY: y, active: false, drop: null };
}

function dragMove(x, y, parentEvent) {
  const d = S.drag;
  if (!d) return;
  if (!d.active) {
    if (Math.hypot(x - d.startX, y - d.startY) < 5) return;
    d.active = true;
    S.doc.documentElement.classList.add('de-dragging');
    if (!d.inFrame) {
      $('#canvasShield').hidden = false;
      $('#dragGhost').textContent = getWidget(d.type).label;
      $('#dragGhost').hidden = false;
    }
  }
  let fx = x, fy = y;
  if (!d.inFrame) {
    const ghost = $('#dragGhost');
    ghost.style.left = parentEvent.clientX + 'px';
    ghost.style.top = parentEvent.clientY + 'px';
    const r = S.frame.getBoundingClientRect();
    fx = parentEvent.clientX - r.left;
    fy = parentEvent.clientY - r.top;
    if (fx < 0 || fy < 0 || fx > r.width || fy > r.height) { d.drop = null; showDrop(null); return; }
    autoScroll(fy, r.height);
  } else autoScroll(fy, S.win.innerHeight);
  d.drop = computeDrop(fx, fy, d.kind === 'move' ? d.el : null);
  showDrop(d.drop);
}

function autoScroll(y, height) {
  if (y < 50) S.win.scrollBy(0, -14);
  else if (y > height - 50) S.win.scrollBy(0, 14);
}

function computeDrop(x, y, dragging) {
  const raw = S.doc.elementFromPoint(x, y);
  let el = pick(raw);
  if (!el) return null;
  if (dragging && (el === dragging || dragging.contains(el))) return null;
  if (el === S.doc.body) return { target: S.doc.body, pos: 'inside', rect: null };
  const r = el.getBoundingClientRect();
  const empty = !el.children.length && !el.textContent.trim();
  if (empty && !NO_CHILDREN.has(el.tagName)) return { target: el, pos: 'inside', rect: r };
  const parent = el.parentElement;
  const cs = parent ? S.win.getComputedStyle(parent) : null;
  const horizontal = cs && ((cs.display.includes('flex') && !cs.flexDirection.startsWith('column')) ||
    (cs.display.includes('grid') && cs.gridTemplateColumns.split(' ').length > 1));
  const before = horizontal ? x < r.left + r.width / 2 : y < r.top + r.height / 2;
  return { target: el, pos: before ? 'before' : 'after', horizontal, rect: r };
}

function showDrop(drop) {
  const line = overlayPart('de-drop');
  if (!line) return;
  if (!drop) { line.style.display = 'none'; return; }
  const r = drop.rect || drop.target.getBoundingClientRect();
  line.classList.toggle('inside', drop.pos === 'inside');
  let box;
  if (drop.pos === 'inside') box = { left: r.left, top: r.top, width: r.width, height: Math.max(r.height, 4) };
  else if (drop.horizontal) box = { left: (drop.pos === 'before' ? r.left : r.right) - 2, top: r.top, width: 4, height: r.height };
  else box = { left: r.left, top: (drop.pos === 'before' ? r.top : r.bottom) - 2, width: r.width, height: 4 };
  Object.assign(line.style, { display: 'block', left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' });
}

function dragEnd() {
  const d = S.drag;
  S.drag = null;
  $('#canvasShield').hidden = true;
  $('#dragGhost').hidden = true;
  S.doc?.documentElement.classList.remove('de-dragging');
  showDrop(null);
  if (!d) return;
  if (d.kind === 'new') {
    if (!d.active) { const def = defaultDropFor(); insertWidget(d.type, def.target, def.pos); return; }
    if (d.drop) insertWidget(d.type, d.drop.target, d.drop.pos);
    return;
  }
  if (d.kind === 'move' && d.active && d.drop) {
    const { target, pos } = d.drop;
    if (pos === 'inside') target.appendChild(d.el); else if (pos === 'before') target.before(d.el); else target.after(d.el);
    commit();
    select(d.el);
  }
}

window.addEventListener('pointermove', e => { if (S.drag && !S.drag.inFrame) dragMove(e.clientX, e.clientY, e); });
window.addEventListener('pointerup', () => { if (S.drag) dragEnd(); });

/* ---------- Elements panel ---------- */
function renderWidgets() {
  const groups = [...new Set(WIDGETS.map(w => w.group))];
  $('#widgetList').innerHTML = groups.map(g => `<div class="widget-group"><h3>${g}</h3><div class="widget-grid">
    ${WIDGETS.filter(w => w.group === g).map(w => `<button class="widget" type="button" data-widget="${w.type}">${icon(w.icon || w.type, 22)}<span>${w.label}</span></button>`).join('')}
  </div></div>`).join('');
  $('#widgetList').addEventListener('pointerdown', e => {
    const tile = e.target.closest('[data-widget]');
    if (!tile || !S.doc) return;
    e.preventDefault();
    beginDrag({ kind: 'new', type: tile.dataset.widget }, e.clientX, e.clientY, false);
  });
  $('#widgetList').addEventListener('keydown', e => {
    const tile = e.target.closest('[data-widget]');
    if (tile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const def = defaultDropFor(); insertWidget(tile.dataset.widget, def.target, def.pos); }
  });
}

document.querySelectorAll('[data-left-tab]').forEach(tab => tab.addEventListener('click', () => {
  S.leftTab = tab.dataset.leftTab;
  document.querySelectorAll('[data-left-tab]').forEach(t => { t.classList.toggle('active', t === tab); t.setAttribute('aria-selected', String(t === tab)); });
  document.querySelectorAll('[data-left-panel]').forEach(p => { p.hidden = p.dataset.leftPanel !== S.leftTab; });
  if (S.leftTab === 'layers') renderLayers();
}));

/* ---------- Layers ---------- */
function layerLabel(el) {
  let extra = '';
  if (el.id) extra = '#' + el.id;
  else if (el.classList[0]) extra = '.' + el.classList[0];
  if (isTextual(el)) extra = el.textContent.trim().slice(0, 28);
  return `${esc(nameOf(el))}<small>${esc(extra)}</small>`;
}

function renderLayers() {
  if (S.leftTab !== 'layers' || !S.doc) return;
  const rows = [];
  const visit = (el, depth) => {
    if (SKIP_TAGS.has(el.tagName) || el.id === 'de-overlay' || !el.hasAttribute('data-de')) return;
    const id = el.getAttribute('data-de');
    const kids = el.tagName.toLowerCase() === 'svg' ? [] : Array.from(el.children).filter(c => !SKIP_TAGS.has(c.tagName) && c.hasAttribute('data-de'));
    const collapsed = S.collapsed.has(id) || (depth > 2 && !S.collapsed.has('open:' + id));
    const hide = S.styles[id]?.hide;
    const hidden = hide && hide.desktop && hide.tablet && hide.mobile;
    rows.push(`<div class="layer${el === S.selected ? ' selected' : ''}${hidden ? ' is-hidden' : ''}" role="treeitem" aria-selected="${el === S.selected}" data-layer="${id}" style="padding-left:${depth * 12 + 4}px">
      ${kids.length ? `<button class="layer-toggle" data-toggle="${id}" aria-label="${collapsed ? 'Expand' : 'Collapse'}">${collapsed ? '▸' : '▾'}</button>` : '<span class="layer-toggle"></span>'}
      <span class="layer-name">${layerLabel(el)}</span>
      ${el !== S.doc.body ? `<button class="icon-btn layer-eye" data-eye="${id}" title="${hidden ? 'Show' : 'Hide'} on all devices" aria-label="${hidden ? 'Show' : 'Hide'}">${hidden ? '○' : '●'}</button>` : ''}
    </div>`);
    if (!collapsed) kids.forEach(k => visit(k, depth + 1));
  };
  visit(S.doc.body, 0);
  $('#layerTree').innerHTML = rows.join('');
}

$('#layerTree').addEventListener('click', e => {
  const toggle = e.target.closest('[data-toggle]');
  if (toggle) {
    const id = toggle.dataset.toggle;
    const el = S.doc.querySelector(`[data-de="${id}"]`);
    const depthHidden = toggle.getAttribute('aria-label') === 'Expand';
    if (depthHidden) { S.collapsed.delete(id); S.collapsed.add('open:' + id); } else { S.collapsed.add(id); S.collapsed.delete('open:' + id); }
    renderLayers();
    return;
  }
  const eye = e.target.closest('[data-eye]');
  if (eye) {
    const entry = (S.styles[eye.dataset.eye] ||= {});
    const all = entry.hide && entry.hide.desktop && entry.hide.tablet && entry.hide.mobile;
    entry.hide = all ? {} : { desktop: true, tablet: true, mobile: true };
    applyCss(); commit(); renderInspector();
    return;
  }
  const row = e.target.closest('[data-layer]');
  if (row) select(row.dataset.layer === S.meta.bodyDe ? S.doc.body : S.doc.querySelector(`[data-de="${row.dataset.layer}"]`), { scroll: true });
});

/* ---------- Inspector ---------- */
let inspectorTab = 'content';
const styleEntry = el => (S.styles[el.getAttribute('data-de')] ||= {});
const devBucket = (el, dev = S.device) => (styleEntry(el)[dev] ||= {});

function inheritedValue(el, prop) {
  const e = S.styles[el.getAttribute('data-de')] || {};
  if (S.device === 'mobile') return e.tablet?.[prop] || e.desktop?.[prop] || '';
  if (S.device === 'tablet') return e.desktop?.[prop] || '';
  return '';
}

function setStyle(el, prop, value) {
  const bucket = devBucket(el);
  if (value === '' || value == null) delete bucket[prop]; else bucket[prop] = value;
  applyCss();
}

function renderInspector() {
  const root = $('#inspector');
  const el = S.selected;
  if (!S.doc) { root.innerHTML = ''; return; }
  if (!el || !el.isConnected) { S.selected = null; root.innerHTML = pageSettingsHtml(); return; }

  const crumbs = [];
  let p = el.parentElement;
  while (p && crumbs.length < 4) { if (p.hasAttribute('data-de') || p === S.doc.body) crumbs.unshift(p); p = p.parentElement; }
  const crumbHtml = crumbs.map(c => `<button data-crumb="${c === S.doc.body ? '__body' : c.getAttribute('data-de')}">${esc(nameOf(c))}</button>›`).join('');

  root.innerHTML = `
    <div class="inspector-head">
      <div class="inspector-title"><h2>${esc(nameOf(el))}</h2><span class="tag-chip">&lt;${el.tagName.toLowerCase()}&gt;</span></div>
      <div class="crumbs">${crumbHtml}<span>${esc(nameOf(el))}</span></div>
    </div>
    <div class="tabs" role="tablist">
      ${['content', 'style', 'advanced'].map(t => `<button class="tab${t === inspectorTab ? ' active' : ''}" role="tab" aria-selected="${t === inspectorTab}" data-itab="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
    </div>
    <div class="panel-body" style="padding:0;gap:0">${inspectorTab === 'content' ? contentHtml(el) : inspectorTab === 'style' ? styleHtml(el) : advancedHtml(el)}</div>`;
}

function deviceNote() {
  if (S.device === 'desktop') return '';
  return `<p class="device-note" style="margin:12px 14px 0">Editing ${DEVICES[S.device].label.toLowerCase()} styles. Empty fields inherit from larger screens.</p>`;
}

function contentHtml(el) {
  const out = [];
  const tag = el.tagName;
  if (el === S.doc.body) return `<div class="group-body" style="padding-top:14px"><p class="note">This is the page body. Use the Style tab to change the page background, or select an element on the page.</p></div>`;
  if (el.id) out.push(`<p class="note warn">ID <code>#${esc(el.id)}</code> is used by this page&apos;s code. You can edit its look and text freely; keep the ID so features keep working.</p>`);

  if (/^H[1-6]$|^P$/.test(tag)) {
    out.push(`<label class="field"><span>HTML tag</span><select data-content="tag">${['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div'].map(t => `<option ${t === tag.toLowerCase() ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`);
  }
  if (isTextual(el)) {
    const rich = el.children.length > 0;
    out.push(`<label class="field stack"><span>${rich ? 'Text (contains formatting — HTML)' : 'Text'}</span><textarea class="${rich ? '' : 'prose'}" data-content="${rich ? 'html' : 'text'}" rows="4">${esc(rich ? el.innerHTML : el.textContent)}</textarea></label>`);
    out.push('<p class="note">Tip: double-click text on the page to type directly.</p>');
  }
  if (tag === 'A') {
    out.push(`<label class="field stack"><span>Link URL</span><input data-content="href" value="${esc(el.getAttribute('href') || '')}" placeholder="https:// or page.html"></label>`);
    out.push(`<label class="check"><input type="checkbox" data-content="newtab" ${el.target === '_blank' ? 'checked' : ''}> Open in new tab</label>`);
  }
  if (tag === 'IMG') {
    out.push(`<img class="thumb" src="${esc(el.src)}" alt="">`);
    out.push(`<div class="field stack"><span>Image source</span><div class="with-btn"><input data-content="src" value="${esc(el.getAttribute('src') || '')}"><button class="btn secondary small" data-pick="src" type="button">Library</button></div></div>`);
    out.push(`<label class="field stack"><span>Alt text (describes the image for screen readers)</span><input data-content="alt" value="${esc(el.getAttribute('alt') || '')}"></label>`);
    if (!el.getAttribute('alt')) out.push('<p class="note warn">This image has no alt text. Add a short description so visitors using screen readers know what it shows.</p>');
  }
  const frame = el.hasAttribute('data-de-video') ? el.querySelector('iframe') : tag === 'IFRAME' ? el : null;
  if (frame) out.push(`<label class="field stack"><span>Video / embed URL (YouTube links are converted)</span><input data-content="video" value="${esc(frame.getAttribute('src') || '')}" placeholder="https://www.youtube.com/watch?v=…"></label>`);
  if (el.hasAttribute('data-de-html')) out.push(`<label class="field stack"><span>Custom HTML</span><textarea data-content="html" rows="10">${esc(el.innerHTML)}</textarea></label><p class="note">Scripts inside custom HTML do not run. Use page code for interactive features.</p>`);
  if (tag === 'INPUT' || tag === 'TEXTAREA') out.push(`<label class="field stack"><span>Placeholder</span><input data-content="placeholder" value="${esc(el.getAttribute('placeholder') || '')}"></label>`);
  if (!out.length || (!isTextual(el) && !NO_CHILDREN.has(tag) && !el.hasAttribute('data-de-html'))) {
    out.push(`<p class="note">This ${esc(nameOf(el).toLowerCase())} holds ${el.children.length} item${el.children.length === 1 ? '' : 's'}. Drag elements into it, or use the Style tab to change its layout, spacing and background.</p>`);
  }
  return `<div class="group-body" style="padding-top:14px">${out.join('')}</div>`;
}

function styleHtml(el) {
  const bucket = (S.styles[el.getAttribute('data-de')] || {})[S.device] || {};
  const cs = S.win.getComputedStyle(el);
  const groups = STYLE_GROUPS.map((g, i) => `<details class="group" ${i < 1 || g.controls.some(c => bucket[c.prop]) ? 'open' : ''}><summary>${g.title}</summary><div class="group-body">
    ${g.controls.map(c => controlHtml(c, bucket[c.prop] ?? '', inheritedValue(el, c.prop) || cs[c.prop] || '')).join('')}
  </div></details>`).join('');
  return `${deviceNote()}
    <div class="group-body" style="padding-top:12px;padding-bottom:12px;border-bottom:1px solid var(--line)"><div class="row-actions">
      <button class="btn secondary small" data-styleact="copy" type="button">Copy style</button>
      <button class="btn secondary small" data-styleact="paste" type="button" ${S.copiedStyle ? '' : 'disabled'}>Paste style</button>
      <button class="btn danger small" data-styleact="reset" type="button">Reset ${S.device}</button>
    </div></div>${groups}`;
}

function controlHtml(c, value, placeholder) {
  const dot = value ? '<i class="set-dot" title="Set for this device"></i>' : '';
  const ph = esc(String(placeholder).slice(0, 40));
  const label = `<span>${c.label}${dot}</span>`;
  switch (c.type) {
    case 'color':
      return `<div class="field">${label}<div class="color-field"><input type="color" data-prop="${c.prop}" data-kind="colorpick" value="${toHex(value || placeholder)}" aria-label="${c.label}"><input data-prop="${c.prop}" value="${esc(value)}" placeholder="${ph}" aria-label="${c.label} value"></div></div>`;
    case 'select':
      return `<label class="field">${label}<select data-prop="${c.prop}">${c.options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}${value && !c.options.some(([v]) => v === value) ? `<option value="${esc(value)}" selected>${esc(value)}</option>` : ''}</select></label>`;
    case 'segment':
      return `<div class="field">${label}<div class="segment" role="group" aria-label="${c.label}">${c.options.map(([v, l]) => `<button type="button" data-seg="${c.prop}" data-value="${v}" class="${v === value ? 'on' : ''}" aria-pressed="${v === value}">${l}</button>`).join('')}</div></div>`;
    case 'box': {
      const parts = expandBox(value);
      const phParts = expandBox(placeholder);
      return `<div class="field stack">${label}<div class="box-field" data-box="${c.prop}">${['Top', 'Right', 'Bottom', 'Left'].map((s, i) => `<input data-side="${i}" value="${esc(parts[i] || '')}" placeholder="${esc(phParts[i] || '0')}" aria-label="${c.label} ${s}">`).join('')}<button type="button" class="icon-btn" data-linkbox="${c.prop}" title="Set all sides to the first value" aria-label="Link all sides">⛓</button></div><div class="box-labels"><span>Top</span><span>Right</span><span>Bottom</span><span>Left</span><span></span></div></div>`;
    }
    case 'bgimage': {
      const url = (value.match(/url\(["']?(.*?)["']?\)/) || [])[1] || '';
      return `<div class="field stack">${label}<div class="with-btn"><input data-prop="${c.prop}" data-kind="bg" value="${esc(url)}" placeholder="Image URL"><button class="btn secondary small" data-pick="bg" type="button">Library</button></div></div>`;
    }
    default:
      return `<label class="field">${label}<input data-prop="${c.prop}" value="${esc(value)}" placeholder="${ph}"></label>`;
  }
}

function expandBox(v) {
  const p = String(v || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return ['', '', '', ''];
  if (p.length === 1) return [p[0], p[0], p[0], p[0]];
  if (p.length === 2) return [p[0], p[1], p[0], p[1]];
  if (p.length === 3) return [p[0], p[1], p[2], p[1]];
  return p.slice(0, 4);
}
const unit = v => (/^-?\d*\.?\d+$/.test(v) ? v + 'px' : v);

function advancedHtml(el) {
  if (el === S.doc.body) return `<div class="group-body" style="padding-top:14px">${customCssField(el)}</div>`;
  const entry = S.styles[el.getAttribute('data-de')] || {};
  const anim = el.getAttribute('data-de-anim') || '';
  return `<div class="group-body" style="padding-top:14px">
    <label class="field"><span>CSS ID</span><input data-adv="id" value="${esc(el.id)}"></label>
    ${el.id ? '<p class="note warn">Changing this ID can break the page&apos;s JavaScript.</p>' : ''}
    <label class="field"><span>CSS classes</span><input data-adv="class" value="${esc(el.getAttribute('class') || '')}"></label>
    <label class="field"><span>Entrance animation</span><select data-adv="anim">${[['', 'None'], ['fade', 'Fade in'], ['fade-up', 'Fade up'], ['fade-down', 'Fade down'], ['fade-left', 'Slide from right'], ['fade-right', 'Slide from left'], ['zoom-in', 'Zoom in']].map(([v, l]) => `<option value="${v}" ${v === anim ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="field stack"><span>Visibility</span>
      ${['desktop', 'tablet', 'mobile'].map(d => `<label class="check"><input type="checkbox" data-hide="${d}" ${entry.hide?.[d] ? 'checked' : ''}> Hide on ${d}</label>`).join('')}
    </div>
    ${customCssField(el)}
    <label class="field stack"><span>Inner HTML (advanced)</span><textarea data-adv="html" rows="8">${esc(cleanInner(el))}</textarea></label>
  </div>`;
}

function customCssField(el) {
  const entry = S.styles[el.getAttribute('data-de')] || {};
  return `<label class="field stack"><span>Custom CSS (declarations, e.g. <code>filter: grayscale(1);</code>)</span><textarea data-adv="css" rows="4">${esc(entry.custom || '')}</textarea></label>`;
}

function cleanInner(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('[contenteditable]').forEach(n => n.removeAttribute('contenteditable'));
  return c.innerHTML;
}

function pageSettingsHtml() {
  const custom = S.page?.custom;
  return `<div class="empty-state">
    <h2>Page settings</h2>
    <p class="muted" style="margin:0">Click any element on the page to edit it. These settings apply to <strong>${esc(S.page?.title || '')}</strong>.</p>
    <label>Browser tab title<input data-meta="title" value="${esc(S.meta.title || '')}" placeholder="${esc(S.doc?.title || '')}"></label>
    <label>Search description<textarea class="prose" data-meta="description" rows="3" placeholder="Shown by Google under the page title">${esc(S.meta.description || '')}</textarea></label>
    <div class="site-section"><h3>Restore</h3>
      <button class="btn secondary block" data-pageact="original" type="button">Load original code version</button>
      <p class="note">Loads the page exactly as it is in your HTML files into the editor. Publish afterwards to make it live.</p>
      <button class="btn danger block" data-pageact="detach" type="button">${custom ? 'Delete this custom page' : 'Remove all visual edits'}</button>
      <p class="note">${custom ? 'Permanently removes this page and its drafts.' : 'Deletes the published and draft versions so the live site uses your code files directly again.'}</p>
    </div>
    <div class="site-section"><h3>Shortcuts</h3>
      <p class="note">Ctrl/Cmd + Z undo · Ctrl/Cmd + Shift + Z redo · Ctrl/Cmd + S save · Ctrl/Cmd + D duplicate · Delete removes · Esc deselects</p>
    </div>
  </div>`;
}

/* Inspector events */
const inspector = $('#inspector');

inspector.addEventListener('click', async e => {
  const t = e.target;
  const tab = t.closest('[data-itab]');
  if (tab) { inspectorTab = tab.dataset.itab; renderInspector(); return; }
  const crumb = t.closest('[data-crumb]');
  if (crumb) { select(crumb.dataset.crumb === '__body' ? S.doc.body : S.doc.querySelector(`[data-de="${crumb.dataset.crumb}"]`), { scroll: true }); return; }
  const el = S.selected;
  const seg = t.closest('[data-seg]');
  if (seg && el) {
    const current = devBucket(el)[seg.dataset.seg];
    setStyle(el, seg.dataset.seg, current === seg.dataset.value ? '' : seg.dataset.value);
    commit(); renderInspector(); return;
  }
  const link = t.closest('[data-linkbox]');
  if (link && el) {
    const inputs = link.parentElement.querySelectorAll('input');
    const first = inputs[0].value.trim();
    inputs.forEach(i => { i.value = first; });
    setStyle(el, link.dataset.linkbox, first ? unit(first) : '');
    commit(); renderInspector(); return;
  }
  const pickBtn = t.closest('[data-pick]');
  if (pickBtn && el) {
    const url = await openMedia();
    if (!url) return;
    if (pickBtn.dataset.pick === 'src') { el.setAttribute('src', url); el.removeAttribute('srcset'); }
    else setStyle(el, 'backgroundImage', `url("${url}")`);
    commit(); renderInspector(); return;
  }
  const sa = t.closest('[data-styleact]');
  if (sa && el) {
    const entry = styleEntry(el);
    if (sa.dataset.styleact === 'copy') { S.copiedStyle = structuredClone(entry); toast('Style copied'); renderInspector(); }
    if (sa.dataset.styleact === 'paste' && S.copiedStyle) { S.styles[el.getAttribute('data-de')] = structuredClone(S.copiedStyle); applyCss(); commit(); renderInspector(); }
    if (sa.dataset.styleact === 'reset') { delete entry[S.device]; applyCss(); commit(); renderInspector(); }
    return;
  }
  const pa = t.closest('[data-pageact]');
  if (pa) pageAction(pa.dataset.pageact);
});

function readControl(input) {
  const prop = input.dataset.prop;
  if (input.dataset.kind === 'bg') return input.value.trim() ? `url("${input.value.trim().replace(/"/g, '')}")` : '';
  const c = STYLE_GROUPS.flatMap(g => g.controls).find(x => x.prop === prop);
  const v = input.value.trim();
  return c?.type === 'unit' ? unit(v) : v;
}

function onInspectorInput(e, final) {
  const t = e.target;
  const el = S.selected;
  if (t.dataset.meta) { S.meta[t.dataset.meta] = t.value; if (final) commit(); return; }
  if (!el) return;
  if (t.dataset.prop) {
    setStyle(el, t.dataset.prop, readControl(t));
    if (t.dataset.kind === 'colorpick') { const txt = t.nextElementSibling; if (txt) txt.value = t.value; }
    if (final) { commit(); if (t.tagName === 'SELECT' || t.dataset.kind === 'colorpick') renderInspector(); }
    return;
  }
  if (t.dataset.side) {
    const box = t.closest('[data-box]');
    const vals = Array.from(box.querySelectorAll('input')).map(i => unit(i.value.trim()) || '0px');
    const any = Array.from(box.querySelectorAll('input')).some(i => i.value.trim());
    setStyle(el, box.dataset.box, any ? vals.join(' ') : '');
    if (final) commit();
    return;
  }
  if (t.dataset.content) { applyContent(el, t.dataset.content, t, final); return; }
  if (t.dataset.adv && final) { applyAdvanced(el, t.dataset.adv, t.value); return; }
  if (t.dataset.adv === 'css') { styleEntry(el).custom = t.value; applyCss(); }
  if (t.dataset.hide && final) {
    const entry = styleEntry(el);
    entry.hide = { ...(entry.hide || {}), [t.dataset.hide]: t.checked };
    applyCss(); commit();
  }
}
inspector.addEventListener('input', e => onInspectorInput(e, false));
inspector.addEventListener('change', e => onInspectorInput(e, true));

function toEmbed(url) {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return url;
}

function applyContent(el, kind, input, final) {
  if (kind === 'text') el.textContent = input.value;
  if (kind === 'html') { el.innerHTML = input.value; if (final) assignIds(el); }
  if (kind === 'href') el.setAttribute('href', input.value);
  if (kind === 'alt') el.setAttribute('alt', input.value);
  if (kind === 'placeholder') el.setAttribute('placeholder', input.value);
  if (kind === 'src' && final) { el.setAttribute('src', input.value); el.removeAttribute('srcset'); }
  if (kind === 'newtab') { if (input.checked) { el.target = '_blank'; el.rel = 'noopener noreferrer'; } else { el.removeAttribute('target'); el.removeAttribute('rel'); } }
  if (kind === 'video' && final) {
    const frame = el.tagName === 'IFRAME' ? el : el.querySelector('iframe');
    const v = toEmbed(input.value.trim());
    if (/^https:\/\//.test(v)) frame.setAttribute('src', v); else toast('Use a full https:// link.', true);
  }
  if (kind === 'tag' && final) {
    const next = S.doc.createElement(input.value);
    for (const a of el.attributes) next.setAttribute(a.name, a.value);
    next.innerHTML = el.innerHTML;
    el.replaceWith(next);
    S.selected = next;
  }
  if (final) { commit(); renderInspector(); }
}

function applyAdvanced(el, kind, value) {
  if (kind === 'id') { if (value) el.id = value.replace(/\s+/g, '-'); else el.removeAttribute('id'); }
  if (kind === 'class') { if (value.trim()) el.setAttribute('class', value.trim()); else el.removeAttribute('class'); }
  if (kind === 'anim') { if (value) el.setAttribute('data-de-anim', value); else el.removeAttribute('data-de-anim'); }
  if (kind === 'css') { styleEntry(el).custom = value; applyCss(); }
  if (kind === 'html') { el.innerHTML = value; assignIds(el); }
  commit();
  renderInspector();
}

async function pageAction(action) {
  if (action === 'original') {
    const r = await ask({ title: 'Load the original code version?', text: 'Your current edits will be replaced in the editor. You can undo this, and nothing goes live until you publish.', actions: [{ label: 'Load original', value: 'ok', kind: 'primary' }, { label: 'Cancel', value: null, kind: 'ghost' }] });
    if (!r) return;
    restore({ html: S.original, styles: '{}', meta: JSON.stringify({ bodyDe: S.meta.bodyDe }), sel: null });
    assignIds(S.doc.body);
    commit();
    toast('Original version loaded. Publish to make it live.');
  }
  if (action === 'detach') {
    const custom = S.page.custom;
    const r = await ask({
      title: custom ? 'Delete this page?' : 'Remove all visual edits?',
      text: custom ? 'The page will stop working on the live site. This cannot be undone.' : 'The live site will use your HTML files directly again. Your published versions stay in History.',
      actions: [{ label: custom ? 'Delete page' : 'Remove edits', value: 'ok', kind: 'danger' }, { label: 'Cancel', value: null, kind: 'ghost' }]
    });
    if (!r) return;
    try {
      await unpublishToCode(S.page);
      S.dirty = false;
      if (custom) { S.pages = S.pages.filter(p => p.key !== S.page.key); renderPageSelect(); openPage(S.pages[0]); }
      else openPage(S.page);
      toast(custom ? 'Page deleted.' : 'Visual edits removed. The live site now uses your code.');
    } catch (err) { toast(err.message, true); }
  }
}

/* ---------- Site styles ---------- */
function renderSitePanel() {
  const colors = Object.entries(S.rootVars).filter(([, v]) => isColor(v));
  const fonts = S.global.fonts || {};
  const fontSelect = key => `<select data-gfont="${key}">${FONT_OPTIONS.map(([v, l]) => `<option value="${esc(v)}" ${v === (fonts[key] || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  $('#sitePanel').innerHTML = `
    <div class="site-section"><h3>Fonts (whole site)</h3>
      <label class="field"><span>Headings</span>${fontSelect('heading')}</label>
      <label class="field"><span>Body text</span>${fontSelect('body')}</label>
    </div>
    <div class="site-section"><h3>Brand colours (whole site)</h3>
      ${colors.length ? colors.map(([name, val]) => {
        const v = S.global.vars?.[name] || '';
        return `<div class="field"><span class="var-name" title="${esc(name)}">${esc(name.replace(/^--/, ''))}${v ? '<i class="set-dot"></i>' : ''}</span><div class="color-field"><input type="color" data-gvar="${esc(name)}" value="${toHex(v || val)}" aria-label="${esc(name)}"><input data-gvartext="${esc(name)}" value="${esc(v)}" placeholder="${esc(val)}" aria-label="${esc(name)} value"></div></div>`;
      }).join('') : '<p class="note">No colour variables were found in this page&apos;s stylesheets.</p>'}
    </div>
    <button class="btn primary block" id="saveGlobalBtn" type="button">Apply to live site</button>
    <p class="note">Site styles affect every page and go live as soon as you apply them.</p>`;
}

$('#sitePanel').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.gvar) { S.global.vars = { ...S.global.vars, [t.dataset.gvar]: t.value }; t.nextElementSibling.value = t.value; }
  if (t.dataset.gvartext !== undefined) { const vars = { ...S.global.vars }; if (t.value.trim()) vars[t.dataset.gvartext] = t.value.trim(); else delete vars[t.dataset.gvartext]; S.global.vars = vars; }
  if (t.dataset.gfont) S.global.fonts = { ...S.global.fonts, [t.dataset.gfont]: t.value };
  applyCss();
});
$('#sitePanel').addEventListener('click', async e => {
  if (e.target.id !== 'saveGlobalBtn') return;
  const r = await ask({ title: 'Apply site styles to the live site?', text: 'These fonts and colours change every page immediately.', actions: [{ label: 'Apply now', value: 'ok', kind: 'primary' }, { label: 'Cancel', value: null, kind: 'ghost' }] });
  if (!r) return;
  try { await saveGlobal(S.global.vars, S.global.fonts, generateGlobalCss(S.global), S.user); toast('Site styles are live.'); renderSitePanel(); }
  catch (err) { toast(err.message, true); }
});

/* ---------- Device switch ---------- */
document.querySelectorAll('[data-device]').forEach(btn => btn.addEventListener('click', () => {
  S.device = btn.dataset.device;
  document.querySelectorAll('[data-device]').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
  const w = DEVICES[S.device].width;
  $('#canvasFrame').style.width = w ? `${w}px` : '100%';
  $('#canvasFrame').style.flex = w ? 'none' : '';
  renderInspector();
}));

/* ---------- Save / publish / preview ---------- */
async function saveCurrent({ quiet = false } = {}) {
  stopEditing();
  try {
    await saveDraft(S.page, currentContent(), S.user);
    S.dirty = false;
    setStatus(`Draft saved ${new Date().toLocaleTimeString()}`);
    if (!quiet) toast('Draft saved. Visitors still see the published version.');
    return true;
  } catch (err) { toast(err.message, true); return false; }
}

async function autosave() {
  if (S.dirty && !S.editing && !S.drag && S.page) { if (await saveCurrent({ quiet: true })) setStatus(`Autosaved ${new Date().toLocaleTimeString()}`); }
}

$('#saveBtn').addEventListener('click', () => saveCurrent());
$('#previewBtn').addEventListener('click', async () => {
  if (!(await saveCurrent({ quiet: true }))) return;
  const join = S.page.url.includes('?') ? '&' : '?';
  window.open(`${S.page.url}${join}de-preview=1`, '_blank', 'noopener');
});
$('#publishBtn').addEventListener('click', async () => {
  stopEditing();
  const r = await ask({ title: `Publish “${S.page.title}”?`, text: 'Visitors will see this version of the page right away. Previous versions stay in History.', fields: [{ name: 'note', label: 'What changed? (optional)', placeholder: 'e.g. Updated hero text' }], actions: [{ label: 'Publish', value: 'ok', kind: 'primary' }, { label: 'Cancel', value: null, kind: 'ghost' }] });
  if (!r) return;
  const btn = $('#publishBtn');
  btn.disabled = true;
  try {
    await publish(S.page, currentContent(), S.user, r.values.note);
    S.dirty = false;
    setStatus(`Published ${new Date().toLocaleTimeString()}`);
    toast('Published. The live page is updated.');
  } catch (err) { toast(err.message, true); }
  finally { btn.disabled = false; }
});

$('#historyBtn').addEventListener('click', async () => {
  const dialog = $('#historyDialog');
  const list = $('#historyList');
  list.innerHTML = '<li><span>Loading…</span></li>';
  dialog.showModal();
  try {
    const rows = await listRevisions(S.page.key);
    list.innerHTML = rows.length ? rows.map(r => `<li><div><strong>${esc(r.note || 'Published')}</strong><span>${new Date(r.created_at).toLocaleString()} · ${esc(r.created_by_email || '')}</span></div><button class="btn secondary small" data-rev="${r.id}" type="button">Restore</button></li>`).join('') : '<li><span>No published versions yet.</span></li>';
  } catch (err) { list.innerHTML = `<li><span>${esc(err.message)}</span></li>`; }
});
$('#historyList').addEventListener('click', async e => {
  const btn = e.target.closest('[data-rev]');
  if (!btn) return;
  try {
    const rev = await getRevision(btn.dataset.rev);
    $('#historyDialog').close();
    restore({ html: rev.html || S.original, styles: JSON.stringify(rev.styles || {}), meta: JSON.stringify({ ...(rev.meta || {}), bodyDe: rev.meta?.bodyDe || S.meta.bodyDe }), sel: null });
    assignIds(S.doc.body);
    commit();
    toast('Version loaded into the editor. Publish to make it live.');
  } catch (err) { toast(err.message, true); }
});

/* ---------- New custom page ---------- */
$('#newPageBtn').addEventListener('click', async () => {
  const r = await ask({ title: 'Create a new page', text: 'The page will be available at p.html?slug=your-slug once you publish it.', fields: [{ name: 'title', label: 'Page name', placeholder: 'About us', required: true }, { name: 'slug', label: 'Address (slug)', placeholder: 'about-us' }], actions: [{ label: 'Create page', value: 'ok', kind: 'primary' }, { label: 'Cancel', value: null, kind: 'ghost' }] });
  if (!r || !r.values.title) return;
  const slug = (r.values.slug || r.values.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  if (!slug) return toast('Enter a valid page address.', true);
  const key = 'custom:' + slug;
  if (S.pages.some(p => p.key === key)) return toast('A page with that address already exists.', true);
  if (!(await confirmDiscard())) return;
  const page = { key, title: r.values.title, url: `../p.html?slug=${slug}`, root: '', custom: true };
  S.pages.push(page);
  renderPageSelect();
  openPage(page);
});

/* ---------- Media library ---------- */
let mediaResolve = null;
async function openMedia() {
  const dialog = $('#mediaDialog');
  $('#mediaUrl').value = '';
  $('#mediaStatus').textContent = 'Loading images…';
  $('#mediaGrid').innerHTML = '';
  dialog.showModal();
  refreshMedia();
  return new Promise(resolve => {
    mediaResolve = resolve;
    dialog.addEventListener('close', () => { if (mediaResolve) { mediaResolve(null); mediaResolve = null; } }, { once: true });
  });
}
async function refreshMedia() {
  try {
    const files = await listMedia();
    $('#mediaStatus').textContent = files.length ? `${files.length} image${files.length === 1 ? '' : 's'}` : 'No images yet. Upload one to get started.';
    $('#mediaGrid').innerHTML = files.map(f => `<button class="media-item" type="button" data-media="${esc(f.url)}" title="${esc(f.name)}"><img src="${esc(f.url)}" alt="${esc(f.name)}" loading="lazy"></button>`).join('');
  } catch (err) { $('#mediaStatus').textContent = err.message; }
}
function chooseMedia(url) {
  const resolve = mediaResolve;
  mediaResolve = null;
  $('#mediaDialog').close();
  resolve?.(url);
}
$('#mediaGrid').addEventListener('click', e => { const b = e.target.closest('[data-media]'); if (b) chooseMedia(b.dataset.media); });
$('#mediaUseUrl').addEventListener('click', () => {
  const url = $('#mediaUrl').value.trim();
  if (!/^https:\/\//.test(url)) return toast('Paste a full https:// image link.', true);
  chooseMedia(url);
});
$('#mediaUpload').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  $('#mediaStatus').textContent = 'Uploading…';
  try { const url = await uploadMedia(file); chooseMedia(url); toast('Image uploaded.'); }
  catch (err) { $('#mediaStatus').textContent = err.message; }
});

/* ---------- Locks ---------- */
async function lockTick() {
  if (!S.page || !S.user) return;
  try {
    const other = await heartbeat(S.page.key, S.user);
    $('#lockBanner').hidden = !other;
    if (other) $('#lockBanner').textContent = `${other.user_email || 'Another admin'} is editing this page right now. Coordinate before publishing so you don’t overwrite each other’s changes.`;
  } catch { /* lock table optional */ }
}
window.addEventListener('pagehide', () => { if (S.page && S.user) releaseLock(S.page.key, S.user); });

/* ---------- Keyboard ---------- */
function onKey(e) {
  const t = e.target;
  const inField = t.closest?.('input, textarea, select, [contenteditable=true]');
  const k = e.key.toLowerCase();
  if (isMod(e) && k === 's') { e.preventDefault(); saveCurrent(); return; }
  if (S.editing && k === 'escape') { e.preventDefault(); stopEditing(); return; }
  if (inField) return;
  if (isMod(e) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (isMod(e) && k === 'y') { e.preventDefault(); redo(); return; }
  if (!S.selected || S.selected === S.doc?.body) { if (k === 'escape') select(null); return; }
  if (isMod(e) && k === 'd') { e.preventDefault(); duplicate(S.selected); return; }
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeElement(S.selected); return; }
  if (k === 'escape') select(null);
  if (k === 'enter' && isTextual(S.selected)) { e.preventDefault(); startEditing(S.selected); }
}
document.addEventListener('keydown', onKey);

boot();
