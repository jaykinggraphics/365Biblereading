
/* =========================================================
   DAILY WORD — DAILY STUDY
   File: js/features/daily-study.js

   Handles:
   - Daily chapter data
   - Chapter overview
   - Key verse
   - Study explanation
   - Six reflection questions
   - Private daily notes
   - Opening the Bible reader

   ========================================================= */

import {
  bibleRequest,
  responseArray,
  responseObject
} from '../bible/api.js';

import {
  BIBLE_TRANSLATIONS
} from '../bible/translations.js';

import {
  getSupabase
} from '../supabase.js';

import {
  escapeHTML,
  toast,
  friendlyAuthError
} from '../helpers.js';

import {
  getStudyDetails
} from '../bible/reading-plan.js';


/* =========================================================
   STATE
   ========================================================= */

let currentPassage = null;
let currentUser = null;
let loadingStudy = false;


/* =========================================================
   READING PLAN DETAILS
   ========================================================= */

function getCurrentStudy() {

  const details = getStudyDetails();

  return {
    ...details,
    chapter: details.chapter || 'Genesis 1',
    studyDate: details.studyDate || ''
  };

}


/* =========================================================
   BOOK AND CHAPTER UTILITIES
   ========================================================= */

function normalizeBookName(value) {

  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

}


function getChapterNumber(chapter) {

  if (!chapter) return null;

  if (
    chapter.number &&
    String(chapter.number).toLowerCase() !== 'intro'
  ) {
    return String(chapter.number);
  }

  const id = String(chapter.id || '');
  const match = id.match(/\.(\d+)$/);

  if (match) return match[1];

  const reference = String(chapter.reference || '');
  const referenceMatch = reference.match(/(\d+)\s*$/);

  return referenceMatch ? referenceMatch[1] : null;

}


function getReadableChapters(chapters) {

  return chapters.filter(chapter => {

    const number = getChapterNumber(chapter);

    return number !== null && number !== '0';

  });

}


/* =========================================================
   EXTRACT VERSES FROM BIBLE CONTENT
   ========================================================= */

function extractVerses(html) {

  const doc = new DOMParser().parseFromString(
    String(html || ''),
    'text/html'
  );

  const markers = [
    ...doc.querySelectorAll(
      'span.v, span.verse-number, sup.verse-number'
    )
  ];

  const verses = [];

  markers.forEach((marker, index) => {

    const raw =
      marker.getAttribute('data-number') ||
      marker.textContent;

    const number = Number(String(raw).trim());

    if (!Number.isFinite(number) || number < 1) {
      return;
    }

    const parent = marker.parentElement;

    let text = '';

    if (parent) {

      const range = doc.createRange();

      try {

        range.setStartAfter(marker);

        const next = markers
          .slice(index + 1)
          .find(item => item.parentElement === parent);

        if (next) {
          range.setEndBefore(next);
        } else {
          range.setEnd(parent, parent.childNodes.length);
        }

        text = range.toString();

      } catch (error) {

        text = '';

      }

    }

    text = String(text)
      .replace(/\s+/g, ' ')
      .trim();

    if (
      text &&
      !verses.some(verse => verse.number === number)
    ) {

      verses.push({
        number,
        text
      });

    }

  });

  if (!verses.length) {

    const plain = doc.body.textContent
      .replace(/\s+/g, ' ')
      .trim();

    if (plain) {
      verses.push({
        number: 1,
        text: plain
      });
    }

  }

  return verses;

}


/* =========================================================
   FETCH A COMPLETE BIBLE CHAPTER

   The same Bible service used by the Bible reader is used
   here, so the daily study and reader remain consistent.
   ========================================================= */

export async function fetchChapterData(
  reference,
  translationKey = 'KJV'
) {

  const match = String(reference || '')
    .match(/^(.+?)\s+(\d+)$/);

  if (!match) {
    throw new Error('The assigned Bible reference is invalid.');
  }

  const translation =
    BIBLE_TRANSLATIONS[translationKey] ||
    BIBLE_TRANSLATIONS.KJV;

  if (!translation) {
    throw new Error('The selected Bible translation is unavailable.');
  }

  /* Load Bible books */

  const booksResult = await bibleRequest({
    action: 'books',
    bibleId: translation.id
  });

  const books = responseArray(booksResult);

  const book = books.find(item =>
    normalizeBookName(item.name) ===
    normalizeBookName(match[1])
  );

  if (!book) {
    throw new Error(
      `Could not find ${match[1]} in the selected Bible.`
    );
  }

  /* Load chapters */

  let chapters = Array.isArray(book.chapters)
    ? book.chapters
    : [];

  if (!chapters.length) {

    const chapterResult = await bibleRequest({
      action: 'chapters',
      bibleId: translation.id,
      bookId: book.id
    });

    chapters = responseArray(chapterResult);

  }

  const selectedChapter = getReadableChapters(chapters)
    .find(chapter =>
      String(getChapterNumber(chapter)) ===
      String(match[2])
    );

  if (!selectedChapter) {
    throw new Error(`Could not find ${reference}.`);
  }

  /* Load chapter content */

  const contentResult = await bibleRequest({
    action: 'chapter',
    bibleId: translation.id,
    chapterId: selectedChapter.id
  });

  const chapter = responseObject(contentResult);

  if (!chapter?.content) {
    throw new Error(
      `The text for ${reference} could not be loaded.`
    );
  }

  return {
    reference: chapter.reference || reference,
    content: chapter.content,
    verses: extractVerses(chapter.content),
    translation: translation.name,
    translationKey
  };

}


/* =========================================================
   SELECT A KEY VERSE

   This selects a meaningful verse from the chapter.
   ========================================================= */

export function selectKeyVerse(verses) {

  if (!Array.isArray(verses) || !verses.length) {
    return null;
  }

  const preferred =
    /\b(god|lord|faith|love|mercy|grace|wisdom|trust|hope|salvation|peace|spirit|pray|word|promise|righteous)\b/i;

  return [...verses].sort((a, b) => {

    const score = verse =>
      (preferred.test(verse.text) ? 3 : 0) +
      Math.min(verse.text.length, 220) / 220;

    return score(b) - score(a);

  })[0] || verses[0];

}


/* =========================================================
   REFLECTION QUESTIONS

   Six questions for every daily chapter.
   ========================================================= */

export function getReflectionQuestions(reference) {

  return [

    `What are the main events, instructions or teachings recorded in ${reference}?`,

    'What does this chapter reveal about the nature, character and ways of God?',

    'Which verse or passage speaks to you most, and why does it stand out?',

    'Is there a command, warning, promise or example in this chapter that you should pay attention to?',

    'What can you learn from the people, decisions and events described in this chapter?',

    'How can you apply the message of this chapter to your personal life, faith and relationship with God?'

  ];

}


/* =========================================================
   DISPLAY CHAPTER OVERVIEW
   ========================================================= */

function displayChapterOverview(passage) {

  const target = document.getElementById(
    'dailyChapterOverview'
  );

  if (!target) return;

  target.innerHTML = `
    <p>
      <b>${escapeHTML(passage.reference)}</b>
      contains ${passage.verses.length} verses
      in the ${escapeHTML(passage.translation)}.
    </p>

    <p>
      Read the chapter carefully and follow the events
      from beginning to end. Pay attention to the people
      involved, the instructions given, the promises made
      and the lessons communicated.
    </p>

    <p>
      Do not rush through the chapter. Read it in context
      and consider how each part contributes to its overall
      message.
    </p>

    <p>
      <a href="#" id="dailyOpenPassage">
        Open ${escapeHTML(passage.reference)} in the Bible reader
      </a>
    </p>
  `;

  document
    .getElementById('dailyOpenPassage')
    ?.addEventListener('click', event => {

      event.preventDefault();

      document.getElementById('openBible')?.click();

    });

}


/* =========================================================
   DISPLAY KEY VERSE
   ========================================================= */

function displayKeyVerse(passage) {

  const verse = selectKeyVerse(passage.verses);

  const key = document.getElementById('dailyKeyVerse');

  const reference = document.getElementById(
    'dailyKeyVerseReference'
  );

  if (!verse) {

    if (key) {
      key.textContent = 'No key verse is available.';
    }

    return;

  }

  if (key) {
    key.textContent = `“${verse.text}”`;
  }

  if (reference) {

    reference.textContent =
      `${passage.reference}:${verse.number} · ${passage.translation}`;

  }

}


/* =========================================================
   DISPLAY STUDY EXPLANATION
   ========================================================= */

function displayStudyExplanation(passage) {

  const target = document.getElementById(
    'dailyStudyExplanation'
  );

  if (!target) return;

  const excerpts = passage.verses
    .filter(verse => verse.text.length > 45)
    .slice(0, 3);

  target.innerHTML = `

    <p>
      Use the Bible passage itself as the foundation
      of your study. Read each verse in its context
      and consider how it contributes to the chapter.
    </p>

    ${
      excerpts.length
        ? `
          <h3>Verses to consider</h3>

          <ol>
            ${excerpts.map(verse => `
              <li>
                <b>
                  ${escapeHTML(passage.reference)}:${verse.number}
                </b>
                — ${escapeHTML(verse.text)}
              </li>
            `).join('')}
          </ol>
        `
        : ''
    }

    <p>
      As you study, distinguish between what the passage
      actually says and what you understand from it.
      Consider its original context before drawing
      personal applications.
    </p>

  `;

}


/* =========================================================
   DISPLAY SIX REFLECTION QUESTIONS
   ========================================================= */

function displayReflectionQuestions(passage) {

  const target = document.getElementById(
    'dailyReflectionQuestions'
  );

  if (!target) return;

  const questions = getReflectionQuestions(
    passage.reference
  );

  target.innerHTML = `

    <ol class="reflection-questions">

      ${questions.map(question => `
        <li>${escapeHTML(question)}</li>
      `).join('')}

    </ol>

  `;

}


/* =========================================================
   LOAD THE DAILY CHAPTER STUDY
   ========================================================= */

export async function loadDailyChapterStudy() {

  const target = document.getElementById(
    'dailyChapterOverview'
  );

  if (!target || loadingStudy) return;

  loadingStudy = true;

  target.textContent = 'Loading your daily Bible study...';

  try {

    const { chapter } = getCurrentStudy();

    const passage = await fetchChapterData(
      chapter,
      'KJV'
    );

    currentPassage = passage;

    displayChapterOverview(passage);

    displayKeyVerse(passage);

    displayStudyExplanation(passage);

    displayReflectionQuestions(passage);

  } catch (error) {

    target.textContent =
      error.message ||
      'Unable to load this chapter. Please try again.';

    console.error('Daily study error:', error);

    toast(
      error.message ||
      'Unable to load your daily Bible study.'
    );

  } finally {

    loadingStudy = false;

  }

}


/* =========================================================
   SUPABASE USER
   ========================================================= */

async function requireUser() {

  const sb = await getSupabase();

  const { data, error } = await sb.auth.getUser();

  if (error) throw error;

  if (!data?.user) {
    throw new Error('Please log in to continue.');
  }

  currentUser = data.user;

  return {
    sb,
    user: data.user
  };

}


/* =========================================================
   LOAD DAILY PRIVATE NOTE
   ========================================================= */

export async function loadDailyNote() {

  const field = document.getElementById('dailyNote');

  if (!field) return;

  try {

    const { sb, user } = await requireUser();

    const { studyDate } = getCurrentStudy();

    if (!studyDate) {
      throw new Error('The study date could not be determined.');
    }

    const { data, error } = await sb
      .from('notes')
      .select('content')
      .eq('user_id', user.id)
      .eq('study_date', studyDate)
      .maybeSingle();

    if (error) throw error;

    field.value = data?.content || '';

  } catch (error) {

    console.error('Load daily note:', error);

    toast(friendlyAuthError(error));

  }

}


/* =========================================================
   SAVE DAILY PRIVATE NOTE

   Updates the existing daily note if one exists.
   Otherwise, creates a new note.
   ========================================================= */

export async function saveDailyNote() {

  const field = document.getElementById('dailyNote');

  const button = document.getElementById('saveDailyNote');

  if (!field || !button) return;

  const content = field.value.trim();

  if (!content) {

    toast('Write your note before saving.');

    return;

  }

  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = 'Saving...';

  try {

    const { sb, user } = await requireUser();

    const { studyDate, chapter } = getCurrentStudy();

    if (!studyDate) {
      throw new Error('The study date could not be determined.');
    }

    const { data: existing, error: findError } = await sb
      .from('notes')
      .select('id')
      .eq('user_id', user.id)
      .eq('study_date', studyDate)
      .maybeSingle();

    if (findError) throw findError;

    if (existing) {

      const { error } = await sb
        .from('notes')
        .update({
          chapter_reference: chapter,
          content,
          updated_at: new Date().toISOString()
        })
        .eq('id', existing.id);

      if (error) throw error;

    } else {

      const { error } = await sb
        .from('notes')
        .insert({
          user_id: user.id,
          study_date: studyDate,
          chapter_reference: chapter,
          content
        });

      if (error) throw error;

    }

    toast('Your daily note has been saved.');

  } catch (error) {

    console.error('Save daily note:', error);

    toast(friendlyAuthError(error));

  } finally {

    button.disabled = false;
    button.textContent = originalText || 'Save note';

  }

}


/* =========================================================
   INITIALISE DAILY STUDY PAGE
   ========================================================= */

export function initDailyStudy() {

  if (!document.getElementById('dailyChapterOverview')) {
    return;
  }

  loadDailyChapterStudy();

  loadDailyNote();

}


/* =========================================================
   PUBLIC API
   ========================================================= */

export function getCurrentPassage() {
  return currentPassage;
}

export function getCurrentUser() {
  return currentUser;
}

export function refreshDailyStudy() {
  loadingStudy = false;
  currentPassage = null;
  return loadDailyChapterStudy();
}


/* PAGE HEADER, THEME, QUICK ACTIONS AND SESSION — kept with this page. */
function setupPageShell() {
  let theme = localStorage.getItem('dw-theme') || 'light';
  const toggle = document.getElementById('themeToggle');
  const applyTheme = value => {
    theme = value;
    document.documentElement.dataset.theme = value;
    localStorage.setItem('dw-theme', value);
    document.querySelectorAll('[data-theme-logo]').forEach(img => {
      img.src = value === 'dark' ? '../assets/logo1.png' : '../assets/logo2.png';
    });
    toggle?.setAttribute('aria-label', value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    toggle?.setAttribute('aria-pressed', String(value === 'dark'));
  };
  applyTheme(theme);
  toggle?.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));

  const menu = document.getElementById('quickActionsMenu');
  const backdrop = document.getElementById('quickActionsBackdrop');
  const button = document.getElementById('quickActionsToggle');
  const close = document.getElementById('quickActionsClose');
  const shut = () => {
    menu?.classList.remove('is-open');
    if (backdrop) backdrop.hidden = true;
    button?.setAttribute('aria-expanded', 'false');
    menu?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('quick-actions-open');
  };
  const open = () => {
    menu?.classList.add('is-open');
    if (backdrop) backdrop.hidden = false;
    button?.setAttribute('aria-expanded', 'true');
    menu?.setAttribute('aria-hidden', 'false');
    document.body.classList.add('quick-actions-open');
  };
  button?.addEventListener('click', () => menu?.classList.contains('is-open') ? shut() : open());
  close?.addEventListener('click', shut);
  backdrop?.addEventListener('click', shut);
  menu?.querySelectorAll('a').forEach(link => link.addEventListener('click', shut));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') shut(); });

  const logout = document.getElementById('topLogoutButton');
  logout?.addEventListener('click', async () => {
    logout.disabled = true;
    logout.textContent = 'Logging out...';
    try {
      const sb = await getSupabase();
      const { error } = await sb.auth.signOut();
      if (error) throw error;
      window.location.replace('../index.html');
    } catch (error) {
      toast(friendlyAuthError(error));
      logout.disabled = false;
      logout.textContent = 'Log out';
    }
  });

  getSupabase().then(async sb => {
    const { data, error } = await sb.auth.getUser();
    if (error) throw error;
    if (!data.user) window.location.replace('../auth/login.html');
  }).catch(error => {
    console.error('Member page session:', error);
    toast(friendlyAuthError(error));
  });
}


import { createBibleReader } from '../bible/reader.js';
setupPageShell();
const reader = createBibleReader({
  getDailyChapter: () => {
    const passage = getCurrentPassage();
    const ref = passage?.reference || document.getElementById('studyChapterTitle')?.textContent || 'Genesis 1';
    const match = String(ref).match(/^(.+?)\\s+(\\d+)$/);
    return match ? { bookName: match[1], chapterNumber: match[2] } : { bookName: 'Genesis', chapterNumber: '1' };
  }
});
reader.init();
initDailyStudy();
document.getElementById('saveDailyNote')?.addEventListener('click', saveDailyNote);
