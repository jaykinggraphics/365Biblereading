import { getStudyDetails } from '../js/bible/reading-plan.js';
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
function setPage(page){document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id==='page-'+page));document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.page===page));$('pageTitle').textContent=({overview:'Overview',members:'Members',verse:'Verse of the Day',comments:'Daily comments',community:'Community',activity:'Reading & attendance',engagement:'Verse engagement',records:'Notes & quiz records',homepage:'Homepage image',studies:'Daily Bible Study',quizzes:'Bible Quiz Builder'})[page]||'Overview';if(page==='overview')loadOverview();if(page==='members')loadMembers();if(page==='comments')loadComments();if(page==='community')loadCommunity();if(page==='activity')loadActivity();if(page==='engagement')loadEngagement();if(page==='records')loadRecords();if(page==='homepage')loadHomepageImage();if(page==='studies'){syncStudyChapter();loadDailyStudies();}if(page==='quizzes'){syncQuizChapter();loadDailyQuizzes();}}
async function adminFetch(action,payload={}){const {data,error}=await sb.functions.invoke('admin-users',{body:{action,...payload}});if(error)throw error;if(data?.error)throw new Error(data.error);return data;}
async function checkAdmin(user){const {data,error}=await sb.from('daily_word_admins').select('role,active').eq('user_id',user.id).maybeSingle();if(error)throw error;if(!data||!data.active)throw new Error('This account is not authorised to access administration.');currentAdmin=user;currentRole=data.role;$('adminIdentity').textContent=user.email||'Administrator';$('adminRole').textContent=data.role==='super_admin'?'SUPER ADMIN':'ADMIN';}
async function showApp(user){await checkAdmin(user);resetAdminIdleTimer();$('loginView').hidden=true;$('appView').hidden=false;$('todayLabel').textContent=new Intl.DateTimeFormat('en-NG',{dateStyle:'full',timeZone:'Africa/Lagos'}).format(new Date());setPage('overview');}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();$('loginButton').disabled=true;$('loginError').textContent='';try{const {data,error}=await sb.auth.signInWithPassword({email:$('loginEmail').value.trim(),password:$('loginPassword').value});if(error)throw error;await showApp(data.user);}catch(err){$('loginError').textContent=err.message;await sb.auth.signOut();}finally{$('loginButton').disabled=false;}});
$('logoutButton').addEventListener('click',async()=>{await sb.auth.signOut();currentAdmin=null;$('appView').hidden=true;$('loginView').hidden=false;$('loginPassword').value='';});
sb.auth.onAuthStateChange(async(event,session)=>{if(event==='SIGNED_IN'&&session?.user&&$('appView').hidden){try{await showApp(session.user);}catch(e){$('loginError').textContent=e.message;await sb.auth.signOut();}}if(event==='SIGNED_OUT'){$('appView').hidden=true;$('loginView').hidden=false;}});
$('nav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)setPage(b.dataset.page);});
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



/* DAILY BIBLE STUDY PUBLISHER */
function studyPlanForDate(value){
  if(!value)return null;
  const [year,month,day]=value.split('-').map(Number);
  if(year!==2027||!month||!day)return null;
  return getStudyDetails('?m='+(month-1)+'&d='+day);
}
function syncStudyChapter(){
  const date=$('studyDate').value;
  const details=studyPlanForDate(date);
  $('studyChapter').value=details?.chapter||'Choose a date in the 2027 plan';
}
function clearStudyEditor(){
  ['studyIntroduction','studyBackground','studyKeyReference','studyKeyText','studyReflection','studyApplication','studyPrayer'].forEach(id=>$(id).value='');
  $('studyQuestions').value='';
  $('studyKeyVersion').value='KJV';
  $('studyPublished').checked=false;
  $('studyPublishStatus').textContent='Not published';
}
async function loadStudyEditor(){
  const date=$('studyDate').value;
  syncStudyChapter();
  if(!date)return;
  try{
    const {data,error}=await sb.from('daily_studies').select('*').eq('study_date',date).maybeSingle();
    if(error)throw error;
    if(!data){clearStudyEditor();return;}
    $('studyIntroduction').value=data.introduction||'';
    $('studyBackground').value=data.background||'';
    $('studyKeyReference').value=data.key_verse_reference||'';
    $('studyKeyText').value=data.key_verse_text||'';
    $('studyKeyVersion').value=data.key_verse_version||'KJV';
    $('studyReflection').value=data.study_reflection||'';
    $('studyQuestions').value=Array.isArray(data.reflection_questions)?data.reflection_questions.join('\n'):'';
    $('studyApplication').value=data.application||'';
    $('studyPrayer').value=data.prayer_point||'';
    $('studyPublished').checked=!!data.published;
    $('studyPublishStatus').textContent=data.published?'Published':'Draft';
  }catch(e){notice('Could not load this daily study: '+e.message,true);}
}
$('studyDate').addEventListener('change',loadStudyEditor);
$('loadDailyStudy').addEventListener('click',loadStudyEditor);
$('dailyStudyForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const date=$('studyDate').value;
  const details=studyPlanForDate(date);
  if(!details?.chapter){notice('Choose a valid date in the 2027 reading plan.',true);return;}
  const questions=$('studyQuestions').value.split('\n').map(x=>x.trim()).filter(Boolean);
  if(!questions.length){notice('Add at least one chapter-specific reflection question.',true);return;}
  const button=$('saveDailyStudy');button.disabled=true;button.textContent='Saving...';
  try{
    const row={
      study_date:date,chapter_reference:details.chapter,
      introduction:$('studyIntroduction').value.trim(),
      background:$('studyBackground').value.trim(),
      key_verse_reference:$('studyKeyReference').value.trim(),
      key_verse_text:$('studyKeyText').value.trim(),
      key_verse_version:$('studyKeyVersion').value.trim()||'KJV',
      study_reflection:$('studyReflection').value.trim(),
      reflection_questions:questions,
      application:$('studyApplication').value.trim(),
      prayer_point:$('studyPrayer').value.trim(),
      published:$('studyPublished').checked,
      updated_by:currentAdmin.id,updated_at:new Date().toISOString()
    };
    const {error}=await sb.from('daily_studies').upsert(row,{onConflict:'study_date'});
    if(error)throw error;
    $('studyPublishStatus').textContent=row.published?'Published':'Draft';
    notice(row.published?'Daily study published. The Study page and Verse of the Day now use this lesson.':'Daily study saved as a draft.');
    await loadDailyStudies();
  }catch(err){notice('Daily study could not be saved: '+err.message,true);}
  finally{button.disabled=false;button.textContent='Save daily study';}
});
async function loadDailyStudies(){
  const body=$('dailyStudiesBody');if(!body)return;
  body.innerHTML='<tr><td colspan="5">Loading prepared studies…</td></tr>';
  try{
    const {data,error}=await sb.from('daily_studies').select('study_date,chapter_reference,key_verse_reference,published,auto_generated').order('study_date',{ascending:true}).limit(400);
    if(error)throw error;
    body.innerHTML=(data||[]).map(x=>'<tr><td>'+esc(x.study_date)+'</td><td>'+esc(x.chapter_reference)+'</td><td>'+esc(x.key_verse_reference)+'</td><td>'+(x.published?'Published':'Draft')+'</td><td><button class="secondary" data-study-date="'+esc(x.study_date)+'">Edit</button> <button class="danger" data-delete-study="'+esc(x.study_date)+'">Delete</button></td></tr>').join('')||'<tr><td colspan="5">No studies prepared yet.</td></tr>';
  }catch(e){body.innerHTML='<tr><td colspan="5">'+esc(e.message)+'</td></tr>';}
}
$('dailyStudiesBody').addEventListener('click',async e=>{
  const del=e.target.closest('[data-delete-study]');
  if(del){const date=del.dataset.deleteStudy;ask('Delete this Bible study?','This permanently removes the saved study for '+date+'.',async()=>{const {error}=await sb.from('daily_studies').delete().eq('study_date',date);if(error)throw error;notice('Bible study deleted.');if($('studyDate').value===date)clearStudyEditor();await loadDailyStudies();});return;}
  const button=e.target.closest('[data-study-date]');if(!button)return;
  $('studyDate').value=button.dataset.studyDate;syncStudyChapter();await loadStudyEditor();
  $('studyDate').scrollIntoView({behavior:'smooth',block:'center'});
});
$('refreshDailyStudies').addEventListener('click',loadDailyStudies);
syncStudyChapter();


/* DAILY QUIZ EDITOR */
function syncQuizChapter(){const d=studyPlanForDate($('quizDate').value);$('quizChapter').value=d?.chapter||'Choose a date in the 2027 plan';}
function buildQuizQuestionFields(questions=[]){
 const count=Number($('quizQuestionCount').value)||10;
 $('quizQuestionsEditor').innerHTML=Array.from({length:count},(_,i)=>{
  const q=questions[i]||{},opts=Array.isArray(q.options)?q.options:[];
  return '<fieldset class="panel" style="margin:12px 0;padding:16px"><legend><b>Question '+(i+1)+'</b></legend>'+
   '<label>Question<textarea data-q-prompt="'+i+'" rows="2" required>'+esc(q.question||'')+'</textarea></label>'+
   ['A','B','C','D'].map((letter,j)=>'<label>Option '+letter+'<input data-q-option="'+i+'" data-option-index="'+j+'" value="'+esc(opts[j]||'')+'" required></label>').join('')+
   '<label>Correct answer<select data-q-correct="'+i+'">'+['A','B','C','D'].map((x,j)=>'<option value="'+j+'" '+((Number(q.correct)||0)===j?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
   '<label>Explanation (optional)<textarea data-q-explanation="'+i+'" rows="2">'+esc(q.explanation||'')+'</textarea></label>'+
   '<label>Bible reference<input data-q-reference="'+i+'" value="'+esc(q.reference||$('quizChapter').value)+'" required></label></fieldset>';
 }).join('');
}
function readQuizQuestionFields(){
 const count=Number($('quizQuestionCount').value)||10;
 return Array.from({length:count},(_,i)=>({question:$('[data-q-prompt="'+i+'"]').value.trim(),options:[...document.querySelectorAll('[data-q-option="'+i+'"]')].sort((a,b)=>Number(a.dataset.optionIndex)-Number(b.dataset.optionIndex)).map(x=>x.value.trim()),correct:Number($('[data-q-correct="'+i+'"]').value),explanation:$('[data-q-explanation="'+i+'"]').value.trim(),reference:$('[data-q-reference="'+i+'"]').value.trim()}));
}
function clearQuizEditor(){buildQuizQuestionFields([]);$('quizPublished').checked=false;$('quizPublishStatus').textContent='Draft';}
async function loadQuizEditor(){
 const date=$('quizDate').value;syncQuizChapter();if(!date)return;
 try{const {data,error}=await sb.from('daily_quizzes').select('*').eq('quiz_date',date).maybeSingle();if(error)throw error;
  if(!data){clearQuizEditor();return;}
  $('quizQuestionCount').value=String(data.questions?.length===20?20:10);$('quizPublished').checked=!!data.published;
  $('quizPublishStatus').textContent=data.published?(data.auto_generated?'Published · AI backup':'Published'):'Draft';buildQuizQuestionFields(data.questions||[]);
 }catch(e){notice('Could not load quiz: '+e.message,true);}
}
async function loadDailyQuizzes(){
 const body=$('dailyQuizzesBody');if(!body)return;body.innerHTML='<tr><td colspan="6">Loading quizzes…</td></tr>';
 try{const {data,error}=await sb.from('daily_quizzes').select('quiz_date,chapter_reference,questions,published,auto_generated').order('quiz_date',{ascending:true}).limit(400);if(error)throw error;
  body.innerHTML=(data||[]).map(x=>'<tr><td>'+esc(x.quiz_date)+'</td><td>'+esc(x.chapter_reference)+'</td><td>'+((x.questions||[]).length)+'</td><td>'+(x.published?'Published':'Draft')+'</td><td>'+(x.auto_generated?'AI backup':'Admin')+'</td><td><button class="secondary" data-edit-quiz="'+esc(x.quiz_date)+'">Edit</button> <button class="danger" data-delete-quiz="'+esc(x.quiz_date)+'">Delete</button></td></tr>').join('')||'<tr><td colspan="6">No quizzes prepared yet.</td></tr>';
 }catch(e){body.innerHTML='<tr><td colspan="6">'+esc(e.message)+'</td></tr>';}
}
$('quizDate').addEventListener('change',loadQuizEditor);
$('quizQuestionCount').addEventListener('change',()=>{
 const existing=[...document.querySelectorAll('[data-q-prompt]')].map((el,i)=>({
  question:el.value,
  options:[...document.querySelectorAll('[data-q-option="'+i+'"]')].sort((a,b)=>Number(a.dataset.optionIndex)-Number(b.dataset.optionIndex)).map(x=>x.value),
  correct:Number($('[data-q-correct="'+i+'"]').value),
  explanation:$('[data-q-explanation="'+i+'"]').value,
  reference:$('[data-q-reference="'+i+'"]').value
 }));
 buildQuizQuestionFields(existing);
});
$('loadDailyQuiz').addEventListener('click',loadQuizEditor);
$('dailyQuizForm').addEventListener('submit',async e=>{
 e.preventDefault();const date=$('quizDate').value,details=studyPlanForDate(date);if(!details?.chapter){notice('Choose a valid date in the 2027 reading plan.',true);return;}
 const questions=readQuizQuestionFields();if(questions.some(q=>!q.question||q.options.some(x=>!x)||new Set(q.options).size!==4)){notice('Complete every question and provide four different answer options.',true);return;}
 const button=$('saveDailyQuiz');button.disabled=true;button.textContent='Saving…';
 try{const {error}=await sb.from('daily_quizzes').upsert({quiz_date:date,chapter_reference:details.chapter,questions,published:$('quizPublished').checked,auto_generated:false,updated_by:currentAdmin.id,updated_at:new Date().toISOString()},{onConflict:'quiz_date'});if(error)throw error;notice('Bible quiz saved.');$('quizPublishStatus').textContent=$('quizPublished').checked?'Published':'Draft';await loadDailyQuizzes();}
 catch(err){notice('Quiz could not be saved: '+err.message,true);}finally{button.disabled=false;button.textContent='Save quiz';}
});
$('dailyQuizzesBody').addEventListener('click',async e=>{
 const del=e.target.closest('[data-delete-quiz]');if(del){const date=del.dataset.deleteQuiz;ask('Delete this Bible quiz?','This permanently removes the quiz for '+date+'.',async()=>{const {error}=await sb.from('daily_quizzes').delete().eq('quiz_date',date);if(error)throw error;notice('Bible quiz deleted.');if($('quizDate').value===date)clearQuizEditor();await loadDailyQuizzes();});return;}
 const edit=e.target.closest('[data-edit-quiz]');if(edit){$('quizDate').value=edit.dataset.editQuiz;await loadQuizEditor();$('quizDate').scrollIntoView({behavior:'smooth',block:'center'});}
});
$('refreshDailyQuizzes').addEventListener('click',loadDailyQuizzes);
syncQuizChapter();buildQuizQuestionFields();

async function loadHomepageImage(){
  try{
    const {data,error}=await sb.from('daily_word_site_settings').select('setting_value').eq('setting_key','homepage_hero_image_url').maybeSingle();
    if(error)throw error;
    if(data?.setting_value)$('heroImagePreview').src=data.setting_value;
    $('heroImageStatus').textContent=data?.setting_value?'Current published homepage image.':'No custom image published; the default image is in use.';
  }catch(e){$('heroImageStatus').textContent='Could not load image settings: '+e.message;}
}
$('heroImageFile').addEventListener('change',()=>{
  const file=$('heroImageFile').files?.[0];
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){
    $('heroImageStatus').textContent='Choose a JPG, PNG or WEBP image no larger than 8 MB.';
    $('heroImageFile').value='';
    return;
  }
  $('heroImagePreview').src=URL.createObjectURL(file);
  $('heroImageStatus').textContent='Image selected. Publish it to update the homepage.';
});
$('publishHeroImage').addEventListener('click',async()=>{
  const file=$('heroImageFile').files?.[0];
  if(!file){notice('Choose an image first.',true);return;}
  const button=$('publishHeroImage');button.disabled=true;button.textContent='Publishing…';
  try{
    const safeName=file.name.toLowerCase().replace(/[^a-z0-9.-]+/g,'-');
    const path='homepage/'+Date.now()+'-'+safeName;
    const {error:uploadError}=await sb.storage.from('daily-word-site-assets').upload(path,file,{cacheControl:'3600',contentType:file.type,upsert:false});
    if(uploadError)throw uploadError;
    const {data}=sb.storage.from('daily-word-site-assets').getPublicUrl(path);
    const {error:saveError}=await sb.from('daily_word_site_settings').upsert({setting_key:'homepage_hero_image_url',setting_value:data.publicUrl,updated_by:currentAdmin.id,updated_at:new Date().toISOString()},{onConflict:'setting_key'});
    if(saveError)throw saveError;
    $('heroImagePreview').src=data.publicUrl;
    $('heroImageFile').value='';
    $('heroImageStatus').textContent='Published successfully. Refresh the public homepage to see the new image.';
    notice('Homepage hero image published.');
  }catch(e){notice('Image could not be published: '+e.message,true);$('heroImageStatus').textContent=e.message;}
  finally{button.disabled=false;button.textContent='Publish homepage image';}
});
