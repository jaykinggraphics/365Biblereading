import { getSupabase } from '../supabase.js';

const $ = id => document.getElementById(id);

let resetLogosPreloaded = false;
function applyTheme() {
  const theme = localStorage.getItem('dw-theme') || 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
  if (!resetLogosPreloaded) {
    resetLogosPreloaded = true;
    ['../assets/logo1.png', '../assets/logo2.png'].forEach(src => {
      const img = new Image();
      img.src = src;
      if (typeof img.decode === 'function') img.decode().catch(() => {});
    });
  }
  document.querySelectorAll('[data-theme-logo]').forEach(img => {
    if (img.dataset.themeLogo === 'light' || img.dataset.themeLogo === 'dark') return;
    img.src = theme === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
  });
}

function showError(message) {
  const el = $('recoveryMessage');
  el.hidden = false;
  el.textContent = message;
  el.className = 'auth-message error';
}

function openOtpSentModal(email) {
  $('otpSentText').textContent = `A verification code has been sent to ${email}. Enter the code on the next screen.`;
  $('otpSentModal').hidden = false;
}

function continueToOtp() {
  $('otpSentModal').hidden = true;
  window.location.href = 'verify-otp.html';
}

$('themeToggle')?.addEventListener('click', () => {
  const next = (localStorage.getItem('dw-theme') || 'light') === 'dark' ? 'light' : 'dark';
  localStorage.setItem('dw-theme', next);
  applyTheme();
});
applyTheme();

$('otpSentOk')?.addEventListener('click', continueToOtp);
$('otpSentModal')?.addEventListener('click', continueToOtp);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('otpSentModal').hidden) continueToOtp();
});

const sb = await getSupabase();

$('recoveryForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const email = $('recoveryEmail').value.trim().toLowerCase();
  const button = $('recoverySubmit');
  $('recoveryMessage').hidden = true;
  button.disabled = true;
  button.textContent = 'Sending OTP...';

  try {
    sessionStorage.removeItem('dw-recovery-email');
    sessionStorage.removeItem('dw-password-recovery-verified');

    const { error } = await sb.auth.resetPasswordForEmail(email);
    if (error) throw error;

    sessionStorage.setItem('dw-recovery-email', email);
    openOtpSentModal(email);
  } catch (error) {
    console.error('Password recovery request failed:', error);
    showError(error?.message || 'We could not send the verification code. Please try again.');
  } finally {
    button.disabled = false;
    button.textContent = 'Send OTP';
  }
});
