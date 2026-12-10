const SUPABASE_URL='https://rziqsnbvitjjhxqofvrb.supabase.co';
const SUPABASE_KEY='sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
let currentAdmin=null,currentRole=null,memberCache=[],confirmAction=null;

const ADMIN_IDLE_KEY='dailyword_last_activity_v1';
const ADMIN_IDLE_LIMIT=3*60*60*1000;
let adminIdleTimer=null;
function resetAdminIdleTimer(){
  localStorage.setItem(ADMIN_IDLE_KEY,String(Date.now()));
  clearTimeout(adminIdleTimer);
  adminIdleTimer=setTimeout(async()=>{
    const last=Number(localStorage.getItem(ADMIN_IDLE_KEY)||0);
    if(Date.now()-last<ADMIN_IDLE_LIMIT){resetAdminIdleTimer();return;}
    await sb.auth.signOut({scope:'local'});
    $('appView').hidden=true;$('loginView').hidden=false;
    $('loginPassword').value='';
    $('loginError').textContent='You were signed out after three hours of inactivity. Please sign in again.';
  },ADMIN_IDLE_LIMIT);
}
['pointerdown','pointermove','keydown','scroll','touchstart','click','input','change'].forEach(type=>document.addEventListener(type,resetAdminIdleTimer,{passive:true}));
window.addEventListener('storage',e=>{if(e.key===ADMIN_IDLE_KEY){clearTimeout(adminIdleTimer);const remaining=ADMIN_IDLE_LIMIT-(Date.now()-Number(e.newValue||0));if(remaining<=0)sb.auth.signOut({scope:'local'});else adminIdleTimer=setTimeout(()=>sb.auth.signOut({scope:'local'}),remaining);}});

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateLabel=d=>d?new Date(d).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'—';
function notice(message,bad=false){$('notice').textContent=message;$('notice').classList.toggle('bad',bad);$('notice').hidden=false;window.scrollTo({top:0,behavior:'smooth'});}
function setPage(page){
 document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id==='page-'+page));
 document.querySelectorAll('.nav-item,.nav-subitem').forEach(x=>x.classList.toggle('active',x.dataset.page===page));
 const group=page==='homepageHero'?'homepage':page==='dashboardHero'?'dashboard':null;
 document.querySelectorAll('[data-group-toggle]').forEach(btn=>{
  const active=btn.dataset.groupToggle===group;
  btn.setAttribute('aria-expanded',String(active));
  const submenu=document.querySelector('[data-submenu="'+btn.dataset.groupToggle+'"]');
  if(submenu)submenu.hidden=!active;
  btn.classList.toggle('group-active',active);
 });
 $('pageTitle').textContent=({overview:'Overview',members:'Members',verse:'Verse of the Day',comments:'Daily comments',community:'Community',activity:'Reading & attendance',engagement:'Verse engagement',records:'Notes & quiz records',homepageHero:'Homepage hero editor',dashboardHero:'Dashboard hero editor'})[page]||'Overview';
 if(page==='overview')loadOverview();
 if(page==='members')loadMembers();
 if(page==='verse')loadVerses();
 if(page==='comments')loadComments();
 if(page==='community')loadCommunity();
 if(page==='activity')loadActivity();
 if(page==='engagement')loadEngagement();
 if(page==='records')loadRecords();
 if(page==='homepageHero')loadHeroManager('homepageHero');
 if(page==='dashboardHero')loadHeroManager('dashboardHero');
}
async function adminFetch(action,payload={}){const {data,error}=await sb.functions.invoke('admin-users',{body:{action,...payload}});if(error)throw error;if(data?.error)throw new Error(data.error);return data;}
async function checkAdmin(user){const {data,error}=await sb.from('daily_word_admins').select('role,active').eq('user_id',user.id).maybeSingle();if(error)throw error;if(!data||!data.active)throw new Error('This account is not authorised to access administration.');currentAdmin=user;currentRole=data.role;$('adminIdentity').textContent=user.email||'Administrator';$('adminRole').textContent=data.role==='super_admin'?'SUPER ADMIN':'ADMIN';}
async function showApp(user){await checkAdmin(user);resetAdminIdleTimer();$('loginView').hidden=true;$('appView').hidden=false;$('todayLabel').textContent=new Intl.DateTimeFormat('en-NG',{dateStyle:'full',timeZone:'Africa/Lagos'}).format(new Date());setPage('overview');}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();$('loginButton').disabled=true;$('loginError').textContent='';try{const {data,error}=await sb.auth.signInWithPassword({email:$('loginEmail').value.trim(),password:$('loginPassword').value});if(error)throw error;await showApp(data.user);}catch(err){$('loginError').textContent=err.message;await sb.auth.signOut();}finally{$('loginButton').disabled=false;}});
$('logoutButton').addEventListener('click',async()=>{await sb.auth.signOut();currentAdmin=null;$('appView').hidden=true;$('loginView').hidden=false;$('loginPassword').value='';});
sb.auth.onAuthStateChange(async(event,session)=>{if(event==='SIGNED_IN'&&session?.user&&$('appView').hidden){try{await showApp(session.user);}catch(e){$('loginError').textContent=e.message;await sb.auth.signOut();}}if(event==='SIGNED_OUT'){$('appView').hidden=true;$('loginView').hidden=false;}});
$('nav').addEventListener('click',e=>{
 const toggle=e.target.closest('[data-group-toggle]');
 if(toggle){
  const group=toggle.dataset.groupToggle;
  const submenu=document.querySelector('[data-submenu="'+group+'"]');
  const open=toggle.getAttribute('aria-expanded')==='true';
  toggle.setAttribute('aria-expanded',String(!open));
  if(submenu)submenu.hidden=open;
  return;
 }
 const b=e.target.closest('[data-page]');
 if(b)setPage(b.dataset.page);
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)setPage(b.dataset.go);});
async function count(table){const {count,error}=await sb.from(table).select('*',{count:'exact',head:true});if(error)throw error;return count||0;}
async function loadOverview(){try{const [m,l,c,r]=await Promise.all([count('profiles'),count('daily_verse_likes'),count('daily_verse_comments'),count('reflections')]);$('statMembers').textContent=m.toLocaleString();$('statLikes').textContent=l.toLocaleString();$('statComments').textContent=c.toLocaleString();$('statReflections').textContent=r.toLocaleString();}catch(e){notice('Some overview totals could not load: '+e.message,true);}}
async function loadMembers(){const body=$('membersBody');body.innerHTML='<tr><td colspan="4">Loading members…</td></tr>';try{const data=await adminFetch('list_users');const users=data.users||[];const {data:profiles,error}=await sb.from('profiles').select('id,full_name,username,avatar_url,created_at');if(error)throw error;const map=new Map((profiles||[]).map(p=>[p.id,p]));memberCache=users.map(u=>({user:u,profile:map.get(u.id)||{}}));renderMembers();}catch(e){body.innerHTML='<tr><td colspan="4">'+esc(e.message)+'</td></tr>';}}
function renderMembers(){const q=$('memberSearch').value.trim().toLowerCase();const rows=memberCache.filter(x=>[x.user.email,x.profile.full_name,x.profile.username].join(' ').toLowerCase().includes(q));$('memberTotal').textContent=rows.length+' shown';$('membersBody').innerHTML=rows.map(x=>'<tr><td><div class="member-name">'+esc(x.profile.full_name||x.profile.username||'Unnamed member')+'</div><div class="member-sub">@'+esc(x.profile.username||'no-username')+'</div><div class="member-sub">'+esc(x.user.id)+'</div></td><td>'+esc(x.user.email)+'</td><td>'+dateLabel(x.user.created_at)+'</td><td><button class="secondary" data-edit="'+esc(x.user.id)+'">Review / edit</button></td></tr>').join('')||'<tr><td colspan="4">No members found.</td></tr>';}
$('memberSearch').addEventListener('input',renderMembers);$('refreshMembers').addEventListener('click',loadMembers);
$('membersBody').addEventListener('click',e=>{const b=e.target.closest('[data-edit]');if(!b)return;const x=memberCache.find(x=>x.user.id===b.dataset.edit);if(!x)return;$('editUserId').value=x.user.id;$('editFullName').value=x.profile.full_name||'';$('editUsername').value=x.profile.username||'';$('editEmail').value=x.user.email||'';$('memberEditor').hidden=false;$('memberEditor').scrollIntoView({behavior:'smooth'});});
$('closeEditor').onclick=()=>$('memberEditor').hidden=true;
$('memberForm').addEventListener('submit',async e=>{e.preventDefault();const id=$('editUserId').value;try{const profile={id,full_name:$('editFullName').value.trim(),username:$('editUsername').value.trim().toLowerCase(),updated_at:new Date().toISOString()};const {error}=await sb.from('profiles').upsert(profile,{onConflict:'id'});if(error)throw error;const email=$('editEmail').value.trim();await adminFetch('update_email',{user_id:id,email});notice('Member profile and email updated. The member may need to confirm the email change depending on Auth settings.');await loadMembers();}catch(e){notice(e.message,true);}});
function ask(title,message,fn){$('confirmTitle').textContent=title;$('confirmText').textContent=message;confirmAction=fn;$('confirmModal').hidden=false;}
$('confirmCancel').onclick=()=>{$('confirmModal').hidden=true;confirmAction=null;};$('confirmAccept').onclick=async()=>{const fn=confirmAction;$('confirmModal').hidden=true;confirmAction=null;if(fn)try{await fn();}catch(e){notice(e.message,true);}};
$('sendReset').onclick=()=>ask('Send password reset?','A password reset email will be sent to this member. Their existing password will not be shown.',async()=>{await adminFetch('reset_password',{user_id:$('editUserId').value});notice('Password reset email requested.');});
$('deleteMember').onclick=()=>ask('Delete this member account?','This permanently deletes the Auth account. Related rows may be removed by database cascade rules. This cannot be undone.',async()=>{await adminFetch('delete_user',{user_id:$('editUserId').value});$('memberEditor').hidden=true;notice('Member account deleted.');await loadMembers();});
$('verseForm').addEventListener('submit',async e=>{e.preventDefault();try{const row={verse_date:$('verseDate').value,reference:$('verseReference').value.trim(),verse_text:$('verseText').value.trim(),version:$('verseVersion').value.trim(),updated_by:currentAdmin.id,updated_at:new Date().toISOString()};const {error}=await sb.from('daily_verse_overrides').upsert(row,{onConflict:'verse_date'});if(error)throw error;notice('Verse override saved. Connect the member-facing reader to this table before it becomes visible publicly.');await loadVerses();}catch(e){notice(e.message,true);}});
async function loadVerses(){try{const {data,error}=await sb.from('daily_verse_overrides').select('*').order('verse_date',{ascending:false}).limit(100);if(error)throw error;$('versesBody').innerHTML=(data||[]).map(v=>'<tr><td>'+esc(v.verse_date)+'</td><td>'+esc(v.reference)+'</td><td>'+esc(v.version)+'</td><td><button class="secondary" data-verse="'+esc(v.verse_date)+'">Edit</button></td></tr>').join('')||'<tr><td colspan="4">No saved overrides.</td></tr>';}catch(e){$('versesBody').innerHTML='<tr><td colspan="4">'+esc(e.message)+'</td></tr>';}}
$('versesBody').addEventListener('click',async e=>{const b=e.target.closest('[data-verse]');if(!b)return;const {data,error}=await sb.from('daily_verse_overrides').select('*').eq('verse_date',b.dataset.verse).single();if(error){notice(error.message,true);return;}$('verseDate').value=data.verse_date;$('verseReference').value=data.reference;$('verseText').value=data.verse_text;$('verseVersion').value=data.version;});
$('loadVerse').onclick=loadVerses;
$('commentDate').value=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Lagos'});
$('loadComments').onclick=()=>loadComments($('commentDate').value);$('allComments').onclick=()=>loadComments();
async function loadComments(day){const body=$('commentsBody');body.innerHTML='<tr><td colspan="5">Loading comments…</td></tr>';try{let q=sb.from('daily_verse_comments').select('id,user_id,content,verse_date,verse_reference,created_at').order('created_at',{ascending:false}).limit(150);if(day)q=q.eq('verse_date',day);const {data,error}=await q;if(error)throw error;const ids=[...new Set((data||[]).map(x=>x.user_id))],cids=(data||[]).map(x=>x.id);const [p,l]=await Promise.all([ids.length?sb.from('profiles').select('id,username,full_name').in('id',ids):Promise.resolve({data:[],error:null}),cids.length?sb.from('daily_verse_comment_likes').select('comment_id').in('comment_id',cids):Promise.resolve({data:[],error:null})]);if(p.error)throw p.error;if(l.error)throw l.error;const names=new Map((p.data||[]).map(x=>[x.id,x.username||x.full_name||'Reader'])),likes=new Map();(l.data||[]).forEach(x=>likes.set(x.comment_id,(likes.get(x.comment_id)||0)+1));$('commentTotal').textContent=(data||[]).length+' comments';body.innerHTML=(data||[]).map(x=>'<tr><td>'+esc(x.content)+'</td><td>'+esc(names.get(x.user_id)||x.user_id)+'</td><td>'+esc(x.verse_date||'—')+'<div class="member-sub">'+esc(x.verse_reference||'')+'</div></td><td>'+((likes.get(x.id)||0))+'</td><td><button class="danger" data-delete-comment="'+esc(x.id)+'">Delete</button></td></tr>').join('')||'<tr><td colspan="5">No comments for this selection.</td></tr>';}catch(e){body.innerHTML='<tr><td colspan="5">'+esc(e.message)+'</td></tr>';}}
$('commentsBody').addEventListener('click',e=>{const b=e.target.closest('[data-delete-comment]');if(!b)return;ask('Delete this comment?','This removes the comment and its associated likes.',async()=>{const {error}=await sb.from('daily_verse_comments').delete().eq('id',b.dataset.deleteComment);if(error)throw error;notice('Comment deleted.');await loadComments($('commentDate').value||undefined);});});
async function loadCommunity(){const body=$('communityBody');body.innerHTML='<tr><td colspan="5">Loading reflections…</td></tr>';try{const {data,error}=await sb.from('reflections').select('id,user_id,content,chapter_reference,is_public,created_at').order('created_at',{ascending:false}).limit(150);if(error)throw error;const ids=[...new Set((data||[]).map(x=>x.user_id))],rids=(data||[]).map(x=>x.id);const [p,l]=await Promise.all([ids.length?sb.from('profiles').select('id,username,full_name').in('id',ids):Promise.resolve({data:[],error:null}),rids.length?sb.from('reflection_likes').select('reflection_id').in('reflection_id',rids):Promise.resolve({data:[],error:null})]);if(p.error)throw p.error;if(l.error)throw l.error;const names=new Map((p.data||[]).map(x=>[x.id,x.username||x.full_name||'Reader'])),likes=new Map();(l.data||[]).forEach(x=>likes.set(x.reflection_id,(likes.get(x.reflection_id)||0)+1));body.innerHTML=(data||[]).map(x=>'<tr><td>'+esc(x.content)+'</td><td>'+esc(names.get(x.user_id)||'Reader')+'</td><td>'+esc(x.chapter_reference||'—')+'</td><td>'+((likes.get(x.id)||0))+'</td><td><button class="secondary" data-visibility="'+esc(x.id)+'" data-public="'+String(!!x.is_public)+'">'+(x.is_public?'Make private':'Make public')+'</button></td></tr>').join('')||'<tr><td colspan="5">No reflections found.</td></tr>';}catch(e){body.innerHTML='<tr><td colspan="5">'+esc(e.message)+'</td></tr>';}}
$('refreshCommunity').onclick=loadCommunity;$('communityBody').addEventListener('click',async e=>{const b=e.target.closest('[data-visibility]');if(!b)return;try{const {error}=await sb.from('reflections').update({is_public:b.dataset.public!=='true'}).eq('id',b.dataset.visibility);if(error)throw error;notice('Reflection visibility updated.');await loadCommunity();}catch(e){notice(e.message,true);}});
$('loadActivity').onclick=loadActivity;
async function loadActivity(){const uid=$('activityUser').value.trim();const tables=[['reading_progress','completed','Completed readings'],['attendance','study_date','Attendance'],['notes','id','Private notes'],['quiz_attempts','id','Quiz attempts']];try{const values=await Promise.all(tables.map(async ([table])=>{let q=sb.from(table).select('*',{count:'exact',head:true});if(uid)q=q.eq('user_id',uid);const {count,error}=await q;if(error)throw new Error(table+': '+error.message);return count||0;}));$('activityProgress').textContent=values[0];$('activityAttendance').textContent=values[1];$('activityNotes').textContent=values[2];$('activityQuiz').textContent=values[3];$('activityDetails').innerHTML=tables.map((x,i)=>'<div><b>'+esc(x[2])+':</b> '+values[i]+'</div>').join('');}catch(e){notice('Activity data could not be fully loaded: '+e.message,true);}}
const {data:{session}}=await sb.auth.getSession();if(session?.user){try{await showApp(session.user);}catch(e){await sb.auth.signOut();$('loginError').textContent=e.message;}}


/* DATE-SCOPED VERSE ENGAGEMENT AND MEMBER STUDY RECORDS */
const adminLagosToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
$('engagementDate').value=adminLagosToday();
$('loadEngagement').addEventListener('click',()=>loadEngagement());
async function loadEngagement(){const day=$('engagementDate').value;if(!day){notice('Choose a date first.',true);return;}const body=$('engagementBody');body.innerHTML='<tr><td colspan="5">Loading…</td></tr>';try{const [likes,shares,comments]=await Promise.all([sb.from('daily_verse_likes').select('id,user_id,verse_date,verse_reference,created_at').eq('verse_date',day).order('created_at',{ascending:false}),sb.from('daily_verse_shares').select('id,user_id,verse_date,verse_reference,created_at').eq('verse_date',day).order('created_at',{ascending:false}),sb.from('daily_verse_comments').select('id,user_id,verse_date,verse_reference,created_at,content').eq('verse_date',day).order('created_at',{ascending:false})]);for(const r of [likes,shares,comments])if(r.error)throw r.error;const idsComments=(comments.data||[]).map(x=>x.id);const cl=idsComments.length?await sb.from('daily_verse_comment_likes').select('comment_id').in('comment_id',idsComments):{data:[],error:null};if(cl.error)throw cl.error;$('dayLikes').textContent=(likes.data||[]).length;$('dayShares').textContent=(shares.data||[]).length;$('dayComments').textContent=(comments.data||[]).length;$('dayCommentLikes').textContent=(cl.data||[]).length;const rows=[...(likes.data||[]).map(x=>({...x,kind:'Liked the verse'})),...(shares.data||[]).map(x=>({...x,kind:'Shared the verse'})),...(comments.data||[]).map(x=>({...x,kind:'Commented: '+(x.content||'').slice(0,160)}))].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));const ids=[...new Set(rows.map(x=>x.user_id).filter(Boolean))];const p=ids.length?await sb.from('profiles').select('id,full_name,username').in('id',ids):{data:[],error:null};if(p.error)throw p.error;const names=new Map((p.data||[]).map(x=>[x.id,x.username||x.full_name||x.id]));body.innerHTML=rows.map(x=>'<tr><td>'+esc(names.get(x.user_id)||(x.user_id?'Member':'Guest'))+'</td><td>'+esc(x.kind)+'</td><td>'+esc(x.verse_date||day)+'</td><td>'+esc(x.verse_reference||'—')+'</td><td>'+esc(dateLabel(x.created_at))+'</td></tr>').join('')||'<tr><td colspan="5">No engagement recorded for this date.</td></tr>';}catch(e){body.innerHTML='<tr><td colspan="5">'+esc(e.message)+'</td></tr>';notice('Engagement could not load: '+e.message,true);}}
$('loadRecords').addEventListener('click',loadRecords);
async function loadRecords(){const uid=$('recordsUser').value.trim();$('notesBody').innerHTML='<tr><td colspan="5">Loading…</td></tr>';$('quizBody').innerHTML='<tr><td colspan="6">Loading…</td></tr>';try{let nq=sb.from('notes').select('id,user_id,study_date,chapter_reference,content,updated_at').order('study_date',{ascending:false}).limit(300);let qq=sb.from('quiz_attempts').select('id,user_id,study_date,chapter_reference,total_questions,correct_answers,score,passed').order('study_date',{ascending:false}).limit(300);if(uid){nq=nq.eq('user_id',uid);qq=qq.eq('user_id',uid);}const [n,q]=await Promise.all([nq,qq]);if(n.error)throw new Error('Notes: '+n.error.message);if(q.error)throw new Error('Quiz attempts: '+q.error.message);$('notesTotal').textContent=(n.data||[]).length+' records';$('quizTotal').textContent=(q.data||[]).length+' attempts';$('notesBody').innerHTML=(n.data||[]).map(x=>'<tr><td>'+esc(x.user_id)+'</td><td>'+esc(x.study_date)+'</td><td>'+esc(x.chapter_reference)+'</td><td>'+esc(x.content)+'</td><td>'+esc(dateLabel(x.updated_at))+'</td></tr>').join('')||'<tr><td colspan="5">No notes found.</td></tr>';$('quizBody').innerHTML=(q.data||[]).map(x=>'<tr><td>'+esc(x.user_id)+'</td><td>'+esc(x.study_date)+'</td><td>'+esc(x.chapter_reference)+'</td><td>'+esc(x.score)+'%</td><td>'+esc(x.correct_answers)+' / '+esc(x.total_questions)+'</td><td>'+(x.passed?'PASSED':'RETAKE')+'</td></tr>').join('')||'<tr><td colspan="6">No quiz attempts found.</td></tr>';}catch(e){$('notesBody').innerHTML='<tr><td colspan="5">'+esc(e.message)+'</td></tr>';$('quizBody').innerHTML='<tr><td colspan="6">'+esc(e.message)+'</td></tr>';notice('Records could not load: '+e.message,true);}}




const HERO_DEFAULTS={
 homepageHero:{kicker:'A 365-DAY JOURNEY THROUGH SCRIPTURE',heading:"Grow deeper in God's Word, one day at a time.",description:'Make space for Scripture every day. Read a chapter, understand its message, reflect honestly and grow alongside a community of fellow readers.',buttonText:'Create your account',secondaryButtonText:'I already have an account',overlay:19,award:{heading:'Award of Excellence',description:'In recognition of your outstanding contribution to the growth and development of the Church of God.',align:'left',textColor:'#ffffff',headingSize:32,headingWeight:800,textWidth:92,textHeight:0,descriptionSize:15,overlayColor:'#4b210b',overlayOpacity:58,blendMode:'multiply',position:'bottom',padding:30},styles:{all:{align:'left',headingColor:'#26170f',headingSize:58,headingWeight:800,headingWidth:100,headingLineHeight:1.12,headingMinHeight:0,descriptionColor:'#74675b',descriptionSize:16,descriptionWeight:400,descriptionWidth:100,descriptionLineHeight:1.8,kickerColor:'#78370f',buttonBg:'#873b13',buttonColor:'#fffaf2'}}},
 dashboardHero:{kicker:'YOUR DAILY ENCOUNTER',heading:'Grow deeper\nin the Word.',description:"Today's reading is waiting for you. Take a moment, be still, and let Scripture speak.",buttonText:'Explore Bible study',overlay:94,styles:{all:{align:'left',headingColor:'#ffffff',headingSize:27,headingWeight:800,headingWidth:100,headingLineHeight:1.15,headingMinHeight:0,descriptionColor:'#f5e7d2',descriptionSize:15,descriptionWeight:400,descriptionWidth:100,descriptionLineHeight:1.8,kickerColor:'#f5e7d2',buttonBg:'#fffdfa',buttonColor:'#4b210b'}}}
};

const HERO_ELEMENT_DEFAULTS={
 homepageHero:{
  kicker:{align:'left',color:'#78370f',size:11,weight:800,width:100,lineHeight:1.4},
  heading:{align:'left',color:'#26170f',size:58,weight:800,width:100,lineHeight:1.12},
  description:{align:'left',color:'#74675b',size:16,weight:400,width:100,lineHeight:1.8},
  primaryButton:{align:'left',bg:'#873b13',color:'#fffaf2',size:14,weight:800},
  secondaryButton:{align:'left',bg:'#f0e4d4',color:'#4b210b',size:14,weight:800}
 },
 dashboardHero:{
  kicker:{align:'left',color:'#f5e7d2',size:11,weight:800,width:100,lineHeight:1.4},
  heading:{align:'left',color:'#ffffff',size:27,weight:800,width:100,lineHeight:1.15},
  description:{align:'left',color:'#f5e7d2',size:15,weight:400,width:100,lineHeight:1.8},
  primaryButton:{align:'left',bg:'#fffdfa',color:'#4b210b',size:14,weight:800}
 }
};
const HERO_ELEMENT_FIELDS=['Align','Color','Size','Weight','Width','LineHeight','Bg'];
function readHeroElements(key){
 const out={};
 for(const [name,defaults] of Object.entries(HERO_ELEMENT_DEFAULTS[key])){
  const item={...defaults};
  for(const prop of Object.keys(defaults)){
   const suffix=prop[0].toUpperCase()+prop.slice(1),base=key+(name==='primaryButton'?'PrimaryButton':name==='secondaryButton'?'SecondaryButton':name[0].toUpperCase()+name.slice(1)),el=$(base+suffix);
   if(el)item[prop]=['size','weight','width','lineHeight'].includes(prop)?Number(el.value):el.value;
  }
  out[name]=item;
 }
 return out;
}
function fillHeroElements(key,config={}){
 for(const [name,defaults] of Object.entries(HERO_ELEMENT_DEFAULTS[key])){
  const item={...defaults,...(config[name]||{})};
  for(const prop of Object.keys(defaults)){
   const suffix=prop[0].toUpperCase()+prop.slice(1),base=key+(name==='primaryButton'?'PrimaryButton':name==='secondaryButton'?'SecondaryButton':name[0].toUpperCase()+name.slice(1)),el=$(base+suffix);
   if(el)el.value=item[prop]??defaults[prop];
  }
 }
}

const heroValuesCache={};
const heroSettingKey=key=>key==='homepageHero'?'homepage_hero_config':'dashboard_hero_config';
const heroImageKey=key=>key==='homepageHero'?'homepage_hero_image_url':'dashboard_hero_image_url';
const heroStyleFields=['Align','HeadingColor','HeadingSize','HeadingWeight','HeadingWidth','HeadingLineHeight','HeadingMinHeight','DescriptionColor','DescriptionSize','DescriptionWeight','DescriptionWidth','DescriptionLineHeight','KickerColor','ButtonBg','ButtonColor'];
function readHeroStyle(key){
 const v={};
 for(const field of heroStyleFields){const el=$(key+field);if(el)v[field[0].toLowerCase()+field.slice(1)]=el.value;}
 for(const f of ['headingSize','headingWeight','headingWidth','headingLineHeight','headingMinHeight','descriptionSize','descriptionWeight','descriptionWidth','descriptionLineHeight'])v[f]=Number(v[f]);
 return v;
}
function writeHeroStyle(key,style={}){
 const d=HERO_DEFAULTS[key].styles.all;
 for(const field of heroStyleFields){const prop=field[0].toLowerCase()+field.slice(1);const el=$(key+field);if(el)el.value=style[prop]??d[prop]??'';}
}
function fillHeroForm(key,value){
 const d={...HERO_DEFAULTS[key],...(value||{})};
 for(const prop of ['kicker','heading','description','buttonText','secondaryButtonText']){const el=$(key+prop[0].toUpperCase()+prop.slice(1));if(el)el.value=d[prop]??'';}
 const styles={...HERO_DEFAULTS[key].styles,...(d.styles||{})};
 const target=$(key+'Target')?.value||'all';
 writeHeroStyle(key,styles[target]||styles.all||{});
 fillHeroElements(key,d.elements||{});
 $(key+'Overlay').value=d.overlay??HERO_DEFAULTS[key].overlay;
 if(key==='homepageHero'){
  const a={...HERO_DEFAULTS.homepageHero.award,...(d.award||{})};
  const setAward=(id,value)=>{const el=$(id);if(el)el.value=value??'';};
  setAward('homepageHeroAwardHeading',a.heading);
  setAward('homepageHeroAwardDescription',a.description);
  const hs={align:a.align||'left',color:a.textColor||'#ffffff',size:a.headingSize||32,weight:a.headingWeight||800,width:a.textWidth||92,lineHeight:1.12,...(a.headingStyle||{})};
  const ds={align:a.align||'left',color:a.textColor||'#ffffff',size:a.descriptionSize||15,weight:500,width:a.textWidth||92,lineHeight:1.6,...(a.descriptionStyle||{})};
  for(const [suffix,prop] of Object.entries({Align:'align',Color:'color',Size:'size',Weight:'weight',Width:'width',LineHeight:'lineHeight'})){setAward('homepageHeroAwardHeading'+suffix,hs[prop]);setAward('homepageHeroAwardDescription'+suffix,ds[prop]);}
  for(const [suffix,prop] of Object.entries({OverlayColor:'overlayColor',OverlayOpacity:'overlayOpacity',TextWidth:'textWidth',TextHeight:'textHeight',BlendMode:'blendMode',Position:'position',Padding:'padding'}))setAward('homepageHeroAward'+suffix,a[prop]);
 }
 heroValuesCache[key]=d;
}
async function loadHeroManager(key){
 try{
  const {data,error}=await sb.from('daily_word_site_settings').select('setting_key,setting_value').in('setting_key',[heroImageKey(key),heroSettingKey(key)]);
  if(error)throw error;
  const rows=new Map((data||[]).map(x=>[x.setting_key,x.setting_value]));
  const url=rows.get(heroImageKey(key));if(url)$(key+'Preview').src=url;
  fillHeroForm(key,rows.has(heroSettingKey(key))?JSON.parse(rows.get(heroSettingKey(key))):null);
  sendHeroPreview(key);
  $(key+'ImageStatus').textContent=url?'Current published image.':'No custom image published; the original image is in use.';
 }catch(e){$(key+'ImageStatus').textContent='Could not load settings: '+e.message;fillHeroForm(key,null);sendHeroPreview(key);}
}
function collectHeroConfig(key){
 const current=heroValuesCache[key]||HERO_DEFAULTS[key];
 const value={...current,
  kicker:$(key+'Kicker').value,heading:$(key+'Heading').value,
  description:$(key+'Description').value,buttonText:$(key+'ButtonText').value,
  secondaryButtonText:$(key+'SecondaryButtonText')?.value||current.secondaryButtonText||'I already have an account',
  overlay:Number($(key+'Overlay').value),styles:current.styles||HERO_DEFAULTS[key].styles,
  elements:readHeroElements(key)
 };
 if(key==='homepageHero'){
  value.award={
   ...(current.award||{}),
   heading:$('homepageHeroAwardHeading').value,
   description:$('homepageHeroAwardDescription').value,
   align:$('homepageHeroAwardHeadingAlign').value,
   textColor:$('homepageHeroAwardHeadingColor').value,
   headingStyle:{align:$('homepageHeroAwardHeadingAlign').value,color:$('homepageHeroAwardHeadingColor').value,size:Number($('homepageHeroAwardHeadingSize').value),weight:Number($('homepageHeroAwardHeadingWeight').value),width:Number($('homepageHeroAwardHeadingWidth').value),lineHeight:Number($('homepageHeroAwardHeadingLineHeight').value)},
   descriptionStyle:{align:$('homepageHeroAwardDescriptionAlign').value,color:$('homepageHeroAwardDescriptionColor').value,size:Number($('homepageHeroAwardDescriptionSize').value),weight:Number($('homepageHeroAwardDescriptionWeight').value),width:Number($('homepageHeroAwardDescriptionWidth').value),lineHeight:Number($('homepageHeroAwardDescriptionLineHeight').value)},
   headingSize:Number($('homepageHeroAwardHeadingSize').value),headingWeight:Number($('homepageHeroAwardHeadingWeight').value),
   textWidth:Number($('homepageHeroAwardTextWidth').value),textHeight:Number($('homepageHeroAwardTextHeight').value),
   descriptionSize:Number($('homepageHeroAwardDescriptionSize').value),
   overlayColor:$('homepageHeroAwardOverlayColor').value,overlayOpacity:Number($('homepageHeroAwardOverlayOpacity').value),
   blendMode:$('homepageHeroAwardBlendMode').value,position:$('homepageHeroAwardPosition').value,
   padding:Number($('homepageHeroAwardPadding').value)
  };
 }
 return value;
}
function mergeHeroGroup(current,next,group){
 const merged={...current,elements:{...(current.elements||{})},award:{...(current.award||{})}};
 const copyElement=name=>{merged.elements[name]=next.elements[name];};
 if(['kicker','heading','description','primaryButton','secondaryButton'].includes(group)){
  if(group==='kicker'||group==='heading'||group==='description'){merged[group]=next[group];copyElement(group);}
  else {merged[group==='primaryButton'?'buttonText':'secondaryButtonText']=next[group==='primaryButton'?'buttonText':'secondaryButtonText'];copyElement(group);}
 }else if(group==='awardHeading'){
  merged.award={...merged.award,heading:next.award.heading,align:next.award.align,textColor:next.award.textColor,headingSize:next.award.headingSize,headingWeight:next.award.headingWeight,headingStyle:next.award.headingStyle};
 }else if(group==='awardDescription'){
  merged.award={...merged.award,description:next.award.description,descriptionSize:next.award.descriptionSize,descriptionStyle:next.award.descriptionStyle};
 }else if(group==='awardImage'){
  merged.award={...merged.award,textWidth:next.award.textWidth,textHeight:next.award.textHeight,overlayColor:next.award.overlayColor,overlayOpacity:next.award.overlayOpacity,blendMode:next.award.blendMode,position:next.award.position,padding:next.award.padding};
 }else if(group==='image'){merged.overlay=next.overlay;}
 else {return next;}
 return merged;
}
async function persistHeroConfig(key,value,statusEl){
 const {error}=await sb.from('daily_word_site_settings').upsert({setting_key:heroSettingKey(key),setting_value:JSON.stringify(value),updated_by:currentAdmin.id,updated_at:new Date().toISOString()},{onConflict:'setting_key'});
 if(error)throw error;
 heroValuesCache[key]=value;
 if(statusEl)statusEl.textContent='Saved';
 notice((key==='homepageHero'?'Homepage':'Dashboard')+' '+(statusEl?'section':'hero settings')+' saved.');
}
async function saveHeroSettings(key,event,group){
 if(event)event.preventDefault();
 const current=heroValuesCache[key]||HERO_DEFAULTS[key];
 const next=collectHeroConfig(key);
 const value=group?mergeHeroGroup(current,next,group):next;
 const statusEl=group?document.querySelector('[data-preview-for="'+key+'"]')?.closest('.hero-editor')?.querySelector('[data-save-hero="'+group+'"]')?.parentElement.querySelector('.group-save-status'):null;
 const button=group?document.querySelector('[data-preview-for="'+key+'"]')?.closest('.hero-editor')?.querySelector('[data-save-hero="'+group+'"]'):null;
 try{
  if(button){button.disabled=true;button.textContent='Saving…';}
  await persistHeroConfig(key,value,statusEl);
  if(button)button.textContent='Saved';
 }catch(e){if(statusEl)statusEl.textContent='Not saved';notice('Hero settings could not be saved: '+e.message,true);if(button)button.textContent='Save section';}
 finally{if(button)button.disabled=false;}
}
async function publishHeroImage(key){
 const file=$(key+'File').files?.[0],status=$(key+'ImageStatus'),button=$(key+'PublishImage');
 if(!file){status.textContent='Choose an image first.';return;}
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){status.textContent='Choose a JPG, PNG or WEBP image no larger than 8 MB.';return;}
 button.disabled=true;button.textContent='Publishing…';
 try{
  const bitmap=await createImageBitmap(file);
  const expected=key==='homepageHero'?{width:1920,height:1350}:{width:1920,height:1080};
  const valid=bitmap.width===expected.width&&bitmap.height===expected.height;bitmap.close?.();
  if(!valid)throw new Error('This image must be exactly '+expected.width+' × '+expected.height+' pixels. The hero display size will remain unchanged.');
  const safeName=file.name.toLowerCase().replace(/[^a-z0-9.-]+/g,'-');
  const folder=key==='homepageHero'?'homepage':'dashboard';
  const path=folder+'/'+Date.now()+'-'+safeName;
  const {error:uploadError}=await sb.storage.from('daily-word-site-assets').upload(path,file,{cacheControl:'3600',contentType:file.type,upsert:false});
  if(uploadError)throw uploadError;
  const {data}=sb.storage.from('daily-word-site-assets').getPublicUrl(path);
  const {error:saveError}=await sb.from('daily_word_site_settings').upsert({setting_key:heroImageKey(key),setting_value:data.publicUrl,updated_by:currentAdmin.id,updated_at:new Date().toISOString()},{onConflict:'setting_key'});
  if(saveError)throw saveError;
  $(key+'Preview').src=data.publicUrl;$(key+'File').value='';sendHeroPreview(key);
  status.textContent='Published. The original hero size and mobile layout are unchanged.';
  notice((key==='homepageHero'?'Homepage':'Dashboard')+' image published.');
 }catch(e){status.textContent=e.message;notice('Image could not be published: '+e.message,true);}
 finally{button.disabled=false;button.textContent='Publish '+(key==='homepageHero'?'homepage':'dashboard')+' image';}
}
function sendHeroPreview(key){
 const panel=document.querySelector('[data-preview-for="'+key+'"]');if(!panel)return;
 const frame=panel.querySelector('iframe');if(!frame||!frame.contentWindow)return;
 const config=collectHeroConfig(key);
 frame.contentWindow.postMessage({type:'daily-word-admin-preview',config,imageUrl:$(key+'Preview')?.src||''},location.origin);
}
document.querySelectorAll('[data-preview-for]').forEach(panel=>{
 const key=panel.dataset.previewFor,frame=panel.querySelector('iframe'),deviceFrame=panel.querySelector('[data-preview-frame]');
 panel.querySelectorAll('[data-preview-device]').forEach(button=>button.addEventListener('click',()=>{
  panel.querySelectorAll('[data-preview-device]').forEach(b=>{const active=b===button;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  deviceFrame.classList.remove('desktop','tablet','mobile');deviceFrame.classList.add(button.dataset.previewDevice);
 }));
 frame.addEventListener('load',()=>sendHeroPreview(key));
 const form=$(key+'Form');
 form.addEventListener('input',()=>sendHeroPreview(key));
 form.addEventListener('change',()=>sendHeroPreview(key));
});
document.querySelectorAll('[data-save-hero]').forEach(button=>button.addEventListener('click',()=>saveHeroSettings(button.closest('.hero-editor').querySelector('form').id.replace('Form',''),null,button.dataset.saveHero)));
['homepageHero','dashboardHero'].forEach(key=>{
 $(key+'Form').addEventListener('submit',e=>saveHeroSettings(key,e));
 $(key+'File').addEventListener('change',async()=>{
  const file=$(key+'File').files?.[0];if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){$(key+'ImageStatus').textContent='Choose a JPG, PNG or WEBP image no larger than 8 MB.';$(key+'File').value='';return;}
  const bitmap=await createImageBitmap(file),expected=key==='homepageHero'?{width:1920,height:1350}:{width:1920,height:1080};
  const valid=bitmap.width===expected.width&&bitmap.height===expected.height;bitmap.close?.();
  if(!valid){$(key+'ImageStatus').textContent='Required image dimensions: '+expected.width+' × '+expected.height+' pixels.';return;}
  $(key+'Preview').src=URL.createObjectURL(file);sendHeroPreview(key);
  $(key+'ImageStatus').textContent='Correct dimensions. Ready to publish.';
 });
 $(key+'PublishImage').addEventListener('click',()=>publishHeroImage(key));
});
async function loadHomepageImage(){await loadHeroManager('homepageHero');}
