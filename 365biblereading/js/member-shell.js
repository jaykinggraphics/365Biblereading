import { getSupabase } from './supabase.js';
import { toast, friendlyAuthError } from './helpers.js';

const $ = id => document.getElementById(id);

function setupTheme() {
  const button = $('themeToggle');
  let theme = localStorage.getItem('dw-theme') || 'light';
  const apply = value => {
    theme = value;
    document.documentElement.dataset.theme = value;
    document.querySelectorAll('[data-theme-logo]').forEach(img => {
      img.src = value === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
    });
    button?.setAttribute('aria-label', value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    button?.setAttribute('aria-pressed', String(value === 'dark'));
  };
  apply(theme);
  button?.addEventListener('click', () => apply(theme === 'dark' ? 'light' : 'dark'));
}

function setupQuickActions() {
  const toggle=$('quickActionsToggle'), menu=$('quickActionsMenu'), backdrop=$('quickActionsBackdrop'), close=$('quickActionsClose');
  if (!toggle || !menu || !backdrop || !close) return;
  const shut=()=>{menu.classList.remove('is-open');backdrop.hidden=true;toggle.classList.remove('is-open');toggle.setAttribute('aria-expanded','false');menu.setAttribute('aria-hidden','true');document.body.classList.remove('quick-actions-open');};
  const open=()=>{menu.classList.add('is-open');backdrop.hidden=false;toggle.classList.add('is-open');toggle.setAttribute('aria-expanded','true');menu.setAttribute('aria-hidden','false');document.body.classList.add('quick-actions-open');};
  toggle.addEventListener('click',()=>menu.classList.contains('is-open')?shut():open());
  close.addEventListener('click',shut);backdrop.addEventListener('click',shut);
  menu.querySelectorAll('a').forEach(a=>a.addEventListener('click',shut));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')shut();});
}

async function setupMemberSession() {
  try {
    const sb=await getSupabase();
    const {data,error}=await sb.auth.getUser();
    if(error) throw error;
    if(!data.user){window.location.replace('../auth/login.html');return;}
    const button=$('topLogoutButton');
    button?.addEventListener('click',async()=>{
      button.disabled=true;button.textContent='Logging out...';
      try{const {error:signOutError}=await sb.auth.signOut();if(signOutError)throw signOutError;window.location.replace('../index.html');}
      catch(err){toast(friendlyAuthError(err));button.disabled=false;button.textContent='Log out';}
    });
  } catch(error) {
    console.error('Member page session:',error);
    toast(friendlyAuthError(error));
  }
}

setupTheme();
setupQuickActions();
setupMemberSession();
