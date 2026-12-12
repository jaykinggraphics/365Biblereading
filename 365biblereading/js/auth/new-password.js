import { getSupabase } from '../supabase.js';

const $ = id => document.getElementById(id);

function applyTheme() {
  const theme = localStorage.getItem('dw-theme') || 'light';
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('[data-theme-logo]').forEach(img => {
    img.src = theme === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
  });
}
function showError(text) {
  const el = $('newPasswordMessage');
  el.hidden = false;
  el.textContent = text;
  el.className = 'auth-message error';
}
$('themeToggle')?.addEventListener('click', () => {
  const next = (localStorage.getItem('dw-theme') || 'light') === 'dark' ? 'light' : 'dark';
  localStorage.setItem('dw-theme', next);
  applyTheme();
});
applyTheme();

document.querySelectorAll('[data-toggle-password]').forEach(button => {
  button.addEventListener('click', () => {
    const input = $(button.dataset.togglePassword);
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    button.setAttribute('aria-pressed', String(visible));
    button.querySelector('span').textContent = visible ? '◉' : '◎';
  });
});

const sb = await getSupabase();
const recoveryVerified = sessionStorage.getItem('dw-password-recovery-verified') === 'true';
const { data: { session } } = await sb.auth.getSession();

if (!recoveryVerified || !session?.user) {
  window.location.replace('reset-password.html');
}

$('newPasswordForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const password = $('newPassword').value;
  const confirm = $('confirmNewPassword').value;
  if (password.length < 6) {
    showError('Your password must contain at least 6 characters.');
    return;
  }
  if (password !== confirm) {
    showError('Your passwords do not match. Please check and try again.');
    $('confirmNewPassword').focus();
    return;
  }

  const button = $('saveNewPassword');
  $('newPasswordMessage').hidden = true;
  button.disabled = true;
  button.textContent = 'Updating password...';

  try {
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw error;
    sessionStorage.removeItem('dw-password-recovery-verified');
    sessionStorage.removeItem('dw-recovery-email');
    $('passwordSuccessModal').hidden = false;
  } catch (error) {
    console.error('New password update failed:', error);
    showError(error?.message || 'Your password could not be changed. Please try again.');
  } finally {
    button.disabled = false;
    button.textContent = 'Reset password';
  }
});

$('returnToLogin')?.addEventListener('click', async () => {
  await sb.auth.signOut({ scope: 'local' });
  window.location.replace('login.html');
});
