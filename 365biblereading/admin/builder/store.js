/* Supabase reads and writes for the visual editor. Row Level Security on every
   table limits writes to accounts in public.daily_word_admins. */
import { SUPABASE_URL, SUPABASE_KEY } from '../../js/config.js';

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

export const MEDIA_BUCKET = 'daily-word-site-assets';
export const MEDIA_FOLDER = 'media';

export const CORE_PAGES = [
  { key: 'home', title: 'Homepage', url: '../index.html', root: '' },
  { key: 'dashboard', title: 'Member dashboard', url: '../pages/dashboard.html', root: '../' },
  { key: 'attendance', title: 'Attendance', url: '../pages/attendance.html', root: '../' },
  { key: 'login', title: 'Log in', url: '../auth/login.html', root: '../' },
  { key: 'register', title: 'Create account', url: '../auth/register.html', root: '../' },
  { key: 'verify', title: 'Email verification', url: '../auth/verify.html', root: '../' }
];

const fail = (error, fallback) => {
  if (!error) return;
  const missing = /relation .* does not exist|Could not find the table/i.test(error.message || '');
  throw new Error(missing
    ? 'The editor tables are missing. Run admin/site-builder-setup.sql in the Supabase SQL Editor first.'
    : (error.message || fallback));
};

export async function getAdmin(user) {
  const { data, error } = await sb.from('daily_word_admins').select('role,active').eq('user_id', user.id).maybeSingle();
  fail(error, 'Unable to verify administrator access.');
  if (!data || !data.active) throw new Error('This account is not an authorised administrator.');
  return data.role;
}

export async function listCustomPages() {
  const [pub, drafts] = await Promise.all([
    sb.from('site_pages').select('page_key,title,url').eq('is_custom', true),
    sb.from('site_page_drafts').select('page_key,title,url').eq('is_custom', true)
  ]);
  fail(pub.error); fail(drafts.error);
  const byKey = new Map();
  for (const row of [...(pub.data || []), ...(drafts.data || [])]) byKey.set(row.page_key, row);
  return [...byKey.values()].map(r => ({ key: r.page_key, title: r.title || r.page_key, url: '../' + (r.url || ''), root: '', custom: true }));
}

export async function loadPageData(key) {
  const [draft, published] = await Promise.all([
    sb.from('site_page_drafts').select('html,styles,meta,updated_at,updated_by_email').eq('page_key', key).maybeSingle(),
    sb.from('site_pages').select('html,styles,meta,published_at').eq('page_key', key).maybeSingle()
  ]);
  fail(draft.error); fail(published.error);
  return { draft: draft.data, published: published.data };
}

function rowFor(page, content, user) {
  return {
    page_key: page.key,
    title: page.title,
    url: page.custom ? page.url.replace(/^\.\.\//, '') : null,
    is_custom: !!page.custom,
    html: content.html,
    css: content.css,
    styles: content.styles,
    meta: content.meta
  };
}

export async function saveDraft(page, content, user) {
  const row = { ...rowFor(page, content, user), updated_at: new Date().toISOString(), updated_by: user.id, updated_by_email: user.email };
  const { error } = await sb.from('site_page_drafts').upsert(row);
  fail(error, 'Unable to save the draft.');
}

export async function publish(page, content, user, note) {
  await saveDraft(page, content, user);
  const row = { ...rowFor(page, content, user), published_at: new Date().toISOString(), published_by: user.id };
  const { error } = await sb.from('site_pages').upsert(row);
  fail(error, 'Unable to publish.');
  const rev = await sb.from('site_page_revisions').insert({
    page_key: page.key, html: content.html, css: content.css, styles: content.styles, meta: content.meta,
    note: note || null, created_by: user.id, created_by_email: user.email
  });
  fail(rev.error, 'Published, but the revision could not be recorded.');
}

export async function unpublishToCode(page) {
  const [a, b] = await Promise.all([
    sb.from('site_pages').delete().eq('page_key', page.key),
    sb.from('site_page_drafts').delete().eq('page_key', page.key)
  ]);
  fail(a.error); fail(b.error);
}

export async function listRevisions(key) {
  const { data, error } = await sb.from('site_page_revisions')
    .select('id,note,created_at,created_by_email').eq('page_key', key).order('created_at', { ascending: false }).limit(50);
  fail(error);
  return data || [];
}

export async function getRevision(id) {
  const { data, error } = await sb.from('site_page_revisions').select('html,styles,meta').eq('id', id).single();
  fail(error);
  return data;
}

export async function loadGlobal() {
  const { data, error } = await sb.from('site_global').select('vars,fonts').eq('id', 1).maybeSingle();
  fail(error);
  return data || { vars: {}, fonts: {} };
}

export async function saveGlobal(vars, fonts, css, user) {
  const { error } = await sb.from('site_global').upsert({ id: 1, vars, fonts, css, updated_at: new Date().toISOString(), updated_by: user.id });
  fail(error, 'Unable to save site styles.');
}

/* Editing lock: warns when another admin has the same page open. */
export async function heartbeat(key, user) {
  const { data } = await sb.from('site_page_locks').select('user_id,user_email,heartbeat_at').eq('page_key', key).maybeSingle();
  const other = data && data.user_id !== user.id && Date.now() - Date.parse(data.heartbeat_at) < 90000 ? data : null;
  if (!other) await sb.from('site_page_locks').upsert({ page_key: key, user_id: user.id, user_email: user.email, heartbeat_at: new Date().toISOString() });
  return other;
}

export async function releaseLock(key, user) {
  await sb.from('site_page_locks').delete().eq('page_key', key).eq('user_id', user.id);
}

export async function listMedia() {
  const { data, error } = await sb.storage.from(MEDIA_BUCKET).list(MEDIA_FOLDER, { limit: 200, sortBy: { column: 'created_at', order: 'desc' } });
  fail(error, 'Unable to load the media library.');
  return (data || []).filter(f => f.name && !f.name.startsWith('.')).map(f => ({
    name: f.name,
    url: sb.storage.from(MEDIA_BUCKET).getPublicUrl(`${MEDIA_FOLDER}/${f.name}`).data.publicUrl
  }));
}

export async function uploadMedia(file) {
  if (!/^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(file.type)) throw new Error('Choose a JPG, PNG, WEBP, GIF or SVG image.');
  if (file.size > 8 * 1024 * 1024) throw new Error('Images must be 8 MB or smaller.');
  const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');
  const path = `${MEDIA_FOLDER}/${Date.now()}-${safe}`;
  const { error } = await sb.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  fail(error, 'Upload failed.');
  return sb.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}
