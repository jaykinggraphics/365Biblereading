
(() => {
'use strict';

const app = document.getElementById('app');
const page = document.body.dataset.page || 'landing';
const inSub = location.pathname.includes('/pages/') || location.pathname.includes('/auth/');
const base = inSub ? '../' : '';
const url = p => ({
home:base+'index.html',
dashboard:base+'pages/dashboard.html',
study:base+'pages/study.html',
month:base+'pages/month.html',
day:base+'pages/day.html',
quiz:base+'pages/quiz.html',
notes:base+'pages/notes.html',
attendance:base+'pages/attendance.html',
community:base+'pages/community.html',
profile:base+'pages/profile.html',
login:base+'auth/login.html',
register:base+'auth/register.html',
verify:base+'auth/verify.html'
})[p] || base+'index.html';

/* SUPABASE */
const SUPABASE_URL='https://rziqsnbvitjjhxqofvrb.supabase.co';
const SUPABASE_KEY='sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';
let supabaseClient=null;
let currentUser=null;

async function loadSupabase(){
if(window.supabase?.createClient)return;
return new Promise((resolve,reject)=>{
const existing=document.querySelector('script[data-supabase-library]');
if(existing){
existing.addEventListener('load',resolve,{once:true});
existing.addEventListener('error',()=>reject(new Error('Unable to load Supabase.')),{once:true});
return;
}
const script=document.createElement('script');
script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
script.dataset.supabaseLibrary='true';
script.onload=resolve;
script.onerror=()=>reject(new Error('Unable to load Supabase. Check your internet connection.'));
document.head.appendChild(script);
});
}

async function getSupabase(){
if(supabaseClient)return supabaseClient;
await loadSupabase();
supabaseClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
return supabaseClient;
}

/* BIBLE TRANSLATIONS */
const BIBLE_TRANSLATIONS={
KJV:{name:'King James Authorised Version',id:'de4e12af7f28f599-02'},
NKJV:{name:'New King James Version',id:'63097d2a0a2f7db3-01'},
NIV:{name:'New International Version',id:'78a9f6124f344018-01'},
CEV:{name:'Contemporary English Version',id:'555fef9a6cb31151-01'},
WEB:{name:'World English Bible',id:'9879dbb7cfe39e4d-04'},
YORUBA:{name:'Yoruba Bible',id:'b8d1feac6e94bd74-01'},
IGBO:{name:'Igbo Bible',id:'a36fc06b086699f1-02'},
HAUSA:{name:'Hausa Bible',id:'0ab0c764d56a715d-02'}
};

const bibleState={
translation:'NKJV',
books:[],
currentBook:null,
chapters:[],
currentChapter:null,
loading:false,
requestNumber:0
};

async function bibleRequest(payload){
const response=await fetch(`${SUPABASE_URL}/functions/v1/bible`,{
method:'POST',
headers:{
'apikey':SUPABASE_KEY,
'Authorization':`Bearer ${SUPABASE_KEY}`,
'Content-Type':'application/json'
},
body:JSON.stringify(payload)
});
let result;
try{result=await response.json();}
catch(e){throw new Error('The Bible service returned an invalid response.');}
if(!response.ok)throw new Error(result.error||result.message||'Unable to retrieve Bible content.');
return result;
}

function responseArray(result){
if(Array.isArray(result?.data))return result.data;
if(Array.isArray(result?.data?.books))return result.data.books;
if(Array.isArray(result?.data?.chapters))return result.data.chapters;
if(Array.isArray(result?.books))return result.books;
return [];
}

function responseObject(result){
return result?.data?.id?result.data:result?.data?.chapter||result?.data||result;
}

function escapeHTML(value){
return String(value??'').replace(/[&<>"']/g,char=>({
'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[char]);
}

function escapeAttribute(value){
return String(value??'').replace(/[&<>"']/g,char=>({
'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[char]);
}

/* VERSE-BY-VERSE BIBLE FORMATTING */
function formatBibleContent(html){
const parser=new DOMParser();
const doc=parser.parseFromString(String(html||''),'text/html');

const allowed=new Set([
'P','DIV','SPAN','I','EM','B','STRONG','H1','H2','H3','H4',
'SUP','SUB','BR','HR','SMALL'
]);

function clean(node){
[...node.childNodes].forEach(child=>{
if(child.nodeType===Node.ELEMENT_NODE){
if(!allowed.has(child.tagName)){
const fragment=doc.createDocumentFragment();
while(child.firstChild)fragment.appendChild(child.firstChild);
child.replaceWith(fragment);
return;
}
[...child.attributes].forEach(attr=>child.removeAttribute(attr.name));
clean(child);
}else if(child.nodeType!==Node.TEXT_NODE){
child.remove();
}
});
}
clean(doc.body);

/* Convert API Bible headings into boxed headings. */
doc.querySelectorAll('h1,h2,h3,h4').forEach(heading=>{
heading.classList.add('bible-section-heading');
});

/* API.Bible commonly marks verse numbers with .v spans. */
const verseNodes=[...doc.body.querySelectorAll('span.v, span.verse-number, sup.verse-number')];

if(verseNodes.length){
const verseGroups=[];
let current=null;

[...doc.body.childNodes].forEach(node=>{
if(node.nodeType===Node.ELEMENT_NODE && (
node.matches?.('h1,h2,h3,h4') ||
node.matches?.('.s,.s1,.s2,.section-heading')
)){
current=null;
return;
}

const markers=[];
if(node.nodeType===Node.ELEMENT_NODE){
if(node.matches?.('span.v,span.verse-number,sup.verse-number'))markers.push(node);
markers.push(...node.querySelectorAll?.('span.v,span.verse-number,sup.verse-number')||[]);
}

if(!markers.length){
if(current)current.appendChild(node.cloneNode(true));
else{
const wrapper=doc.createElement('div');
wrapper.className='bible-intro-text';
wrapper.appendChild(node.cloneNode(true));
verseGroups.push(wrapper);
}
return;
}

let working=node.cloneNode(true);
const workingMarkers=[
...(working.nodeType===Node.ELEMENT_NODE && working.matches?.('span.v,span.verse-number,sup.verse-number')?[working]:[]),
...working.querySelectorAll?.('span.v,span.verse-number,sup.verse-number')||[]
];

workingMarkers.forEach(marker=>{
const number=(marker.textContent||'').trim();
if(!/^\d+$/.test(number))return;

const row=doc.createElement('div');
row.className='bible-verse';
const numberEl=doc.createElement('span');
numberEl.className='bible-verse-number';
numberEl.textContent=number;
const textEl=doc.createElement('span');
textEl.className='bible-verse-text';

let sibling=marker.nextSibling;
while(sibling){
const next=sibling.nextSibling;
textEl.appendChild(sibling);
sibling=next;
}
marker.replaceWith(numberEl);
row.appendChild(numberEl);
row.appendChild(textEl);
verseGroups.push(row);
current=row;
});

if(working.nodeType===Node.ELEMENT_NODE && !workingMarkers.length){
if(current)current.querySelector('.bible-verse-text')?.appendChild(working);
}
});

if(verseGroups.length){
doc.body.innerHTML='';
verseGroups.forEach(item=>doc.body.appendChild(item));
}
}

/* Fallback: preserve safe paragraphs and headings. */
doc.body.querySelectorAll('p').forEach(p=>p.classList.add('bible-paragraph'));

return doc.body.innerHTML;
}

function setReaderMessage(message){
const body=document.getElementById('readerBody');
if(body)body.innerHTML=`<div class="reader-loading">${escapeHTML(message)}</div>`;
}

function setReaderLoading(loading){
bibleState.loading=loading;
const body=document.getElementById('readerBody');
if(body&&loading)body.innerHTML='<div class="reader-loading">Loading Bible chapter...</div>';
['bibleBook','bibleChapter','previousChapter','nextChapter'].forEach(id=>{
const el=document.getElementById(id);
if(el)el.disabled=loading;
});
document.querySelectorAll('.translation-tab').forEach(tab=>tab.disabled=loading);
}

function translationLabel(key){
return `${key} — ${BIBLE_TRANSLATIONS[key].name}`;
}

function populateTranslationSelector(){
const tabs=document.getElementById('bibleTranslationTabs');
if(!tabs)return;
tabs.innerHTML=Object.keys(BIBLE_TRANSLATIONS).map(key=>`
<button type="button"
class="translation-tab ${key===bibleState.translation?'active':''}"
data-translation="${key}"
role="tab"
aria-selected="${key===bibleState.translation}">
${key}
</button>`).join('');

tabs.querySelectorAll('.translation-tab').forEach(button=>{
button.addEventListener('click',()=>changeBibleTranslation(button.dataset.translation));
});
}

function getChapterNumber(chapter){
if(!chapter)return null;
if(chapter.number&&String(chapter.number).toLowerCase()!=='intro')return String(chapter.number);
const id=String(chapter.id||'');
const match=id.match(/\.(\d+)$/);
if(match)return match[1];
const reference=String(chapter.reference||'');
const referenceMatch=reference.match(/(\d+)\s*$/);
return referenceMatch?referenceMatch[1]:null;
}

function getReadableChapters(chapters){
return chapters.filter(ch=>{
const number=getChapterNumber(ch);
return number!==null&&number!=='0';
});
}

async function loadBibleBooks(){
const translation=BIBLE_TRANSLATIONS[bibleState.translation];
const result=await bibleRequest({action:'books',bibleId:translation.id});
const booksList=responseArray(result);
if(!booksList.length)throw new Error('No Bible books were returned.');
bibleState.books=booksList;

const select=document.getElementById('bibleBook');
if(select){
select.innerHTML=booksList.map(book=>
`<option value="${escapeAttribute(book.id)}">${escapeHTML(book.name)}</option>`
).join('');
}
return booksList;
}

async function loadBibleChapters(bookId){
const translation=BIBLE_TRANSLATIONS[bibleState.translation];
const book=bibleState.books.find(item=>item.id===bookId);
let chapters=Array.isArray(book?.chapters)?book.chapters:[];

if(!chapters.length){
const result=await bibleRequest({
action:'chapters',
bibleId:translation.id,
bookId
});
chapters=responseArray(result);
}

chapters=getReadableChapters(chapters);
if(!chapters.length)throw new Error('Unable to load chapters for this book.');

bibleState.currentBook=bookId;
bibleState.chapters=chapters;

const select=document.getElementById('bibleChapter');
if(select){
select.innerHTML=chapters.map(ch=>
`<option value="${escapeAttribute(ch.id)}">${escapeHTML(getChapterNumber(ch)||ch.id.split('.').pop())}</option>`
).join('');
}
return chapters;
}

function findDailyChapter(){
const heading=document.querySelector('.chapter-banner p')?.textContent||
document.querySelector('.page-intro p')?.textContent||'Genesis 1';
const match=heading.trim().match(/^(.*?)\s+(\d+)$/);
return match?{bookName:match[1],chapterNumber:match[2]}:{bookName:'Genesis',chapterNumber:'1'};
}

function normalizeBookName(value){
return String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
}

function findBookByName(name){
return bibleState.books.find(book=>normalizeBookName(book.name)===normalizeBookName(name));
}

async function displayBibleChapter(chapterId){
const translation=BIBLE_TRANSLATIONS[bibleState.translation];
const requestId=++bibleState.requestNumber;
setReaderLoading(true);

try{
const result=await bibleRequest({
action:'chapter',
bibleId:translation.id,
chapterId
});
if(requestId!==bibleState.requestNumber)return;

const chapter=responseObject(result);
if(!chapter?.content)throw new Error('This chapter has no readable content.');
bibleState.currentChapter=chapter;

const heading=document.getElementById('readerChapterTitle');
if(heading)heading.textContent=chapter.reference||chapter.id||chapterId;

const body=document.getElementById('readerBody');
if(body){
body.innerHTML=formatBibleContent(chapter.content);
body.style.fontSize=body.style.fontSize||'18px';
}

const copyright=document.getElementById('readerCopyright');
if(copyright){
copyright.textContent=chapter.copyright||'';
copyright.hidden=!chapter.copyright;
}

const chapterSelect=document.getElementById('bibleChapter');
if(chapterSelect){
const option=[...chapterSelect.options].find(item=>item.value===chapterId);
if(option)chapterSelect.value=chapterId;
}

}catch(error){
if(requestId===bibleState.requestNumber)setReaderMessage(error.message||'Unable to load this chapter.');
}finally{
if(requestId===bibleState.requestNumber){
bibleState.loading=false;
['bibleBook','bibleChapter'].forEach(id=>{
const el=document.getElementById(id);
if(el)el.disabled=false;
});
const previous=document.getElementById('previousChapter');
const next=document.getElementById('nextChapter');
if(previous)previous.disabled=!bibleState.currentChapter?.previous?.id;
if(next)next.disabled=!bibleState.currentChapter?.next?.id;
}
}
}

async function openBibleReader(){
const modal=document.getElementById('bibleModal');
if(!modal)return;
modal.classList.add('show');document.documentElement.classList.add('modal-open');document.body.classList.add('modal-open');
setReaderMessage('Preparing Bible reader...');

try{
populateTranslationSelector();
await loadBibleBooks();

const heading=findDailyChapter();
const book=findBookByName(heading.bookName)||bibleState.books[0];
if(!book)throw new Error('The requested Bible book could not be found.');

const chapters=await loadBibleChapters(book.id);
const wanted=chapters.find(ch=>String(getChapterNumber(ch))===String(heading.chapterNumber))||chapters[0];

const bookSelect=document.getElementById('bibleBook');
if(bookSelect)bookSelect.value=book.id;
if(wanted){
const chapterSelect=document.getElementById('bibleChapter');
if(chapterSelect)chapterSelect.value=wanted.id;
await displayBibleChapter(wanted.id);
}
}catch(error){
setReaderMessage(error.message||'Unable to prepare the Bible reader.');
}
}

async function changeBibleTranslation(key){
if(!BIBLE_TRANSLATIONS[key]||key===bibleState.translation)return;

const previousBook=bibleState.books.find(book=>book.id===bibleState.currentBook);
const previousBookName=previousBook?.name||findDailyChapter().bookName;
const currentChapterNumber=getChapterNumber(bibleState.currentChapter)||findDailyChapter().chapterNumber;

bibleState.translation=key;
bibleState.currentChapter=null;
bibleState.chapters=[];
bibleState.currentBook=null;

try{
populateTranslationSelector();
await loadBibleBooks();

const book=findBookByName(previousBookName)||bibleState.books[0];
if(!book)throw new Error('Unable to find this book in the selected translation.');

const chapters=await loadBibleChapters(book.id);
const target=chapters.find(ch=>String(getChapterNumber(ch))===String(currentChapterNumber))||chapters[0];

const bookSelect=document.getElementById('bibleBook');
if(bookSelect)bookSelect.value=book.id;

if(target){
const chapterSelect=document.getElementById('bibleChapter');
if(chapterSelect)chapterSelect.value=target.id;
await displayBibleChapter(target.id);
}
}catch(error){
setReaderMessage(error.message||'Unable to switch translation.');
}
}

async function changeBibleBook(bookId){
try{
const chapters=await loadBibleChapters(bookId);
if(chapters[0]){
const select=document.getElementById('bibleChapter');
if(select)select.value=chapters[0].id;
await displayBibleChapter(chapters[0].id);
}
}catch(error){setReaderMessage(error.message||'Unable to load this book.');}
}

async function navigateBibleChapter(direction){
const chapter=bibleState.currentChapter;
if(!chapter)return;
const target=direction==='next'?chapter.next?.id:chapter.previous?.id;
if(!target)return;

try{
const bookId=target.split('.')[0];
if(bookId!==bibleState.currentBook){
await loadBibleChapters(bookId);
const bookSelect=document.getElementById('bibleBook');
if(bookSelect)bookSelect.value=bookId;
}
const chapterSelect=document.getElementById('bibleChapter');
if(chapterSelect)chapterSelect.value=target;
await displayBibleChapter(target);
}catch(error){setReaderMessage(error.message||'Unable to navigate to that chapter.');}
}

/* THEME */
function currentLogoPath(){
const mode=document.documentElement.dataset.theme||localStorage.getItem('dw-theme')||'light';
return `${base}assets/${mode==='dark'?'logo1.png':'logo2.png'}`;
}
function refreshThemeLogos(){
const src=currentLogoPath();
document.querySelectorAll('[data-theme-logo]').forEach(img=>img.src=src);
}
function theme(){
let t=localStorage.getItem('dw-theme')||'light';
document.documentElement.dataset.theme=t;
refreshThemeLogos();
const button=document.getElementById('themeToggle');
if(!button)return;
button.setAttribute('aria-label',t==='dark'?'Switch to light mode':'Switch to dark mode');
button.setAttribute('aria-pressed',t==='dark'?'true':'false');
button.onclick=()=>{
t=document.documentElement.dataset.theme==='dark'?'light':'dark';
document.documentElement.dataset.theme=t;
localStorage.setItem('dw-theme',t);
refreshThemeLogos();
button.setAttribute('aria-label',t==='dark'?'Switch to light mode':'Switch to dark mode');
button.setAttribute('aria-pressed',t==='dark'?'true':'false');
};
}

const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
const monthStyles=['#9a4514,#401b09','#005440,#002d25','#075a55,#002f2d','#456719,#1d3009','#86500f,#3c1d08','#a53616,#43180b','#46413d,#201e1c','#244d79,#102944','#6a3c76,#2c1839','#7b4c20,#35200d','#245b66,#102c36','#385c35,#1c321d'];

const books=[['Genesis',50],['Exodus',40],['Leviticus',27],['Numbers',36],['Deuteronomy',34],['Joshua',24],['Judges',21],['Ruth',4],['1 Samuel',31],['2 Samuel',24],['1 Kings',22],['2 Kings',25],['1 Chronicles',29],['2 Chronicles',36],['Ezra',10],['Nehemiah',13],['Esther',10],['Job',42],['Psalms',150],['Proverbs',31],['Ecclesiastes',12],['Song of Solomon',8],['Isaiah',66],['Jeremiah',52],['Lamentations',5],['Ezekiel',48],['Daniel',12],['Hosea',14],['Joel',3],['Amos',9],['Obadiah',1],['Jonah',4],['Micah',7],['Nahum',3],['Habakkuk',3],['Zephaniah',3],['Haggai',2],['Zechariah',14],['Malachi',4],['Matthew',28],['Mark',16],['Luke',24],['John',21],['Acts',28],['Romans',16],['1 Corinthians',16],['2 Corinthians',13],['Galatians',6],['Ephesians',6],['Philippians',4],['Colossians',4],['1 Thessalonians',5],['2 Thessalonians',3],['1 Timothy',6],['2 Timothy',4],['Titus',3],['Philemon',1],['Hebrews',13],['James',5],['1 Peter',5],['2 Peter',3],['1 John',5],['2 John',1],['3 John',1],['Jude',1],['Revelation',22]];

function chapterAt(n){
let k=n;
for(const [book,count] of books){
if(k<=count)return `${book} ${k}`;
k-=count;
}
return 'End of reading plan';
}

function rangeForMonth(i){
const start=new Date(2027,i,1),days=new Date(2027,i+1,0).getDate();
const readings=Array.from({length:days},(_,d)=>chapterAt(Math.floor((new Date(2027,i,d+1)-new Date(2027,0,1))/86400000)+1));
return `${readings[0]||'Genesis 1'} → ${readings[readings.length-1]||'Genesis 1'} · ${days} days`;
}

const icon={
home:'<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/></svg>',
study:'<svg viewBox="0 0 24 24"><path d="M3 5.5A3.5 3.5 0 0 1 6.5 2H12v19H6.5A3.5 3.5 0 0 0 3 24zM21 5.5A3.5 3.5 0 0 0 17.5 2H12v19h5.5a3.5 3.5 0 0 1 3.5 2z"/></svg>',
notes:'<svg viewBox="0 0 24 24"><path d="M6 3h12a2 2 0 0 1 2 2v16H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm3 5h7m-7 4h7m-7 4h5"/></svg>',
attendance:'<svg viewBox="0 0 24 24"><path d="M8 4h11a2 2 0 0 1 2 2v15H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1m2-2h6v5H8zM7 13l2 2 4-4"/></svg>',
community:'<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 4.8a3.5 3.5 0 0 1 0 6.4m2 3a5.5 5.5 0 0 1 4 5.3V21"/></svg>',
profile:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>'
};

const titles={dashboard:'Home',study:'Bible Study',month:'January 2027',day:'Daily Study',quiz:'Daily Quiz',notes:'My Notes',attendance:'Attendance',community:'Community',profile:'Profile'};

function navLink(key,label){
const navIcon=icon[key]||(key==='dashboard'?icon.home:'');
return `<a class="nav-link ${page===key?'active':''}" href="${url(key)}">${navIcon}<span>${label}</span></a>`;
}

function shell(content){
const nav=[['dashboard','Home'],['study','Study'],['notes','Notes'],['attendance','Attend'],['community','Community']];
app.innerHTML=`<div class="app-layout"><aside class="sidebar"><a class="brand" href="${url('home')}"><img data-theme-logo src="${base}assets/logo2.png" alt="365 Bible Reading"></a><div class="nav-caption">YOUR SPACE</div><nav>${nav.map(x=>navLink(...x)).join('')}</nav><a class="profile-shortcut" href="${url('profile')}"><span class="avatar-placeholder">${icon.profile}</span><span><b>My profile</b><small>Account settings</small></span></a></aside><main class="main"><header class="topbar"><a class="top-brand-mobile" href="${url('home')}" aria-label="Return to homepage"><img data-theme-logo src="${base}assets/logo2.png" alt="365 Bible Reading"></a><div class="top-title">${titles[page]||'365 Bible Reading'}</div><div class="top-actions"><button class="theme-toggle" id="themeToggle" aria-label="Switch colour theme"><span class="sun">☼</span><span class="moon">☾</span></button><a class="top-avatar" href="${url('profile')}" aria-label="Open profile"><span>${icon.profile}</span></a><button class="secondary-btn top-logout" id="topLogoutButton" type="button">Log out</button></div></header><section class="content">${content}</section></main><nav class="bottom-nav">${nav.map(x=>navLink(...x)).join('')}</nav></div>`;
theme();
}

/* PUBLIC HOMEPAGE */
function landing(){
return `<div class="public-nav"><a class="brand" href="${url('home')}"><img data-theme-logo src="assets/logo2.png" alt="365 Bible Reading"></a><div id="publicAuthActions"><button class="theme-toggle" id="themeToggle" type="button" aria-label="Switch colour theme"><span class="sun">☼</span><span class="moon">☾</span></button><a class="login-link" href="${url('login')}">Log in</a><a class="primary-btn" href="${url('register')}">Create account</a></div></div><main class="public-main"><section class="public-hero"><div class="public-copy"><span class="eyebrow">A 365-DAY JOURNEY THROUGH SCRIPTURE</span><h1>Grow deeper in God's Word, one day at a time.</h1><p>Make space for Scripture every day. Read a chapter, understand its message, reflect honestly and grow alongside a community of fellow readers.</p><div class="hero-actions" id="publicHeroAuthActions"><a class="primary-btn" href="${url('register')}">Create your account <span>→</span></a><a class="secondary-btn" href="${url('login')}">I already have an account</a></div><div class="trust-line"><span>365 daily readings</span><span>·</span><span>Personal reflections</span><span>·</span><span>Grow together</span></div></div><div class="public-image"><img src="https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=1100&auto=format&fit=crop&q=85" alt="An open Bible in warm natural light"></div></section><section class="card verse-card public-verse-card"><div class="section-heading"><h2>Bible Verse of the Day</h2></div><blockquote id="homeVerseText">Loading today’s Scripture...</blockquote><div class="verse-reference-box" id="homeVerseReference">Loading...</div><div class="hero-actions"><button class="secondary-btn" type="button" id="copyHomeVerse">Copy verse</button><button class="secondary-btn" type="button" id="shareHomeVerse">Share verse</button></div></section><section class="public-features"><div><span class="feature-icon">${icon.study}</span><h3>Daily Bible study</h3><p>Follow a clear, chapter-by-chapter reading journey through the Bible.</p></div><div><span class="feature-icon">${icon.notes}</span><h3>Personal notes</h3><p>Keep your private insights, questions and lessons in one place.</p></div><div><span class="feature-icon">${icon.community}</span><h3>A growing community</h3><p>Share encouragement and learn from a community of fellow readers.</p></div></section><section class="public-community"><div><span class="eyebrow">GROW TOGETHER</span><h2>A shared journey through God's Word</h2><p>Registered members can choose to share written reflections with the community. Public reflections can be explored without an account.</p></div><div class="empty-reflections"><span class="feature-icon">${icon.community}</span><b>Community reflections</b><div id="communityList">Loading reflections...</div><a class="secondary-btn" href="${url('community')}">Explore community</a></div></section></main><footer class="public-footer"><a class="brand" href="${url('home')}"><img data-theme-logo src="assets/logo2.png" alt="365 Bible Reading"></a><span>2027 Bible Study Journey</span></footer>`;
}

function dashboard(){
return `<div class="welcome"><div><div class="eyebrow">YOUR 2027 BIBLE STUDY JOURNEY</div><h1>Welcome back</h1><p>Make a little room for God's Word today.</p></div><span class="date-pill">365 days in the Word</span></div><div class="stats"><article class="card stat"><span class="stat-symbol">${icon.study}</span><div><small>Studies completed</small><strong id="dashboardCompleted">0 <em>/ 365</em></strong></div></article><article class="card stat"><span class="stat-symbol">${icon.attendance}</span><div><small>Attendance streak</small><strong id="dashboardStreak">0 days</strong></div></article><article class="card stat"><span class="stat-symbol">${icon.notes}</span><div><small>My reflections</small><strong id="dashboardNotes">0</strong></div></article></div><div class="home-grid"><div class="main-stack"><section class="hero"><div class="hero-image"></div><div class="hero-content"><span class="hero-kicker">YOUR DAILY ENCOUNTER</span><h2>Grow deeper<br>in the Word.</h2><p>Today's reading is waiting for you. Take a moment, be still, and let Scripture speak.</p><a class="white-btn" href="${url('study')}">Explore Bible study</a></div></section><section class="card progress-card"><div class="section-heading"><h2>Your reading journey</h2><span class="soft-tag">2027 plan</span></div><p>Your progress will appear here as you complete daily studies.</p><div class="progress-meta"><span>Overall progress</span><b id="dashboardPercent">0%</b></div><div class="progress"><i id="dashboardProgress" style="width:0%"></i></div><div class="muted-row"><span id="dashboardProgressText">0 of 365 daily studies completed</span><a href="${url('attendance')}">View attendance →</a></div></section><section class="card verse-card"><div class="section-heading"><h2>Bible Verse of the Day</h2></div><blockquote id="dashboardVerseText">Loading today’s Scripture...</blockquote><div class="verse-reference-box" id="dashboardVerseReference">Loading...</div></section></div><div class="side-stack"><section class="card consistency"><div class="section-heading"><h2>Your consistency</h2><span class="soft-tag">Your journey</span></div><strong class="streak-number" id="dashboardStreakLarge">0 <small>day streak</small></strong><p>Your attendance history will build here.</p><div class="week">${['M','T','W','T','F','S','S'].map(d=>`<span>${d}</span>`).join('')}</div></section><section class="card community-card"><div class="section-heading"><h2>Community reflections</h2><a href="${url('community')}">Explore</a></div><div class="empty-inline">View shared reflections from the community.</div></section></div></div>`;
}

function study(){
const now=new Date(),testAccess=(currentUser?.email||'').toLowerCase()==='joshuaiyanu249@gmail.com',active=testAccess?11:(now.getFullYear()===2027?now.getMonth():-1);
return `<div class="page-intro"><span class="eyebrow">YOUR 2027 READING PLAN</span><h1>Choose a month</h1><p>Read through the Bible in order, one chapter each day.</p></div><div class="month-list">${months.map((m,i)=>{const state=(i<=active||((currentUser?.email||'').toLowerCase()==='joshuaiyanu249@gmail.com'))?'available':'locked';return `<a class="month-row ${state}" style="--month-gradient:linear-gradient(105deg,${monthStyles[i]})" href="${state==='available'?url('month')+'?m='+i:'#'}" data-month="${i}" ${state==='locked'?'aria-disabled="true"':''}><div class="month-row-main"><div class="month-title-line"><h2>${m}</h2><span class="month-status">${state==='available'?'✓ Available':'♙ Not started'}</span></div><p>${rangeForMonth(i)}</p></div><span class="month-chevron">›</span></a>`}).join('')}</div><div class="notice"><span>ⓘ</span><p>Each month opens at 12:00 AM Africa/Lagos time. Once unlocked, it stays available.</p></div>`;
}

function month(){
const params=new URLSearchParams(location.search),rawMonth=Number(params.get('m')||0),mi=Number.isFinite(rawMonth)?Math.max(0,Math.min(11,rawMonth)):0,m=months[mi]||months[0],days=new Date(2027,mi+1,0).getDate();
return `<div class="page-intro"><a class="back-link" href="${url('study')}">← All months</a><span class="eyebrow">2027 BIBLE READING PLAN</span><h1>${m} 2027</h1><p>${rangeForMonth(mi)}</p></div><div class="day-list">${Array.from({length:days},(_,d)=>{let date=new Date(2027,mi,d+1),isToday=new Date().toDateString()===date.toDateString(),available=(new Date()>=date)||((currentUser?.email||'').toLowerCase()==='joshuaiyanu249@gmail.com');let ref=chapterAt(Math.floor((date-new Date(2027,0,1))/86400000)+1);return `<a class="day-row ${available?'day-open':'day-locked'}" href="${available?url('day')+'?m='+mi+'&d='+(d+1):'#'}" ${available?'':'aria-disabled="true"'}><span class="day-number">${String(d+1).padStart(2,'0')}</span><span class="day-detail"><b>${m} ${d+1}</b><small>${ref}</small></span><span class="day-status">${available?(isToday?'Today · Read →':'Available →'):'Locked'}</span></a>`}).join('')}</div><div class="notice"><span>♙</span><p>Future daily sessions unlock at midnight Africa/Lagos time. Previous sessions remain available.</p></div>`;
}

function day(){
const {mi,d,chapter:ref}=getStudyDetails();
const dayNumber=Math.floor((new Date(2027,mi,d)-new Date(2027,0,1))/86400000)+1;
return `<div class="page-intro"><a class="back-link" href="${url('month')}?m=${mi}">← ${months[mi]} readings</a><span class="eyebrow">DAY ${dayNumber} · ${months[mi].toUpperCase()} ${d}, 2027</span><h1>Today's Bible study</h1><p>${escapeHTML(ref)} · Daily chapter reading</p></div>
<section class="chapter-banner"><div><span class="banner-label">TODAY'S SCRIPTURE</span><h2>${months[mi]} ${d}</h2><p>${escapeHTML(ref)}</p><button class="white-btn" id="openBible">Read ${escapeHTML(ref)} <span>→</span></button></div><div class="banner-art">${icon.study}</div></section>
<div class="lesson-layout"><div class="lesson-main">
<article class="card"><div class="section-heading"><h2>Chapter overview</h2><span class="soft-tag">${escapeHTML(ref)}</span></div><div id="dailyChapterOverview">Loading the chapter from Scripture...</div></article>
<article class="card"><div class="section-heading"><h2>Key verse</h2><span class="soft-tag">${escapeHTML(ref)}</span></div><blockquote class="key-verse" id="dailyKeyVerse">Loading key verse...</blockquote><small class="muted" id="dailyKeyVerseReference">King James Version</small></article>
<article class="card"><div class="section-heading"><h2>Study and understanding</h2><span class="soft-tag">${escapeHTML(ref)}</span></div><div id="dailyStudyExplanation">Loading chapter study...</div></article>
<article class="card"><div class="section-heading"><h2>Reflection questions</h2><span class="soft-tag">Take time to reflect</span></div><div id="dailyReflectionQuestions">Loading reflection questions...</div></article>
<article class="card"><div class="section-heading"><h2>My private notes</h2><span class="soft-tag">Private</span></div><textarea class="field" id="dailyNote" rows="4" placeholder="Write what stood out to you..."></textarea><button class="secondary-btn" id="saveDailyNote">Save note</button></article>
<article class="card"><div class="section-heading"><h2>Daily quiz</h2><span class="soft-tag">Chapter-based questions</span></div><p>Test your understanding of ${escapeHTML(ref)}. You need at least 70% to pass.</p><a class="primary-btn" href="${url('quiz')}?m=${mi}&d=${d}">Start daily quiz →</a></article>
<article class="card attendance-panel"><div><h2>Have you completed today's study?</h2><p>Mark your attendance after completing the reading and reflection.</p></div><button class="primary-btn" id="markAttendance">✓ Done – Mark My Attendance</button></article>
</div><aside class="lesson-side card"><h2>Today's study</h2><div class="side-item"><span>01</span><div><b>Read the chapter</b><small>${escapeHTML(ref)}</small></div></div><div class="side-item"><span>02</span><div><b>Understand the passage</b><small>Chapter overview and context</small></div></div><div class="side-item"><span>03</span><div><b>Reflect</b><small>Consider the questions</small></div></div><div class="side-item"><span>04</span><div><b>Take the quiz</b><small>Questions from this chapter</small></div></div></aside></div>
<div class="modal-backdrop" id="bibleModal"><section class="reader-modal" role="dialog" aria-modal="true" aria-label="Bible reader"><header class="reader-head"><div><span class="eyebrow">HOLY BIBLE</span><h2 id="readerChapterTitle">${escapeHTML(ref)}</h2></div><button class="close-reader" id="closeBible" aria-label="Close Bible reader">×</button></header><div class="translation-tabs" id="bibleTranslationTabs" role="tablist" aria-label="Bible translations"></div><div class="bible-selectors"><label>Book<select id="bibleBook"><option>Loading books...</option></select></label><label>Chapter<select id="bibleChapter"><option>1</option></select></label></div><div class="reader-tools"><label>Font<select id="readerFont"><option value="Ranade">Ranade</option><option value="Georgia">Georgia</option><option value="Arial">Arial</option><option value="Verdana">Verdana</option><option value="Palatino Linotype">Palatino Linotype</option><option value="Times New Roman">Times New Roman</option><option value="Trebuchet MS">Trebuchet MS</option><option value="Tahoma">Tahoma</option><option value="Garamond">Garamond</option><option value="Courier New">Courier New</option></select></label><label>Text<button type="button" id="fontDown">−</button><b id="fontSize">18</b><button type="button" id="fontUp">+</button></label><label>Highlight<input type="color" id="highlightColor" value="#ffe27a"></label></div><div class="reader-body" id="readerBody"><div class="reader-loading">Open the reader to load Scripture.</div></div><div id="readerCopyright" class="reader-copyright" hidden></div><footer class="reader-footer"><div class="reader-navigation"><button type="button" class="secondary-btn" id="previousChapter" disabled>← Previous</button><button type="button" class="secondary-btn" id="nextChapter" disabled>Next →</button></div><span>Tap a verse to bookmark it. Select text to highlight it.</span><button class="secondary-btn" id="readerDone">Done</button></footer></section></div>`;
}

/* CHAPTER-SPECIFIC QUIZ QUESTIONS ARE GENERATED FROM THE ASSIGNED PASSAGE */
let activeQuizQuestions=[];
function quiz(){
const {mi,d,chapter}=getStudyDetails();
return `<div class="page-intro"><a class="back-link" href="${url('day')}?m=${mi}&d=${d}">← Back to daily study</a><span class="eyebrow">${escapeHTML(chapter).toUpperCase()} · DAILY ASSESSMENT</span><h1>Test your understanding</h1><p>Questions from today's assigned chapter · Pass mark: 70%.</p></div><div id="quizLoading" class="card">Preparing questions from ${escapeHTML(chapter)}...</div><form id="quizForm" class="quiz-list" hidden></form><div id="quizResult" class="result-modal" hidden></div>`;
}

/* OTHER PAGES */
function generic(){
if(page==='notes')return `<div class="page-intro"><h1>My Notes</h1><p>Your private thoughts and discoveries from Scripture.</p></div><div class="card"><label class="form-label">Study reference</label><input class="field" id="noteReference" placeholder="e.g. Genesis 1"><label class="form-label">Your note</label><textarea class="field" id="noteContent" rows="7" placeholder="Write your thoughts here..."></textarea><button class="primary-btn" id="saveNote">Save note</button></div><div id="notesList"></div>`;

if(page==='attendance')return `<div class="page-intro"><h1>My Attendance</h1><p>Your study attendance history.</p></div><div class="stats"><div class="card stat"><span class="stat-symbol">${icon.attendance}</span><div><small>Days attended</small><strong id="attendanceCount">0 / 365</strong></div></div><div class="card stat"><span class="stat-symbol">↗</span><div><small>Current streak</small><strong id="attendanceStreak">0 days</strong></div></div><div class="card stat"><span class="stat-symbol">%</span><div><small>Attendance rate</small><strong id="attendanceRate">0%</strong></div></div></div><div class="card"><h2>Attendance history</h2><div id="attendanceHistory" class="muted">Loading attendance...</div></div>`;

if(page==='community')return `<div class="page-intro"><h1>Community</h1><p>Read public reflections and share what stood out in your study.</p></div><div class="card" id="communityComposer" hidden><h2>Share a reflection</h2><label class="form-label" for="communityReference">Study reference</label><input class="field" id="communityReference" placeholder="e.g. Genesis 1" required><label class="form-label" for="communityContent">Your reflection</label><textarea class="field" id="communityContent" rows="5" placeholder="Share what you learned..." required></textarea><button class="primary-btn" id="publishReflection" type="button">Share reflection</button></div><div class="card" id="communityJoinPrompt" hidden><h2>Join the conversation</h2><p>Create an account or log in to share your own Bible reflections.</p><a class="primary-btn" href="${url('register')}">Create account</a> <a class="secondary-btn" href="${url('login')}">Log in</a></div><div class="card"><h2>Community reflections</h2><div id="communityList">Loading reflections...</div></div>`;

return `<div class="page-intro"><h1>Profile settings</h1><p>Manage your personal information and account preferences.</p></div><div class="card profile-form"><div class="avatar-placeholder large">${icon.profile}</div><label class="form-label">Full name</label><input class="field" id="profileFullName" placeholder="Your full name"><label class="form-label">Username</label><input class="field" id="profileUsername" placeholder="Choose a unique username"><label class="form-label">Email address</label><input class="field" id="profileEmail" type="email" placeholder="you@example.com" disabled><button class="primary-btn" id="saveProfile">Save changes</button><hr><button class="secondary-btn" id="logoutButton" type="button">Log out</button></div><section class="card profile-community-card"><div class="section-heading"><h2>Community reflections</h2><a href="${url('community')}">Explore community →</a></div><div id="communityList">Loading reflections...</div></section>`;
}

/* AUTH PAGES */
function authForm(kind){
const reg=kind==='register';
return `<main class="auth-wrap"><a class="brand" href="${url('home')}"><img data-theme-logo src="${base}assets/logo2.png" alt="365 Bible Reading"></a><button class="theme-toggle auth-theme-toggle" id="themeToggle" type="button" aria-label="Switch colour theme"><span class="sun">☼</span><span class="moon">☾</span></button><section class="auth-card"><h1>${reg?'Create your account':'Log in to your account'}</h1><p>${reg?'Create an account to access daily studies, notes, attendance and the community.':'Continue your Bible study journey.'}</p><form id="authForm">${reg?`<label class="form-label">Full name</label><input class="field" name="full_name" id="authFullName" required autocomplete="name" placeholder="Your full name"><label class="form-label">Username</label><input class="field" name="username" id="authUsername" required autocomplete="username" minlength="3" placeholder="Choose a username">`:''}<label class="form-label">Email address</label><input class="field" name="email" type="email" required autocomplete="email" placeholder="you@example.com"><label class="form-label">Password</label><input class="field" name="password" type="password" required autocomplete="${reg?'new-password':'current-password'}" minlength="6" placeholder="Enter your password"><p id="authMessage" class="auth-message" role="alert" hidden></p><button class="primary-btn full-btn" id="authSubmit" type="submit">${reg?'Create account':'Log in'}</button></form><div class="auth-switch">${reg?'Already have an account?':'New to the study?'} <a href="${url(reg?'login':'register')}">${reg?'Log in':'Create an account'}</a></div></section></main>`;
}

/* VERIFICATION PAGE — SIX-DIGIT SETTINGS PRESERVED */
function verificationPage(){
const email=new URLSearchParams(location.search).get('email')||sessionStorage.getItem('dw-pending-email')||'';
return `<main class="auth-wrap"><a class="brand" href="${url('home')}"><img data-theme-logo src="${base}assets/logo2.png" alt="365 Bible Reading"></a><button class="theme-toggle auth-theme-toggle" id="themeToggle" type="button" aria-label="Switch colour theme"><span class="sun">☼</span><span class="moon">☾</span></button><section class="auth-card"><div class="feature-icon" style="margin-bottom:18px">✉</div><h1>Verify your email</h1><p>We've sent a six-digit verification code to your email address. Enter the code below to activate your account.</p><form id="verifyForm"><label class="form-label">Email address</label><input class="field" id="verifyEmail" type="email" value="${escapeAttribute(email)}" required autocomplete="email" placeholder="you@example.com"><label class="form-label">Verification code</label><input class="field" id="otpCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" minlength="6" pattern="[0-9]{6}" required placeholder="Enter 6-digit code"><p id="verifyMessage" class="auth-message" role="alert" hidden></p><button class="primary-btn full-btn" id="verifySubmit" type="submit">Verify email</button></form><div class="auth-switch">Didn't receive the code? <button type="button" class="secondary-btn" id="resendCode">Resend code</button></div><div class="auth-switch"><a href="${url('login')}">Back to login</a></div></section></main>`;
}

/* MESSAGES */
window.previewMessage=m=>toast(m);
function toast(message){
let el=document.createElement('div');
el.className='toast';
el.textContent=message;
document.body.appendChild(el);
setTimeout(()=>el.classList.add('visible'),20);
setTimeout(()=>{el.classList.remove('visible');setTimeout(()=>el.remove(),300)},3200);
}
function showAuthMessage(message,isError=true){
const box=document.getElementById('authMessage');
if(!box)return;
box.hidden=false;box.textContent=message;
box.classList.toggle('error',isError);box.classList.toggle('success',!isError);
}
function showVerifyMessage(message,isError=true){
const box=document.getElementById('verifyMessage');
if(!box)return;
box.hidden=false;box.textContent=message;
box.classList.toggle('error',isError);box.classList.toggle('success',!isError);
}
function friendlyAuthError(error){
const message=(error?.message||'').toLowerCase();
if(message.includes('invalid login credentials'))return 'The email address or password is incorrect.';
if(message.includes('user already registered'))return 'An account with this email address already exists.';
if(message.includes('password should be at least'))return 'Your password must contain at least 6 characters.';
if(message.includes('username')||message.includes('duplicate key'))return 'This username may already be taken. Please choose another one.';
if(message.includes('email not confirmed'))return 'Please verify your email address using the six-digit code we sent you.';
if(message.includes('token has expired')||message.includes('otp expired'))return 'This verification code has expired. Request a new code and try again.';
if(message.includes('invalid')&&message.includes('otp'))return 'The verification code is incorrect. Check the code and try again.';
if(message.includes('network'))return 'A network error occurred. Check your internet connection and try again.';
return error?.message||'Something went wrong. Please try again.';
}

/* AUTH SUBMISSION */
async function handleAuthSubmit(event){
event.preventDefault();
const form=event.currentTarget;
const button=document.getElementById('authSubmit');
const formData=new FormData(form);
const email=String(formData.get('email')||'').trim().toLowerCase();
const password=String(formData.get('password')||'');
const isRegister=page==='register';

if(!email||!password){showAuthMessage('Please enter your email address and password.');return;}

if(isRegister){
const fullName=String(formData.get('full_name')||'').trim();
const username=String(formData.get('username')||'').trim().toLowerCase();
if(!fullName||!username){showAuthMessage('Please enter your full name and username.');return;}
if(username.length<3){showAuthMessage('Your username must contain at least 3 characters.');return;}
if(!/^[a-z0-9_.]+$/.test(username)){showAuthMessage('Use only lowercase letters, numbers, underscores or full stops in your username.');return;}
}

button.disabled=true;
button.textContent=isRegister?'Creating account...':'Logging in...';

try{
const sb=await getSupabase();
let result;
if(isRegister){
const fullName=String(formData.get('full_name')||'').trim();
const username=String(formData.get('username')||'').trim().toLowerCase();
result=await sb.auth.signUp({email,password,options:{data:{full_name:fullName,username}}});
}else result=await sb.auth.signInWithPassword({email,password});

if(result.error)throw result.error;

if(isRegister){
if(result.data.session){
showAuthMessage('Your account has been created successfully. Redirecting...',false);
setTimeout(()=>location.href=url('dashboard'),700);
}else{
sessionStorage.setItem('dw-pending-email',email);
location.href=url('verify')+'?email='+encodeURIComponent(email);
}
}else{
showAuthMessage('Login successful. Redirecting to your dashboard...',false);
setTimeout(()=>location.href=url('dashboard'),500);
}
}catch(error){
showAuthMessage(friendlyAuthError(error));
button.disabled=false;
button.textContent=isRegister?'Create account':'Log in';
}
}

/* VERIFY OTP — DO NOT CHANGE */
async function handleOtpVerification(event){
event.preventDefault();
const button=document.getElementById('verifySubmit');
const email=document.getElementById('verifyEmail')?.value.trim().toLowerCase()||'';
const token=document.getElementById('otpCode')?.value.trim()||'';
if(!email){showVerifyMessage('Please enter the email address you registered with.');return;}
if(!/^[0-9]{6}$/.test(token)){showVerifyMessage('Enter the six-digit verification code.');return;}
button.disabled=true;button.textContent='Verifying...';
try{
const sb=await getSupabase();
const {data,error}=await sb.auth.verifyOtp({email,token,type:'signup'});
if(error)throw error;
if(!data.session)throw new Error('Verification was successful, but no login session was created. Please log in.');
sessionStorage.removeItem('dw-pending-email');
showVerifyMessage('Your email has been verified successfully. Redirecting to your dashboard...',false);
setTimeout(()=>location.replace(url('dashboard')),900);
}catch(error){
showVerifyMessage(friendlyAuthError(error));
button.disabled=false;button.textContent='Verify email';
}
}

async function handleResendCode(){
const button=document.getElementById('resendCode');
const email=document.getElementById('verifyEmail')?.value.trim().toLowerCase()||'';
if(!email){showVerifyMessage('Enter your email address first.');return;}
button.disabled=true;button.textContent='Sending...';
try{
const sb=await getSupabase();
const {error}=await sb.auth.resend({type:'signup',email});
if(error)throw error;
sessionStorage.setItem('dw-pending-email',email);
showVerifyMessage('A new verification code has been sent. Check your inbox.',false);
}catch(error){showVerifyMessage(friendlyAuthError(error));}
finally{button.disabled=false;button.textContent='Resend code';}
}

/* DATABASE HELPERS */
function getStudyDetails(){
const params=new URLSearchParams(location.search);
const rawMonth=Number(params.get('m')||0),rawDay=Number(params.get('d')||1);
const mi=Number.isFinite(rawMonth)?Math.max(0,Math.min(11,rawMonth)):0;
const d=Number.isFinite(rawDay)?Math.max(1,Math.min(new Date(2027,mi+1,0).getDate(),rawDay)):1;
const date=new Date(2027,mi,d);
const studyDate=`2027-${String(mi+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
return {mi,d,studyDate,chapter:chapterAt(Math.floor((date-new Date(2027,0,1))/86400000)+1)};
}


/* DAILY PASSAGE DATA: USE THE SAME BIBLE API AS THE READER */
async function fetchChapterData(reference,translationKey='KJV'){
const match=String(reference||'').match(/^(.+?)\s+(\d+)$/);
if(!match)throw new Error('The assigned Bible reference is invalid.');
const translation=BIBLE_TRANSLATIONS[translationKey]||BIBLE_TRANSLATIONS.KJV;
const result=await bibleRequest({action:'books',bibleId:translation.id});
const list=responseArray(result);
const book=list.find(item=>normalizeBookName(item.name)===normalizeBookName(match[1]));
if(!book)throw new Error(`Could not find ${match[1]} in the selected Bible.`);
let chapters=Array.isArray(book.chapters)?book.chapters:[];
if(!chapters.length){const chapterResult=await bibleRequest({action:'chapters',bibleId:translation.id,bookId:book.id});chapters=responseArray(chapterResult);}
const selected=getReadableChapters(chapters).find(item=>String(getChapterNumber(item))===String(match[2]));
if(!selected)throw new Error(`Could not find ${reference}.`);
const contentResult=await bibleRequest({action:'chapter',bibleId:translation.id,chapterId:selected.id});
const chapter=responseObject(contentResult);
if(!chapter?.content)throw new Error(`The text for ${reference} could not be loaded.`);
const doc=new DOMParser().parseFromString(String(chapter.content),'text/html');
const verses=[];
const markerSelector='span.v,span.verse-number,sup.verse-number';
const markers=[...doc.querySelectorAll(markerSelector)];
markers.forEach((marker,index)=>{
const raw=marker.getAttribute('data-number')||marker.textContent;
const number=Number(String(raw).trim());
if(!Number.isFinite(number)||number<1)return;
const parent=marker.parentElement;
let text='';
if(parent){
const range=doc.createRange();
try{
range.setStartAfter(marker);
const next=markers.slice(index+1).find(m=>m.parentElement===parent);
if(next)range.setEndBefore(next);else range.setEnd(parent,parent.childNodes.length);
text=range.toString();
}catch(error){}
}
text=String(text).replace(/\s+/g,' ').trim();
if(text&&!verses.some(v=>v.number===number))verses.push({number,text});
});
if(!verses.length){
const plain=doc.body.textContent.replace(/\s+/g,' ').trim();
if(plain)verses.push({number:1,text:plain});
}
return {reference:chapter.reference||reference,content:chapter.content,verses,translation:translation.name};
}

function todayPlanReference(){
const now=new Date();
if(now.getFullYear()!==2027)return 'Genesis 1';
const dayOfYear=Math.floor((new Date(now.getFullYear(),now.getMonth(),now.getDate())-new Date(2027,0,1))/86400000)+1;
return dayOfYear>=1&&dayOfYear<=365?chapterAt(dayOfYear):'Genesis 1';
}

function selectKeyVerse(verses){
const preferred=/\b(god|lord|faith|love|mercy|grace|wisdom|trust|hope|salvation|peace|spirit|pray|word|promise|righteous)\b/i;
return [...verses].sort((a,b)=>{
const score=v=>(preferred.test(v.text)?3:0)+Math.min(v.text.length,220)/220;
return score(b)-score(a);
})[0]||verses[0];
}

async function loadHomepageVerse(){
const homeText=document.getElementById('homeVerseText');
const dashText=document.getElementById('dashboardVerseText');
if(!homeText&&!dashText)return;
const homeRef=document.getElementById('homeVerseReference');
const dashRef=document.getElementById('dashboardVerseReference');

try{
const passage=await fetchChapterData(todayPlanReference(),'NKJV');
const verse=selectKeyVerse(passage.verses);
if(!verse)throw new Error('No verse was returned.');
const quote=`“${verse.text}”`;
const reference=`${passage.reference}:${verse.number} (NKJV)`;
if(homeText)homeText.textContent=quote;
if(dashText)dashText.textContent=quote;
if(homeRef)homeRef.textContent=reference;
if(dashRef)dashRef.textContent=reference;

const shareText=`Bible Verse of the Day\n\n${quote}\n\n${reference}\n\n${location.origin}`;
const copy=document.getElementById('copyHomeVerse');
if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(shareText);toast('Verse copied successfully.');}catch(error){toast('Unable to copy verse on this browser.');}};
const share=document.getElementById('shareHomeVerse');
if(share)share.onclick=async()=>{try{if(navigator.share)await navigator.share({title:'Bible Verse of the Day',text:shareText});else{await navigator.clipboard.writeText(shareText);toast('Verse copied. You can now share it.');}}catch(error){if(error.name!=='AbortError')toast('Unable to share verse.');}};
}catch(error){if(homeText)homeText.textContent=error.message||'Unable to load today’s verse.';if(dashText)dashText.textContent=error.message||'Unable to load today’s verse.';console.error('Verse of the Day:',error);}
}

async function loadDailyChapterStudy(){
const target=document.getElementById('dailyChapterOverview');
if(!target)return;
try{
const {chapter:reference}=getStudyDetails();
const passage=await fetchChapterData(reference,'KJV');
const verse=selectKeyVerse(passage.verses);
target.innerHTML=`<p><b>${escapeHTML(passage.reference)}</b> contains ${passage.verses.length} verses in the King James Version.</p><p>Read the chapter in sequence. Notice its main events, the people involved, repeated expressions, instructions, promises and changes in the passage.</p><p><a href="#" id="dailyOpenPassage">Open ${escapeHTML(passage.reference)} in the Bible reader →</a></p>`;
const key=document.getElementById('dailyKeyVerse');
const keyRef=document.getElementById('dailyKeyVerseReference');
if(key&&verse)key.textContent=`“${verse.text}”`;
if(keyRef&&verse)keyRef.textContent=`${passage.reference}:${verse.number} · ${passage.translation}`;
const explanation=document.getElementById('dailyStudyExplanation');
if(explanation){
const excerpts=passage.verses.filter(v=>v.text.length>45).slice(0,3);
explanation.innerHTML=`<p>Use the chapter itself as the foundation of your study. These verses are useful places to begin observing the passage:</p><ol>${excerpts.map(v=>`<li><b>${escapeHTML(passage.reference)}:${v.number}</b> — ${escapeHTML(v.text)}</li>`).join('')}</ol><p>Consider what each verse contributes to the chapter's message. Read the verses before and after each one so that you understand its context.</p>`;
}
const reflections=document.getElementById('dailyReflectionQuestions');
if(reflections){
reflections.innerHTML=`<ol class="reflection-questions"><li>What are the main events or teachings recorded in ${escapeHTML(passage.reference)}?</li><li>What does this passage reveal about God's character and actions?</li><li>Which verse stands out to you, and what does it mean in its context?</li><li>What instruction, warning, promise or example can you identify in this chapter?</li><li>How should the message of this chapter influence your response, choices or faith?</li></ol>`;
}
document.getElementById('dailyOpenPassage')?.addEventListener('click',event=>{event.preventDefault();document.getElementById('openBible')?.click();});
}catch(error){target.textContent=error.message||'Unable to load this chapter. Please try again.';console.error('Daily study:',error);}
}

function buildChapterQuiz(passage){
const usable=passage.verses.filter(v=>v.text.length>=18);
if(usable.length<4)throw new Error('There are not enough verses in this chapter to build a quiz.');
const count=Math.min(10,usable.length);
const chosen=[];
for(let i=0;i<count;i++){const index=Math.floor(i*(usable.length-1)/Math.max(1,count-1));if(!chosen.some(v=>v.number===usable[index].number))chosen.push(usable[index]);}
return chosen.map(target=>{
const distractors=usable.filter(v=>v.number!==target.number).sort(()=>Math.random()-.5).slice(0,3);
const options=[{text:target.text,correct:true},...distractors.map(v=>({text:v.text,correct:false}))].sort(()=>Math.random()-.5);
return [`According to ${passage.reference}:${target.number}, which statement appears in the passage?`,options.map(o=>o.text),options.findIndex(o=>o.correct),`${passage.reference}:${target.number}`];
});
}

async function loadDailyQuiz(){
const loading=document.getElementById('quizLoading');
const form=document.getElementById('quizForm');
if(!form)return;
try{
const {chapter:reference}=getStudyDetails();
const passage=await fetchChapterData(reference,'KJV');
activeQuizQuestions=buildChapterQuiz(passage);
form.innerHTML=activeQuizQuestions.map((q,i)=>`<fieldset class="card question"><legend><b>${String(i+1).padStart(2,'0')}.</b> ${escapeHTML(q[0])}</legend>${q[1].map((answer,j)=>`<label class="answer-option"><input type="radio" name="q${i}" value="${j}" required><span class="answer-letter">${'ABCD'[j]}</span>${escapeHTML(answer)}</label>`).join('')}<small class="answer-ref" data-correct="${q[2]}" data-reference="${escapeAttribute(q[3])}"></small></fieldset>`).join('')+'<button class="primary-btn submit-quiz" type="submit">Submit my answers</button>';
form.hidden=false;if(loading)loading.hidden=true;
}catch(error){if(loading)loading.textContent=error.message||'Unable to prepare this chapter quiz.';console.error('Daily quiz:',error);}
}

async function requireUser(){
const sb=await getSupabase();
const {data,error}=await sb.auth.getUser();
if(error)throw error;
if(!data.user)throw new Error('Please log in to continue.');
currentUser=data.user;
return {sb,user:data.user};
}

async function saveNote(sb,user,studyDate,chapterReference,content){
const {data:existing,error:findError}=await sb.from('notes')
.select('id')
.eq('user_id',user.id)
.eq('study_date',studyDate)
.maybeSingle();
if(findError)throw findError;

if(existing){
const {error}=await sb.from('notes').update({
chapter_reference:chapterReference,
content,
updated_at:new Date().toISOString()
}).eq('id',existing.id);
if(error)throw error;
}else{
const {error}=await sb.from('notes').insert({
user_id:user.id,
study_date:studyDate,
chapter_reference:chapterReference,
content
});
if(error)throw error;
}
}

async function loadDailyNote(){
const field=document.getElementById('dailyNote');
if(!field)return;
try{
const {sb,user}=await requireUser();
const {studyDate}=getStudyDetails();
const {data,error}=await sb.from('notes').select('content')
.eq('user_id',user.id).eq('study_date',studyDate).maybeSingle();
if(error)throw error;
field.value=data?.content||'';
}catch(error){toast(friendlyAuthError(error));}
}

async function saveDailyNote(){
const button=document.getElementById('saveDailyNote');
const content=document.getElementById('dailyNote')?.value.trim()||'';
if(!content){toast('Write your note before saving.');return;}
button.disabled=true;button.textContent='Saving...';
try{
const {sb,user}=await requireUser();
const {studyDate,chapter}=getStudyDetails();
await saveNote(sb,user,studyDate,chapter,content);
toast('Your note has been saved.');
}catch(error){toast(friendlyAuthError(error));}
finally{button.disabled=false;button.textContent='Save note';}
}

async function loadNotesPage(){
const list=document.getElementById('notesList');
if(!list)return;
try{
const {sb,user}=await requireUser();
const {data,error}=await sb.from('notes').select('id,study_date,chapter_reference,content,updated_at')
.eq('user_id',user.id).order('updated_at',{ascending:false});
if(error)throw error;
list.innerHTML=data?.length?data.map(note=>`<article class="card note-entry"><div class="section-heading"><h3>${escapeHTML(note.chapter_reference||'Bible study')}</h3><small>${escapeHTML(note.study_date||'')}</small></div><p>${escapeHTML(note.content).replace(/\n/g,'<br>')}</p></article>`).join(''):'<div class="card empty-inline">You have not saved any notes yet.</div>';
}catch(error){list.textContent=friendlyAuthError(error);}
}

async function handleSaveNote(){
const button=document.getElementById('saveNote');
const reference=document.getElementById('noteReference')?.value.trim()||'';
const content=document.getElementById('noteContent')?.value.trim()||'';
if(!reference||!content){toast('Enter a study reference and your note.');return;}
button.disabled=true;button.textContent='Saving...';
try{
const {sb,user}=await requireUser();
const {error}=await sb.from('notes').insert({
user_id:user.id,
study_date:new Date().toISOString().slice(0,10),
chapter_reference:reference,
content
});
if(error)throw error;
toast('Your note has been saved.');
document.getElementById('noteContent').value='';
loadNotesPage();
}catch(error){toast(friendlyAuthError(error));}
finally{button.disabled=false;button.textContent='Save note';}
}

/* BOOKMARKS — CHECK BEFORE INSERT TO PREVENT DUPLICATES */
async function saveBookmark(verseNumber,verseText){
try{
const {sb,user}=await requireUser();
const chapterReference=bibleState.currentChapter?.reference||bibleState.currentChapter?.id||'';
const verseReference=`${chapterReference}:${verseNumber}`;

const {data:existing,error:findError}=await sb.from('bookmarks')
.select('id')
.eq('user_id',user.id)
.eq('chapter_reference',chapterReference)
.eq('verse_reference',verseReference)
.maybeSingle();

if(findError)throw findError;
if(existing){toast('This verse is already in your bookmarks.');return;}

const {error}=await sb.from('bookmarks').insert({
user_id:user.id,
chapter_reference:chapterReference,
verse_reference:verseReference,
verse_text:verseText
});
if(error)throw error;
toast('Verse bookmarked successfully.');
}catch(error){toast(friendlyAuthError(error));}
}

function setupVerseBookmarks(){
const body=document.getElementById('readerBody');
if(!body)return;
body.addEventListener('click',event=>{
const row=event.target.closest('.bible-verse');
if(!row)return;
const number=row.querySelector('.bible-verse-number')?.textContent?.trim();
const text=row.querySelector('.bible-verse-text')?.textContent?.trim();
if(!number||!text)return;
if(confirm(`Bookmark verse ${number}?\n\n${text}`))saveBookmark(number,text);
});
}

/* ATTENDANCE */
async function markAttendance(){
const button=document.getElementById('markAttendance');
if(button){button.disabled=true;button.textContent='Saving attendance...';}
try{
const {sb,user}=await requireUser();
const {studyDate,chapter}=getStudyDetails();

const {data:existing,error:findError}=await sb.from('attendance')
.select('id')
.eq('user_id',user.id)
.eq('study_date',studyDate)
.maybeSingle();
if(findError)throw findError;

if(!existing){
const {error}=await sb.from('attendance').insert({
user_id:user.id,
study_date:studyDate,
chapter_reference:chapter
});
if(error)throw error;
}

const {error:progressError}=await sb.from('reading_progress').upsert({
user_id:user.id,
study_date:studyDate,
chapter_reference:chapter,
completed:true,
completed_at:new Date().toISOString()
},{onConflict:'user_id,study_date'});
if(progressError)throw progressError;

if(button){button.textContent='✓ Attendance Marked';}
showAttendanceSuccess(chapter,studyDate);
}catch(error){
toast(friendlyAuthError(error));
if(button){button.disabled=false;button.textContent='✓ Done – Mark My Attendance';}
}
}

function showAttendanceSuccess(chapter,studyDate){
const overlay=document.createElement('div');
overlay.className='success-overlay';
overlay.innerHTML=`<section class="success-dialog"><button class="success-close" aria-label="Close">×</button><div class="success-mark"><svg viewBox="0 0 48 48"><path d="m11 25 8 8 18-19"/></svg></div><span class="success-label">ATTENDANCE CONFIRMED</span><h2>Well done!</h2><p>Your attendance has been saved successfully.</p><div class="success-study"><span>📖</span><div><b>${escapeHTML(chapter)}</b><small>${escapeHTML(studyDate)}</small></div></div><button class="primary-btn success-continue">Continue studying</button></section>`;
document.body.appendChild(overlay);
const dismiss=()=>overlay.remove();
overlay.querySelector('.success-close').onclick=dismiss;
overlay.querySelector('.success-continue').onclick=dismiss;
overlay.addEventListener('click',e=>{if(e.target===overlay)dismiss();});
}

async function loadAttendancePage(){
try{
const {sb,user}=await requireUser();
const {data,error}=await sb.from('attendance').select('study_date,chapter_reference,created_at')
.eq('user_id',user.id).order('study_date',{ascending:false});
if(error)throw error;
const rows=data||[];
const count=rows.length;
const countEl=document.getElementById('attendanceCount');
const rateEl=document.getElementById('attendanceRate');
const history=document.getElementById('attendanceHistory');
if(countEl)countEl.textContent=`${count} / 365`;
if(rateEl)rateEl.textContent=`${Math.round(count/365*100)}%`;
if(history)history.innerHTML=rows.length?rows.map(row=>`<div class="side-item"><span>✓</span><div><b>${escapeHTML(row.chapter_reference||'Bible study')}</b><small>${escapeHTML(row.study_date)}</small></div></div>`).join(''):'No attendance has been recorded yet.';
const streak=calculateStreak(rows.map(row=>row.study_date));
const streakEl=document.getElementById('attendanceStreak');
if(streakEl)streakEl.textContent=`${streak} days`;
}catch(error){
const history=document.getElementById('attendanceHistory');
if(history)history.textContent=friendlyAuthError(error);
}
}

function calculateStreak(dates){
const set=new Set(dates||[]);
let day=new Date();
let key=day.toISOString().slice(0,10);
if(!set.has(key)){
day.setDate(day.getDate()-1);
key=day.toISOString().slice(0,10);
}
let streak=0;
while(set.has(key)){
streak++;
day.setDate(day.getDate()-1);
key=day.toISOString().slice(0,10);
}
return streak;
}

/* COMMUNITY REFLECTIONS */
function ensureCommunityStyles(){
if(document.getElementById('communityFeatureStyles'))return;
const style=document.createElement('style');style.id='communityFeatureStyles';style.textContent=`
.community-entry{padding:13px 15px;margin:10px 0;border:1px solid var(--border,#eadfd2);border-radius:14px;background:var(--card,#fff);cursor:pointer}.community-entry:last-child{border-bottom:1px solid var(--border,#eadfd2)}.community-author-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:5px}.community-author{font-weight:700;color:var(--ink,#26170f)}.community-date,.community-reference{font-size:12px;color:var(--muted,#806f60)}.community-reference{display:inline-block;margin:4px 0 0;padding:5px 9px;border-radius:20px;background:var(--soft,#f2e6d6)}.community-entry .community-preview{font-size:13px;line-height:1.5;color:var(--ink,#26170f);margin:7px 0}.community-actions{display:flex;align-items:center;flex-wrap:nowrap;gap:7px}.community-action{border:1px solid var(--border,#eadfd2);background:transparent;color:inherit;border-radius:22px;padding:6px 10px;font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}.community-action.active{background:#f2e6d6;border-color:#b8794e;color:#78370f}.community-login-note{font-size:13px;color:var(--muted,#806f60);margin-top:12px}.empty-reflections #communityList{width:100%;margin:12px 0}.empty-reflections .community-entry{text-align:left}.empty-reflections .community-entry p{font-size:14px}.community-entry .community-actions{margin-top:9px}.community-modal{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.62);display:none;align-items:center;justify-content:center;padding:16px}.community-modal.show{display:flex}.community-modal-panel{width:min(640px,100%);max-height:min(82vh,760px);overflow:auto;overscroll-behavior:contain;background:var(--card,#fff);color:var(--ink,#26170f);border-radius:18px;padding:22px;position:relative}.community-modal-close{position:absolute;right:14px;top:12px;border:0;background:transparent;color:inherit;font-size:28px;cursor:pointer}.community-modal-content{white-space:pre-wrap;line-height:1.8;margin:18px 0}.community-modal-nav{display:flex;justify-content:space-between;align-items:center;gap:12px}.community-modal-meta{font-size:12px;color:var(--muted,#806f60)}.verse-reference-bottom{display:block;margin-top:12px;font-weight:700;color:var(--muted,#806f60)}.verse-reference-box{display:block;width:fit-content;max-width:100%;margin:16px 0 0;padding:9px 14px;border-radius:9px;background:#f2e4d2;color:#57391f;font-size:13px;font-weight:700;line-height:1.5}.verse-card blockquote{margin-bottom:0;line-height:1.8}.public-verse-card{margin-top:38px!important}.top-logout{padding:7px 11px;font-size:12px}.top-brand-mobile{display:flex;align-items:center;justify-content:center}.top-brand-mobile img{max-height:38px;width:auto}
html.modal-open,body.modal-open{overflow:hidden!important;overscroll-behavior:none}
.community-entry{cursor:default!important}.profile-community-card{margin-top:22px}
.community-open{display:inline-flex;align-items:center;gap:7px;margin-top:9px;padding:7px 12px;border:1px solid var(--border,#d8cabb);border-radius:9px;background:var(--soft,#f5eee5);color:var(--ink,#26170f);font:inherit;font-size:12px;font-weight:700;cursor:pointer}
.community-actions{display:flex;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:10px!important;margin-top:10px}
.community-action{flex:0 0 auto;min-height:34px;padding:7px 12px!important}
.community-modal-nav{display:flex;justify-content:space-between;align-items:center;gap:18px;margin-top:20px}
.community-modal-nav button{min-height:36px;padding:7px 12px!important;font-size:12px!important;white-space:nowrap}
.community-modal-owner-actions{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}
.community-edit{border-color:#a66b32!important;color:#8a4b17!important}
.community-delete{border-color:#b84a4a!important;color:#b3261e!important}
.community-edit-form{display:grid;gap:10px;margin:14px 0}
.community-edit-form input,.community-edit-form textarea{width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:9px;background:var(--surface);color:var(--text);font:inherit}
.community-edit-form button{justify-self:start}
html[data-theme="dark"] .community-entry,html[data-theme="dark"] .community-modal-panel{background:#2b1b12!important;color:#fff4e8!important;border-color:#5a3b28!important}
html[data-theme="dark"] .community-author,html[data-theme="dark"] .community-entry .community-preview,html[data-theme="dark"] .community-modal-content,html[data-theme="dark"] .community-modal-panel h2{color:#fff4e8!important}
html[data-theme="dark"] .community-date,html[data-theme="dark"] .community-modal-meta{color:#d2bba7!important}
html[data-theme="dark"] .community-reference{background:#42291b!important;color:#ffe8d2!important;border:1px solid #65452e!important}
html[data-theme="dark"] .community-action{background:#382317!important;color:#fff1e4!important;border-color:#69472f!important}
html[data-theme="dark"] .community-action.active{background:#613719!important;color:#fff0dc!important;border-color:#b9783e!important}
html[data-theme="dark"] .community-open{background:#42291b!important;color:#fff1e4!important;border-color:#765034!important}
html[data-theme="dark"] .community-edit{color:#ffd39c!important}html[data-theme="dark"] .community-delete{color:#ffaaa0!important}
html[data-theme="dark"] .community-modal-nav button{background:#42291b!important;color:#fff1e4!important;border-color:#765034!important}
html[data-theme="dark"] .verse-reference-box{background:#42291b!important;color:#ffe8d2!important;border:1px solid #65452e!important}
html[data-theme="dark"] .community-entry .community-preview,html[data-theme="dark"] .community-modal-content{opacity:1!important}
@media(max-width:520px){.community-actions{gap:9px!important}.community-modal-nav{gap:12px}.community-modal-nav button{padding:7px 9px!important;font-size:11px!important}}
@media(max-width:520px){.community-actions{gap:5px}.community-action{padding:6px 8px;font-size:11px}.community-modal{padding:8px}.community-modal-panel{padding:18px}}
`;
document.head.appendChild(style);
}
function communityShareText(item){return `${item.username||'Reader'}: ${item.content}

${item.chapter_reference||'Bible reflection'}`;}
async function loadCommunity(){
const list=document.getElementById('communityList');if(!list)return;
ensureCommunityStyles();
try{
const sb=await getSupabase();
const {data:posts,error}=await sb.from('reflections').select('id,user_id,content,chapter_reference,created_at').eq('is_public',true).order('created_at',{ascending:false}).limit(50);
if(error)throw error;
if(!posts?.length){list.innerHTML='<div class="empty-inline">No public reflections have been shared yet. Be the first to share what stood out in your reading.</div>';return;}
const ids=posts.map(x=>x.id),users=[...new Set(posts.map(x=>x.user_id))],visitorId=getVisitorLikeId();
const [authorsResult,likesResult,sessionResult]=await Promise.all([
sb.from('profiles').select('id,username').in('id',users),
sb.from('reflection_likes').select('reflection_id,user_id,visitor_id').in('reflection_id',ids),
sb.auth.getUser()
]);
if(authorsResult.error)throw authorsResult.error;if(likesResult.error)throw likesResult.error;
const authorMap=new Map((authorsResult.data||[]).map(x=>[x.id,x.username]));
const likeRows=likesResult.data||[],viewer=sessionResult.data?.user?.id||null;currentUser=sessionResult.data?.user||currentUser;
list.innerHTML=posts.map(item=>{
const username=authorMap.get(item.user_id)||'Reader',likes=likeRows.filter(x=>x.reflection_id===item.id),liked=viewer?likes.some(x=>x.user_id===viewer):likes.some(x=>x.visitor_id===visitorId);
return `<article class="community-entry" data-reflection-id="${escapeAttribute(item.id)}" data-user-id="${escapeAttribute(item.user_id)}" data-username="${escapeAttribute(username)}" data-content="${escapeAttribute(item.content)}" data-reference="${escapeAttribute(item.chapter_reference||'Bible reflection')}"><div class="community-author-row"><b class="community-author">${escapeHTML(username)} dropped a reflection</b><small class="community-date">${new Date(item.created_at).toLocaleDateString()}</small></div><span class="community-reference">${escapeHTML(item.chapter_reference||'Bible reflection')}</span><p class="community-preview">${escapeHTML(item.content).replace(/\n/g,' ').slice(0,115)}${item.content.length>115?'…':''}</p><div class="community-actions"><button class="community-action ${liked?'active':''}" data-community-action="like" type="button">♡ ${likes.length} Like${likes.length===1?'':'s'}</button><button class="community-action" data-community-action="copy" type="button">Copy</button><button class="community-action" data-community-action="share" type="button">↗ Share</button></div><button class="community-open" type="button" data-community-open>Read full reflection <span aria-hidden="true">→</span></button></article>`;
}).join('');
}catch(error){list.textContent=friendlyAuthError(error);}
}
function getVisitorLikeId(){let id=localStorage.getItem('dw-community-visitor-id');if(!id){id=crypto.randomUUID?crypto.randomUUID():`visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;localStorage.setItem('dw-community-visitor-id',id);}return id;}
function openCommunityReflection(entry){
const all=[...document.querySelectorAll('.community-entry[data-reflection-id]')],index=all.indexOf(entry);if(index<0)return;
let modal=document.getElementById('communityReflectionModal');if(!modal){modal=document.createElement('div');modal.id='communityReflectionModal';modal.className='community-modal';modal.innerHTML=`<section class="community-modal-panel" role="dialog" aria-modal="true" aria-label="Community reflection"><button class="community-modal-close" type="button" aria-label="Close">×</button><div class="community-modal-meta" id="communityModalCounter"></div><h2 id="communityModalAuthor"></h2><span class="community-reference" id="communityModalReference"></span><div class="community-modal-content" id="communityModalText"></div><div class="community-actions" id="communityModalActions"></div><div class="community-modal-owner-actions" id="communityModalOwnerActions"></div><div class="community-modal-nav"><button class="secondary-btn" id="communityPrev" type="button">← Previous</button><button class="secondary-btn" id="communityNext" type="button">Next →</button></div></section>`;document.body.appendChild(modal);
modal.querySelector('.community-modal-close').onclick=closeCommunityReflection;modal.addEventListener('click',e=>{if(e.target===modal)closeCommunityReflection();});modal.addEventListener('click',handleCommunityAction);const panel=modal.querySelector('.community-modal-panel');let swipeStartX=0;panel.addEventListener('touchstart',e=>{swipeStartX=e.changedTouches[0].screenX;},{passive:true});panel.addEventListener('touchend',e=>{const delta=e.changedTouches[0].screenX-swipeStartX;if(Math.abs(delta)>55)showCommunityReflection(Math.max(0,Math.min(communityModalItems.length-1,communityModalIndex+(delta<0?1:-1))));},{passive:true});modal.querySelector('#communityPrev').onclick=()=>showCommunityReflection(Math.max(0,communityModalIndex-1));modal.querySelector('#communityNext').onclick=()=>showCommunityReflection(Math.min(all.length-1,communityModalIndex+1));
}
communityModalItems=all;showCommunityReflection(index);modal.classList.add('show');document.documentElement.classList.add('modal-open');document.body.classList.add('modal-open');
}
let communityModalItems=[],communityModalIndex=0;
function closeCommunityReflection(){const m=document.getElementById('communityReflectionModal');if(m)m.classList.remove('show');document.documentElement.classList.remove('modal-open');document.body.classList.remove('modal-open');}
function showCommunityReflection(index){communityModalIndex=index;const entry=communityModalItems[index],modal=document.getElementById('communityReflectionModal');if(!entry||!modal)return;modal.querySelector('#communityModalCounter').textContent=`Reflection ${index+1} of ${communityModalItems.length}`;modal.querySelector('#communityModalAuthor').textContent=entry.dataset.username+' dropped a reflection';modal.querySelector('#communityModalReference').textContent=entry.dataset.reference;modal.querySelector('#communityModalText').textContent=entry.dataset.content;modal.querySelector('#communityPrev').disabled=index===0;modal.querySelector('#communityNext').disabled=index===communityModalItems.length-1;modal.querySelector('#communityModalActions').innerHTML=`<button class="community-action" data-community-action="like" type="button">♡ Like</button><button class="community-action" data-community-action="copy" type="button">Copy</button><button class="community-action" data-community-action="share" type="button">↗ Share</button>`;modal.querySelector('#communityModalActions').dataset.reflectionId=entry.dataset.reflectionId;
const ownerActions=modal.querySelector('#communityModalOwnerActions');
const mine=!!currentUser&&entry.dataset.userId===currentUser.id;
ownerActions.innerHTML=mine?'<button class="community-action community-edit" data-community-owner="edit" type="button">Edit reflection</button><button class="community-action community-delete" data-community-owner="delete" type="button">Delete reflection</button>':'';
ownerActions.dataset.reflectionId=entry.dataset.reflectionId;
}
async function publishReflection(){
const button=document.getElementById('publishReflection'),content=document.getElementById('communityContent')?.value.trim()||'',reference=document.getElementById('communityReference')?.value.trim()||'';
if(!content||!reference){toast('Enter your reflection and its Bible reference.');return;}
button.disabled=true;button.textContent='Publishing...';
try{const {sb,user}=await requireUser();const {error}=await sb.from('reflections').insert({user_id:user.id,content,chapter_reference:reference,is_public:true});if(error)throw error;document.getElementById('communityContent').value='';toast('Your reflection has been shared.');await loadCommunity();}
catch(error){toast(friendlyAuthError(error));}finally{button.disabled=false;button.textContent='Share reflection';}
}
async function handleCommunityAction(event){
const ownerButton=event.target.closest('[data-community-owner]');if(ownerButton){await handleCommunityOwnerAction(ownerButton);return;}const openButton=event.target.closest('[data-community-open]');if(openButton){const card=openButton.closest('.community-entry[data-reflection-id]');if(card)openCommunityReflection(card);return;}const button=event.target.closest('[data-community-action]');if(!button)return;
const modalActions=button.closest('#communityModalActions'),entry=button.closest('.community-entry'),id=modalActions?.dataset.reflectionId||entry?.dataset.reflectionId;if(!id)return;
const source=entry||communityModalItems.find(x=>x.dataset.reflectionId===id);if(!source)return;
event.stopPropagation();const action=button.dataset.communityAction,text=communityShareText({username:source.dataset.username,content:source.dataset.content,chapter_reference:source.dataset.reference});
if(action==='copy'){try{await navigator.clipboard.writeText(text);toast('Reflection copied.');}catch(e){toast('Copy is unavailable in this browser.');}return;}
if(action==='share'){if(navigator.share){try{await navigator.share({title:'Bible reflection',text});}catch(e){if(e.name!=='AbortError')window.open(`https://wa.me/?text=${encodeURIComponent(text)}`,'_blank','noopener');}}else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`,'_blank','noopener');return;}
if(action==='like'){
try{
const sb=await getSupabase(),{data:sessionData}=await sb.auth.getSession(),user=sessionData.session?.user||null,visitorId=getVisitorLikeId();
let query=sb.from('reflection_likes').select('id').eq('reflection_id',id);query=user?query.eq('user_id',user.id):query.eq('visitor_id',visitorId);
const {data:existing,error:findError}=await query.maybeSingle();if(findError)throw findError;
if(existing){const {error}=await sb.from('reflection_likes').delete().eq('id',existing.id);if(error)throw error;}
else{const {error}=await sb.from('reflection_likes').insert(user?{reflection_id:id,user_id:user.id,visitor_id:null}:{reflection_id:id,user_id:null,visitor_id:visitorId});if(error)throw error;}
await loadCommunity();
if(document.getElementById('communityReflectionModal')?.classList.contains('show')){const updated=[...document.querySelectorAll('.community-entry[data-reflection-id]')];communityModalItems=updated;const newIndex=updated.findIndex(x=>x.dataset.reflectionId===id);if(newIndex>=0)showCommunityReflection(newIndex);}
}catch(error){toast(friendlyAuthError(error));}
}
}
async function handleCommunityOwnerAction(button){
const action=button.dataset.communityOwner,modal=document.getElementById('communityReflectionModal'),id=modal?.querySelector('#communityModalOwnerActions')?.dataset.reflectionId;
const entry=communityModalItems.find(x=>x.dataset.reflectionId===id);if(!entry||!currentUser||entry.dataset.userId!==currentUser.id){toast('You can only manage your own reflections.');return;}
const sb=await getSupabase();
if(action==='delete'){
if(!confirm('Delete this reflection permanently?'))return;
const {error}=await sb.from('reflections').delete().eq('id',id).eq('user_id',currentUser.id);
if(error){toast(friendlyAuthError(error));return;}
closeCommunityReflection();toast('Your reflection has been deleted.');await loadCommunity();return;
}
if(action==='edit'){
const oldContent=entry.dataset.content,oldReference=entry.dataset.reference;
const reference=prompt('Edit the Bible reference:',oldReference);if(reference===null)return;
const content=prompt('Edit your reflection:',oldContent);if(content===null)return;
if(!reference.trim()||!content.trim()){toast('Both the Bible reference and reflection are required.');return;}
const {error}=await sb.from('reflections').update({chapter_reference:reference.trim(),content:content.trim()}).eq('id',id).eq('user_id',currentUser.id);
if(error){toast(friendlyAuthError(error));return;}
toast('Your reflection has been updated.');await loadCommunity();
const refreshed=[...document.querySelectorAll('.community-entry[data-reflection-id]')];communityModalItems=refreshed;const index=refreshed.findIndex(x=>x.dataset.reflectionId===id);if(index>=0)showCommunityReflection(index);else closeCommunityReflection();
}
}

/* PROFILE */
async function loadProfileDetails(sb,user){
const {data,error}=await sb.from('profiles').select('full_name,username')
.eq('id',user.id).maybeSingle();
if(error){console.error(error);return;}
const name=document.getElementById('profileFullName');
const username=document.getElementById('profileUsername');
const email=document.getElementById('profileEmail');
if(name)name.value=data?.full_name||user.user_metadata?.full_name||'';
if(username)username.value=data?.username||user.user_metadata?.username||'';
if(email)email.value=user.email||'';
}

async function saveProfileDetails(sb,user){
const button=document.getElementById('saveProfile');
const fullName=document.getElementById('profileFullName')?.value.trim()||'';
const username=document.getElementById('profileUsername')?.value.trim().toLowerCase()||'';
if(!fullName||!username){toast('Please enter your full name and username.');return;}
if(username.length<3||!/^[a-z0-9_.]+$/.test(username)){
toast('Enter a valid username using at least 3 letters, numbers, underscores or full stops.');
return;
}
button.disabled=true;button.textContent='Saving...';
try{
const {error}=await sb.from('profiles').upsert({
id:user.id,
full_name:fullName,
username,
updated_at:new Date().toISOString()
},{onConflict:'id'});
if(error)throw error;
toast('Your profile has been updated successfully.');
}catch(error){toast(friendlyAuthError(error));}
finally{button.disabled=false;button.textContent='Save changes';}
}

/* DASHBOARD DATA */
async function loadDashboardData(){
try{
const {sb,user}=await requireUser();
const [progressResult,attendanceResult,notesResult]=await Promise.all([
sb.from('reading_progress').select('study_date').eq('user_id',user.id).eq('completed',true),
sb.from('attendance').select('study_date').eq('user_id',user.id),
sb.from('notes').select('id').eq('user_id',user.id)
]);
if(progressResult.error)throw progressResult.error;
if(attendanceResult.error)throw attendanceResult.error;
if(notesResult.error)throw notesResult.error;

const completed=progressResult.data?.length||0;
const streak=calculateStreak((attendanceResult.data||[]).map(x=>x.study_date));
const noteCount=notesResult.data?.length||0;
const percent=Math.round(completed/365*100);

document.getElementById('dashboardCompleted').innerHTML=`${completed} <em>/ 365</em>`;
document.getElementById('dashboardStreak').textContent=`${streak} days`;
document.getElementById('dashboardStreakLarge').innerHTML=`${streak} <small>day streak</small>`;
document.getElementById('dashboardNotes').textContent=noteCount;
document.getElementById('dashboardPercent').textContent=`${percent}%`;
document.getElementById('dashboardProgress').style.width=`${percent}%`;
document.getElementById('dashboardProgressText').textContent=`${completed} of 365 daily studies completed`;
}catch(error){console.error('Dashboard data:',error);}
}

/* QUIZ GRADING AND STORAGE */
async function saveQuizAttempt(score,correct,passed){
try{
const {sb,user}=await requireUser();
const {studyDate,chapter}=getStudyDetails();
const {error}=await sb.from('quiz_attempts').insert({user_id:user.id,study_date:studyDate,chapter_reference:chapter,total_questions:activeQuizQuestions.length,correct_answers:correct,score,passed});
if(error)throw error;
}catch(error){toast('Your result was calculated, but could not be saved: '+friendlyAuthError(error));}
}

function setupQuiz(){
const form=document.getElementById('quizForm');
if(!form)return;
form.addEventListener('submit',async event=>{
event.preventDefault();
if(!activeQuizQuestions.length){toast('The quiz is not ready yet.');return;}
let correct=0;
document.querySelectorAll('.question').forEach(question=>{const answer=Number(question.querySelector('.answer-ref').dataset.correct);const selected=question.querySelector('input:checked');if(selected&&Number(selected.value)===answer)correct++;});
const total=activeQuizQuestions.length,score=Math.round(correct/total*100),passed=score>=70;
const box=document.getElementById('quizResult');box.hidden=false;
box.innerHTML=`<div class="result-card"><button class="close-result" aria-label="Close">×</button><div class="result-score">${score}%</div><span class="result-status ${passed?'passed':'failed'}">${passed?'PASSED':'RETAKE REQUIRED'}</span><h2>${passed?'You passed!':'Keep learning — try again'}</h2><p>You answered ${correct} out of ${total} questions correctly. ${passed?'Well done! You have reached the 70% pass mark.':'You need at least 70% to pass. Review the chapter and retake the quiz.'}</p><h3>Answer review</h3>${activeQuizQuestions.map((q,i)=>{const chosen=form.querySelector(`input[name="q${i}"]:checked`),v=chosen?Number(chosen.value):-1;return `<div class="review-row"><b>Question ${i+1}</b><p>Your answer: ${v<0?'Not answered':`${'ABCD'[v]} — ${escapeHTML(q[1][v])}`}</p><p class="correct-answer">Correct answer: ${'ABCD'[q[2]]} — ${escapeHTML(q[1][q[2]])}</p><small>Bible reference: ${escapeHTML(q[3])}</small></div>`;}).join('')}<button class="primary-btn full-btn" id="resultAction">${passed?'Return to study':'Retake quiz'}</button></div>`;
box.querySelector('.close-result').onclick=()=>box.hidden=true;
box.querySelector('#resultAction').onclick=()=>{if(passed){const {mi,d}=getStudyDetails();location.href=url('day')+`?m=${mi}&d=${d}`;}else location.reload();};
await saveQuizAttempt(score,correct,passed);
});
}

/* THREE-HOUR INACTIVITY SESSION */
const IDLE_LIMIT_MS=3*60*60*1000,IDLE_KEY='dw-last-activity';let idleTimer=null;
function startIdleTimeout(sb){
const now=Date.now(),last=Number(localStorage.getItem(IDLE_KEY)||now);if(now-last>=IDLE_LIMIT_MS){sb.auth.signOut().finally(()=>location.replace(url('login')));return;}
const mark=()=>{localStorage.setItem(IDLE_KEY,String(Date.now()));reset();};
const reset=()=>{clearTimeout(idleTimer);const elapsed=Date.now()-Number(localStorage.getItem(IDLE_KEY)||Date.now());idleTimer=setTimeout(async()=>{await sb.auth.signOut();localStorage.removeItem(IDLE_KEY);location.replace(url('login'));},Math.max(0,IDLE_LIMIT_MS-elapsed));};
['click','keydown','mousemove','scroll','touchstart'].forEach(type=>document.addEventListener(type,mark,{passive:true}));window.addEventListener('storage',e=>{if(e.key===IDLE_KEY)reset();});reset();
}
async function performLogout(){const sb=await getSupabase();await sb.auth.signOut();localStorage.removeItem(IDLE_KEY);location.replace(url('home'));}
/* SESSION CHECK AND PROTECTION */
async function checkAuthentication(){
const isPublic=page==='landing'||page==='community';
const isAuthPage=['login','register','verify'].includes(page);
if(isPublic){
try{
const sb=await getSupabase();
const {data,error}=await sb.auth.getSession();
if(error)throw error;
const session=data.session;
currentUser=session?.user||null;
if(session)startIdleTimeout(sb);
if(page==='landing'){
const actions=document.getElementById('publicAuthActions');
if(actions&&session){actions.innerHTML=`<button class="theme-toggle" id="themeToggle" type="button" aria-label="Switch colour theme"><span class="sun">☼</span><span class="moon">☾</span></button><a class="primary-btn" href="${url('dashboard')}">Dashboard</a><button class="secondary-btn" id="publicLogoutButton" type="button">Log out</button>`;document.getElementById('publicHeroAuthActions')?.remove();document.getElementById('publicLogoutButton')?.addEventListener('click',performLogout);}
theme();
}
if(page==='community'){
const composer=document.getElementById('communityComposer'),join=document.getElementById('communityJoinPrompt');
if(composer)composer.hidden=!session;
if(join)join.hidden=!!session;
}
await loadCommunity();
}catch(error){console.error('Public community load:',error);const list=document.getElementById('communityList');if(list)list.textContent=friendlyAuthError(error);}
return;
}
if(app)app.style.visibility='hidden';

try{
const sb=await getSupabase();
const {data,error}=await sb.auth.getSession();
if(error)throw error;
const session=data.session;

if(!session&&!isAuthPage){location.replace(url('login'));return;}
if(session&&isAuthPage){location.replace(url('dashboard'));return;}

if(session){
currentUser=session.user;startIdleTimeout(sb);
if(page==='study'||page==='month'){shell(page==='study'?study():month());theme();}
const topLogout=document.getElementById('topLogoutButton');if(topLogout)topLogout.onclick=performLogout;
if(page==='profile'){
await loadProfileDetails(sb,session.user);
const logout=document.getElementById('logoutButton');
if(logout)logout.onclick=async()=>{
logout.disabled=true;logout.textContent='Logging out...';
const {error}=await sb.auth.signOut();
if(error){toast(friendlyAuthError(error));logout.disabled=false;logout.textContent='Log out';return;}
location.replace(url('home'));
};
const save=document.getElementById('saveProfile');
if(save)save.onclick=()=>saveProfileDetails(sb,session.user);
}
if(page==='dashboard')loadDashboardData();
if(page==='day'){loadDailyNote();loadDailyChapterStudy();}
if(page==='quiz')loadDailyQuiz();
if(page==='notes')loadNotesPage();
if(page==='attendance')loadAttendancePage();
if(page==='community'||page==='profile')loadCommunity();
}
if(app)app.style.visibility='visible';
}catch(error){
console.error('Authentication check failed:',error);
if(app)app.style.visibility='visible';
if(!isAuthPage){toast('Unable to verify your session. Please log in again.');setTimeout(()=>location.replace(url('login')),1200);}
}
}

/* RENDER */
if(page==='landing')app.innerHTML=landing();
else if(page==='login'||page==='register')app.innerHTML=authForm(page);
else if(page==='verify')app.innerHTML=verificationPage();
else shell(page==='dashboard'?dashboard():page==='study'?study():page==='month'?month():page==='day'?day():page==='quiz'?quiz():generic());

theme();
if(page==='landing'||page==='dashboard')loadHomepageVerse();

/* BIBLE READER EVENTS */
const modal=document.getElementById('bibleModal');
if(modal){
const close=()=>{modal.classList.remove('show');document.documentElement.classList.remove('modal-open');document.body.classList.remove('modal-open');bibleState.requestNumber++;};
document.getElementById('openBible').onclick=openBibleReader;
document.getElementById('closeBible').onclick=close;
document.getElementById('readerDone').onclick=close;
modal.addEventListener('click',event=>{if(event.target===modal)close();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){close();closeCommunityReflection();}});

document.getElementById('bibleBook').onchange=event=>changeBibleBook(event.target.value);
document.getElementById('bibleChapter').onchange=event=>displayBibleChapter(event.target.value);
document.getElementById('previousChapter').onclick=()=>navigateBibleChapter('previous');
document.getElementById('nextChapter').onclick=()=>navigateBibleChapter('next');

let fontSize=18;
const readerBody=document.getElementById('readerBody');
readerBody.style.fontFamily='Ranade, sans-serif';
readerBody.style.fontSize=fontSize+'px';

document.getElementById('fontUp').onclick=()=>{
fontSize=Math.min(30,fontSize+1);
readerBody.style.fontSize=fontSize+'px';
document.getElementById('fontSize').textContent=fontSize;
};
document.getElementById('fontDown').onclick=()=>{
fontSize=Math.max(13,fontSize-1);
readerBody.style.fontSize=fontSize+'px';
document.getElementById('fontSize').textContent=fontSize;
};
document.getElementById('readerFont').onchange=event=>{
readerBody.style.fontFamily=event.target.value+', sans-serif';
};

/* Highlight selected text */
readerBody.addEventListener('mouseup',()=>{
const selection=window.getSelection();
if(!selection||!selection.toString().trim())return;
try{
const range=selection.getRangeAt(0);
if(!readerBody.contains(range.commonAncestorContainer))return;
const mark=document.createElement('mark');
mark.style.background=document.getElementById('highlightColor').value;
range.surroundContents(mark);
selection.removeAllRanges();
}catch(error){}
});

setupVerseBookmarks();
}

/* ATTENDANCE BUTTON */
const attendanceButton=document.getElementById('markAttendance');
if(attendanceButton)attendanceButton.onclick=markAttendance;

/* NOTES AND COMMUNITY */
const saveDaily=document.getElementById('saveDailyNote');
if(saveDaily)saveDaily.onclick=saveDailyNote;
const saveNoteButton=document.getElementById('saveNote');
if(saveNoteButton)saveNoteButton.onclick=handleSaveNote;
const publishButton=document.getElementById('publishReflection');
if(publishButton)publishButton.onclick=publishReflection;
if(page==='community'||page==='landing'||page==='profile'){app.addEventListener('click',handleCommunityAction);}

/* QUIZ */
setupQuiz();

/* AUTH FORMS */
if(page==='register'||page==='login'){
const form=document.getElementById('authForm');
if(form)form.addEventListener('submit',handleAuthSubmit);
}
if(page==='verify'){
const form=document.getElementById('verifyForm');
if(form)form.addEventListener('submit',handleOtpVerification);
const resend=document.getElementById('resendCode');
if(resend)resend.addEventListener('click',handleResendCode);
}

/* RUN SESSION CHECK */
checkAuthentication();

})();
