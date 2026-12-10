import { getSupabase } from '../supabase.js';
import { toast, friendlyAuthError } from '../helpers.js';
import { initNotes } from '../features/notes.js';

function setupPageShell() {
  let theme = localStorage.getItem('dw-theme') || 'light';
  const toggle = document.getElementById('themeToggle');
  const applyTheme = value => {
    theme = value; document.documentElement.dataset.theme = value; localStorage.setItem('dw-theme', value);
    document.querySelectorAll('[data-theme-logo]').forEach(img => img.src = value === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png');
    toggle?.setAttribute('aria-label', value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    toggle?.setAttribute('aria-pressed', String(value === 'dark'));
  };
  applyTheme(theme); toggle?.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));
  const menu=document.getElementById('quickActionsMenu'), backdrop=document.getElementById('quickActionsBackdrop'), button=document.getElementById('quickActionsToggle'), close=document.getElementById('quickActionsClose');
  const shut=()=>{menu?.classList.remove('is-open');if(backdrop)backdrop.hidden=true;button?.setAttribute('aria-expanded','false');menu?.setAttribute('aria-hidden','true');document.body.classList.remove('quick-actions-open');};
  const open=()=>{menu?.classList.add('is-open');if(backdrop)backdrop.hidden=false;button?.setAttribute('aria-expanded','true');menu?.setAttribute('aria-hidden','false');document.body.classList.add('quick-actions-open');};
  button?.addEventListener('click',()=>menu?.classList.contains('is-open')?shut():open());close?.addEventListener('click',shut);backdrop?.addEventListener('click',shut);menu?.querySelectorAll('a').forEach(a=>a.addEventListener('click',shut));document.addEventListener('keydown',e=>{if(e.key==='Escape')shut();});
  const logout=document.getElementById('topLogoutButton');logout?.addEventListener('click',async()=>{logout.disabled=true;logout.textContent='Logging out...';try{const sb=await getSupabase();const {error}=await sb.auth.signOut();if(error)throw error;location.replace('../index.html');}catch(error){toast(friendlyAuthError(error));logout.disabled=false;logout.textContent='Log out';}});
  getSupabase().then(async sb=>{const {data,error}=await sb.auth.getUser();if(error)throw error;if(!data.user)location.replace('../auth/login.html');}).catch(error=>{console.error('Notes session:',error);toast(friendlyAuthError(error));});
}
setupPageShell();
initNotes();
