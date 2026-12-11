import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';

const $ = id => document.getElementById(id);
let currentUser = null;
let currentAvatarUrl = '';
let selectedPhoto = null;

function setMessage(message, type = '') {
  const el = $('profileMessage');
  if (!el) return;
  el.textContent = message;
  el.className = 'profile-message' + (type ? ' ' + type : '');
}

function paintAvatar(url) {
  const box = $('profileAvatar');
  if (!box) return;
  currentAvatarUrl = url || '';
  box.innerHTML = url
    ? '<img src="' + String(url).replace(/"/g, '&quot;') + '" alt="Your profile picture">'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
}

function applyTheme() {
  const theme = localStorage.getItem('dw-theme') || 'light';
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('[data-theme-logo]').forEach(img => {
    img.src = theme === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
  });
  $('themeToggle')?.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  $('themeToggle')?.setAttribute('aria-pressed', String(theme === 'dark'));
}
function setupShell() {
  applyTheme();
  $('themeToggle')?.addEventListener('click', () => {
    localStorage.setItem('dw-theme', (localStorage.getItem('dw-theme') || 'light') === 'dark' ? 'light' : 'dark');
    applyTheme();
  });
  const menu = $('quickActionsMenu'), backdrop = $('quickActionsBackdrop'), toggle = $('quickActionsToggle');
  const close = () => {
    menu?.classList.remove('is-open');
    if (backdrop) backdrop.hidden = true;
    toggle?.setAttribute('aria-expanded', 'false');
    menu?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('quick-actions-open');
  };
  toggle?.addEventListener('click', () => {
    const open = !menu?.classList.contains('is-open');
    menu?.classList.toggle('is-open', open);
    if (backdrop) backdrop.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    menu?.setAttribute('aria-hidden', String(!open));
    document.body.classList.toggle('quick-actions-open', open);
  });
  $('quickActionsClose')?.addEventListener('click', close);
  backdrop?.addEventListener('click', close);
  menu?.querySelectorAll('a').forEach(a => a.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  $('topLogoutButton')?.addEventListener('click', async () => {
    const button = $('topLogoutButton');
    button.disabled = true;
    button.textContent = 'Logging out...';
    try {
      const sb = await getSupabase();
      const { error } = await sb.auth.signOut();
      if (error) throw error;
      location.replace('../index.html');
    } catch (error) {
      toast(friendlyAuthError(error));
      button.disabled = false;
      button.textContent = 'Log out';
    }
  });
}

async function loadProfile() {
  const sb = await getSupabase();
  const { data: authData, error: authError } = await sb.auth.getUser();
  if (authError) throw authError;
  currentUser = authData.user;
  if (!currentUser) {
    location.replace('../auth/login.html');
    return;
  }
  $('profileEmail').value = currentUser.email || '';
  const { data, error } = await sb.from('profiles')
    .select('first_name,last_name,full_name,username,avatar_url')
    .eq('id', currentUser.id)
    .maybeSingle();
  if (error) throw error;

  const meta = currentUser.user_metadata || {};
  const firstName = data?.first_name || meta.first_name || (data?.full_name || meta.full_name || '').split(' ')[0] || '';
  const lastName = data?.last_name || meta.last_name || (data?.full_name || meta.full_name || '').split(' ').slice(1).join(' ') || '';
  $('profileFirstName').value = firstName;
  $('profileLastName').value = lastName;
  $('profileUsername').value = data?.username || meta.username || '';
  paintAvatar(data?.avatar_url || meta.avatar_url || '');
}

async function saveProfile(event) {
  event.preventDefault();
  const button = $('saveProfileButton');
  const firstName = $('profileFirstName').value.trim();
  const lastName = $('profileLastName').value.trim();
  const username = $('profileUsername').value.trim();
  if (!firstName || !lastName || username.length < 3 || username.length > 30 || !/^[A-Za-z0-9._@-]+$/.test(username)) {
    setMessage('Enter your first name, last name and a valid username (3–30 characters).', 'error');
    return;
  }
  button.disabled = true;
  button.textContent = 'Saving...';
  setMessage('');
  try {
    const sb = await getSupabase();
    let avatarUrl = currentAvatarUrl;
    if (selectedPhoto) {
      const ext = selectedPhoto.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = currentUser.id + '/profile-' + Date.now() + '.' + ext;
      const { error: uploadError } = await sb.storage.from('profile-pictures').upload(path, selectedPhoto, {
        cacheControl: '3600', upsert: true, contentType: selectedPhoto.type
      });
      if (uploadError) throw uploadError;
      const { data: publicData } = sb.storage.from('profile-pictures').getPublicUrl(path);
      avatarUrl = publicData.publicUrl;
    }
    const payload = {
      id: currentUser.id,
      first_name: firstName,
      last_name: lastName,
      full_name: firstName + ' ' + lastName,
      username,
      updated_at: new Date().toISOString()
    };
    if (avatarUrl) payload.avatar_url = avatarUrl;
    const { error } = await sb.from('profiles').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
    currentAvatarUrl = avatarUrl;
    selectedPhoto = null;
    $('profilePicture').value = '';
    setMessage('Your profile has been updated.', 'success');
    toast('Profile saved successfully.');
  } catch (error) {
    console.error('Save profile:', error);
    setMessage(friendlyAuthError(error), 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Save changes';
  }
}

function setupPhotoPicker() {
  const picker = $('profilePicture');
  const avatar = $('profileAvatar');
  avatar?.addEventListener('click', () => picker?.click());
  avatar?.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      picker?.click();
    }
  });
  picker?.addEventListener('change', event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage('Please choose an image file.', 'error');
      event.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMessage('Your profile picture must be 2 MB or smaller.', 'error');
      event.target.value = '';
      return;
    }
    selectedPhoto = file;
    const reader = new FileReader();
    reader.onload = () => paintAvatar(String(reader.result || ''));
    reader.readAsDataURL(file);
    setMessage('Photo selected. Save changes to upload it.');
  });
}

setupShell();
setupPhotoPicker();
$('profileForm')?.addEventListener('submit', saveProfile);
loadProfile().catch(error => {
  console.error('Load profile:', error);
  setMessage(friendlyAuthError(error), 'error');
});
