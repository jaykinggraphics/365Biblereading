
/* =========================================================
   DAILY WORD — BIBLE READER
   File: js/bible/reader.js

   Responsibilities:
   - Bible translation selection
   - Bible books and chapters
   - Verse-by-verse formatting
   - Bible reader modal
   - Previous chapter navigation
   - Verse bookmarking
   - Reader font controls
   - Text highlighting

   Connected to:
   - js/bible/translations.js
   - js/bible/api.js
   - js/helpers.js
   - js/app.js
   ========================================================= */

import {
  BIBLE_TRANSLATIONS,
  DEFAULT_BIBLE_TRANSLATION
} from './translations.js';

import {
  bibleRequest,
  responseArray,
  responseObject
} from './api.js';

import {
  escapeHTML,
  escapeAttribute,
  toast
} from '../helpers.js';


/* =========================================================
   READER STATE
   ========================================================= */

const bibleState = {
  translation: DEFAULT_BIBLE_TRANSLATION,
  books: [],
  currentBook: null,
  chapters: [],
  currentChapter: null,
  loading: false,
  requestNumber: 0,
  fontSize: 19,
  fontFamily: 'Ranade'
};

let initialized = false;


/* =========================================================
   READER INITIALISATION

   onBookmarkVerse:
     Receives (verseNumber, verseText, chapter)

   getDailyChapter:
     Returns { bookName, chapterNumber }

   onEscape:
     Optional callback for other application modals.
   ========================================================= */

export function createBibleReader({
  onBookmarkVerse = null,
  getDailyChapter = null,
  onEscape = null
} = {}) {

  /* =======================================================
     GET DAILY CHAPTER
     ======================================================= */

  function dailyChapter() {

    if (typeof getDailyChapter === 'function') {
      const result = getDailyChapter();

      if (result?.bookName && result?.chapterNumber) {
        return result;
      }
    }

    const heading =
      document.querySelector('.chapter-banner p')?.textContent ||
      document.querySelector('.page-intro p')?.textContent ||
      'Genesis 1';

    const match = heading.trim().match(/^(.*?)\s+(\d+)$/);

    return match
      ? {
          bookName: match[1],
          chapterNumber: match[2]
        }
      : {
          bookName: 'Genesis',
          chapterNumber: '1'
        };
  }


  /* =======================================================
     BOOK AND CHAPTER UTILITIES
     ======================================================= */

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


  function normalizeBookName(value) {

    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  }


  function findBookByName(name) {

    return bibleState.books.find(book =>
      normalizeBookName(book.name) === normalizeBookName(name)
    );

  }


  /* =======================================================
     VERSE-BY-VERSE CONTENT FORMATTING

     Removes unsafe HTML elements and attributes before
     displaying Bible content.
     ======================================================= */

  function formatBibleContent(html) {

    const parser = new DOMParser();

    const doc = parser.parseFromString(
      String(html || ''),
      'text/html'
    );

    const allowed = new Set([
      'P',
      'DIV',
      'SPAN',
      'I',
      'EM',
      'B',
      'STRONG',
      'H1',
      'H2',
      'H3',
      'H4',
      'SUP',
      'SUB',
      'BR',
      'HR',
      'SMALL'
    ]);

    function clean(node) {

      [...node.childNodes].forEach(child => {

        if (child.nodeType === Node.ELEMENT_NODE) {

          if (!allowed.has(child.tagName)) {

            const fragment = doc.createDocumentFragment();

            while (child.firstChild) {
              fragment.appendChild(child.firstChild);
            }

            child.replaceWith(fragment);

            return;
          }

          [...child.attributes].forEach(attribute => {
            child.removeAttribute(attribute.name);
          });

          clean(child);

        } else if (child.nodeType !== Node.TEXT_NODE) {

          child.remove();

        }

      });

    }

    clean(doc.body);

    doc.body.querySelectorAll('h1,h2,h3,h4').forEach(heading => {
      heading.classList.add('bible-section-heading');
    });

    const markerSelector =
      'span.v, span.verse-number, sup.verse-number';

    const verseMarkers = [
      ...doc.body.querySelectorAll(markerSelector)
    ];

    if (verseMarkers.length) {

      const verseGroups = [];

      let currentVerse = null;

      const originalNodes = [...doc.body.childNodes];

      originalNodes.forEach(node => {

        if (
          node.nodeType === Node.ELEMENT_NODE &&
          node.matches('h1,h2,h3,h4')
        ) {
          currentVerse = null;
          verseGroups.push(node.cloneNode(true));
          return;
        }

        const working = node.cloneNode(true);

        const markers = [
          ...(working.nodeType === Node.ELEMENT_NODE &&
          working.matches(markerSelector)
            ? [working]
            : []),

          ...(working.querySelectorAll
            ? [...working.querySelectorAll(markerSelector)]
            : [])
        ];

        if (!markers.length) {

          if (currentVerse) {

            currentVerse
              .querySelector('.bible-verse-text')
              ?.appendChild(working);

          } else if (working.textContent.trim()) {

            const wrapper = doc.createElement('div');

            wrapper.className = 'bible-intro-text';
            wrapper.appendChild(working);

            verseGroups.push(wrapper);

          }

          return;
        }

        markers.forEach((marker, index) => {

          const number = marker.textContent.trim();

          if (!/^\d+$/.test(number)) return;

          const row = doc.createElement('div');

          row.className = 'bible-verse';

          const numberElement = doc.createElement('span');

          numberElement.className = 'bible-verse-number';
          numberElement.textContent = number;

          const textElement = doc.createElement('span');

          textElement.className = 'bible-verse-text';

          let sibling = marker.nextSibling;

          while (sibling) {

            const next = sibling.nextSibling;

            textElement.appendChild(sibling);

            sibling = next;

          }

          marker.replaceWith(numberElement);

          row.appendChild(numberElement);
          row.appendChild(textElement);

          verseGroups.push(row);

          currentVerse = row;

        });

      });

      if (verseGroups.length) {

        doc.body.innerHTML = '';

        verseGroups.forEach(group => {
          doc.body.appendChild(group);
        });

      }

    }

    doc.body.querySelectorAll('p').forEach(paragraph => {
      paragraph.classList.add('bible-paragraph');
    });

    return doc.body.innerHTML;

  }


  /* =======================================================
     READER MESSAGES
     ======================================================= */

  function setReaderMessage(message) {

    const body = document.getElementById('readerBody');

    if (!body) return;

    body.innerHTML = `
      <div class="reader-loading">
        ${escapeHTML(message)}
      </div>
    `;

  }


  function setReaderLoading(loading) {

    bibleState.loading = loading;

    const body = document.getElementById('readerBody');

    if (body && loading) {
      body.innerHTML =
        '<div class="reader-loading">Loading Bible chapter...</div>';
    }

    [
      'bibleBook',
      'bibleChapter',
      'previousChapter'
    ].forEach(id => {

      const element = document.getElementById(id);

      if (element) {
        element.disabled = loading;
      }

    });

    document
      .querySelectorAll('.translation-tab')
      .forEach(tab => {
        tab.disabled = loading;
      });

  }


  /* =======================================================
     TRANSLATION TABS
     ======================================================= */

  function populateTranslationSelector() {

    const tabs = document.getElementById('bibleTranslationTabs');

    if (!tabs) return;

    tabs.innerHTML = Object.keys(BIBLE_TRANSLATIONS)
      .map(key => `
        <button
          type="button"
          class="translation-tab ${
            key === bibleState.translation ? 'active' : ''
          }"
          data-translation="${key}"
          role="tab"
          aria-selected="${key === bibleState.translation}"
        >
          ${key}
        </button>
      `)
      .join('');

    tabs.querySelectorAll('.translation-tab').forEach(button => {

      button.addEventListener('click', () => {
        changeBibleTranslation(button.dataset.translation);
      });

    });

  }


  /* =======================================================
     LOAD BIBLE BOOKS
     ======================================================= */

  async function loadBibleBooks() {

    const translation =
      BIBLE_TRANSLATIONS[bibleState.translation];

    const result = await bibleRequest({
      action: 'books',
      bibleId: translation.id
    });

    const books = responseArray(result);

    if (!books.length) {
      throw new Error('No Bible books were returned.');
    }

    bibleState.books = books;

    const select = document.getElementById('bibleBook');

    if (select) {

      select.innerHTML = books.map(book => `
        <option value="${escapeAttribute(book.id)}">
          ${escapeHTML(book.name)}
        </option>
      `).join('');

    }

    return books;

  }


  /* =======================================================
     LOAD CHAPTERS FOR A BOOK
     ======================================================= */

  async function loadBibleChapters(bookId) {

    const translation =
      BIBLE_TRANSLATIONS[bibleState.translation];

    const book = bibleState.books.find(item => item.id === bookId);

    let chapters = Array.isArray(book?.chapters)
      ? book.chapters
      : [];

    if (!chapters.length) {

      const result = await bibleRequest({
        action: 'chapters',
        bibleId: translation.id,
        bookId
      });

      chapters = responseArray(result);

    }

    chapters = getReadableChapters(chapters);

    if (!chapters.length) {
      throw new Error('Unable to load chapters for this book.');
    }

    bibleState.currentBook = bookId;
    bibleState.chapters = chapters;

    const select = document.getElementById('bibleChapter');

    if (select) {

      select.innerHTML = chapters.map(chapter => `
        <option value="${escapeAttribute(chapter.id)}">
          ${escapeHTML(
            getChapterNumber(chapter) ||
            String(chapter.id).split('.').pop()
          )}
        </option>
      `).join('');

    }

    return chapters;

  }


  /* =======================================================
     DISPLAY A BIBLE CHAPTER
     ======================================================= */

  async function displayBibleChapter(chapterId) {

    const translation =
      BIBLE_TRANSLATIONS[bibleState.translation];

    const requestId = ++bibleState.requestNumber;

    setReaderLoading(true);

    try {

      const result = await bibleRequest({
        action: 'chapter',
        bibleId: translation.id,
        chapterId
      });

      if (requestId !== bibleState.requestNumber) return;

      const chapter = responseObject(result);

      if (!chapter?.content) {
        throw new Error('This chapter has no readable content.');
      }

      bibleState.currentChapter = chapter;

      const heading = document.getElementById('readerChapterTitle');

      if (heading) {
        heading.textContent =
          chapter.reference || chapter.id || chapterId;
      }

      const body = document.getElementById('readerBody');

      if (body) {

        body.innerHTML = formatBibleContent(chapter.content);

        body.style.fontSize = `${bibleState.fontSize}px`;

        body.style.fontFamily =
          `${bibleState.fontFamily}, sans-serif`;

      }

      const copyright = document.getElementById('readerCopyright');

      if (copyright) {

        copyright.textContent = chapter.copyright || '';

        copyright.hidden = !chapter.copyright;

      }

      const chapterSelect =
        document.getElementById('bibleChapter');

      if (chapterSelect) {
        chapterSelect.value = chapterId;
      }

      const previous = document.getElementById('previousChapter');

      if (previous) {
        previous.disabled = !chapter.previous?.id;
      }

    } catch (error) {

      if (requestId === bibleState.requestNumber) {
        setReaderMessage(
          error.message || 'Unable to load this chapter.'
        );
      }

    } finally {

      if (requestId === bibleState.requestNumber) {

        bibleState.loading = false;

        [
          'bibleBook',
          'bibleChapter'
        ].forEach(id => {

          const element = document.getElementById(id);

          if (element) {
            element.disabled = false;
          }

        });

        const previous =
          document.getElementById('previousChapter');

        if (previous) {
          previous.disabled =
            !bibleState.currentChapter?.previous?.id;
        }

      }

    }

  }


  /* =======================================================
     OPEN BIBLE READER
     ======================================================= */

  async function openBibleReader() {

    const modal = document.getElementById('bibleModal');

    if (!modal) return;

    modal.classList.add('show');

    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');

    setReaderMessage('Preparing Bible reader...');

    try {

      populateTranslationSelector();

      await loadBibleBooks();

      const heading = dailyChapter();

      const book =
        findBookByName(heading.bookName) ||
        bibleState.books[0];

      if (!book) {
        throw new Error('The requested Bible book could not be found.');
      }

      const chapters = await loadBibleChapters(book.id);

      const wanted = chapters.find(chapter =>
        String(getChapterNumber(chapter)) ===
        String(heading.chapterNumber)
      ) || chapters[0];

      const bookSelect = document.getElementById('bibleBook');

      if (bookSelect) {
        bookSelect.value = book.id;
      }

      if (wanted) {

        const chapterSelect =
          document.getElementById('bibleChapter');

        if (chapterSelect) {
          chapterSelect.value = wanted.id;
        }

        await displayBibleChapter(wanted.id);

      }

    } catch (error) {

      setReaderMessage(
        error.message || 'Unable to prepare the Bible reader.'
      );

    }

  }


  /* =======================================================
     CLOSE BIBLE READER
     ======================================================= */

  function closeBibleReader() {

    const modal = document.getElementById('bibleModal');

    if (!modal) return;

    modal.classList.remove('show');

    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');

  }


  /* =======================================================
     CHANGE TRANSLATION
     ======================================================= */

  async function changeBibleTranslation(key) {

    if (
      !BIBLE_TRANSLATIONS[key] ||
      key === bibleState.translation ||
      bibleState.loading
    ) {
      return;
    }

    const previousBook = bibleState.books.find(
      book => book.id === bibleState.currentBook
    );

    const previousBookName =
      previousBook?.name || dailyChapter().bookName;

    const currentChapterNumber =
      getChapterNumber(bibleState.currentChapter) ||
      dailyChapter().chapterNumber;

    bibleState.translation = key;

    bibleState.currentChapter = null;
    bibleState.chapters = [];
    bibleState.currentBook = null;

    bibleState.requestNumber++;

    try {

      populateTranslationSelector();

      await loadBibleBooks();

      const book =
        findBookByName(previousBookName) ||
        bibleState.books[0];

      if (!book) {
        throw new Error(
          'Unable to find this book in the selected translation.'
        );
      }

      const chapters = await loadBibleChapters(book.id);

      const target = chapters.find(chapter =>
        String(getChapterNumber(chapter)) ===
        String(currentChapterNumber)
      ) || chapters[0];

      const bookSelect = document.getElementById('bibleBook');

      if (bookSelect) {
        bookSelect.value = book.id;
      }

      if (target) {

        const chapterSelect =
          document.getElementById('bibleChapter');

        if (chapterSelect) {
          chapterSelect.value = target.id;
        }

        await displayBibleChapter(target.id);

      }

    } catch (error) {

      setReaderMessage(
        error.message || 'Unable to switch translation.'
      );

    }

  }


  /* =======================================================
     CHANGE BIBLE BOOK
     ======================================================= */

  async function changeBibleBook(bookId) {

    if (!bookId || bibleState.loading) return;

    try {

      const chapters = await loadBibleChapters(bookId);

      if (chapters[0]) {

        const select =
          document.getElementById('bibleChapter');

        if (select) {
          select.value = chapters[0].id;
        }

        await displayBibleChapter(chapters[0].id);

      }

    } catch (error) {

      setReaderMessage(
        error.message || 'Unable to load this book.'
      );

    }

  }


  /* =======================================================
     CHANGE CHAPTER
     ======================================================= */

  async function changeBibleChapter(chapterId) {

    if (!chapterId || bibleState.loading) return;

    await displayBibleChapter(chapterId);

  }


  /* =======================================================
     PREVIOUS CHAPTER ONLY

     The reader intentionally has no Next chapter action.
     ======================================================= */

  async function previousBibleChapter() {

    const chapter = bibleState.currentChapter;

    if (!chapter || bibleState.loading) return;

    const target = chapter.previous?.id;

    if (!target) return;

    try {

      const bookId = target.split('.')[0];

      if (bookId !== bibleState.currentBook) {

        await loadBibleChapters(bookId);

        const bookSelect =
          document.getElementById('bibleBook');

        if (bookSelect) {
          bookSelect.value = bookId;
        }

      }

      const chapterSelect =
        document.getElementById('bibleChapter');

      if (chapterSelect) {
        chapterSelect.value = target;
      }

      await displayBibleChapter(target);

    } catch (error) {

      setReaderMessage(
        error.message || 'Unable to open the previous chapter.'
      );

    }

  }


  /* =======================================================
     VERSE BOOKMARKING

     The actual database operation is supplied by app.js.
     ======================================================= */

  function setupVerseBookmarks() {

    const body = document.getElementById('readerBody');

    if (!body || body.dataset.bookmarkBound === 'true') {
      return;
    }

    body.dataset.bookmarkBound = 'true';

    body.addEventListener('click', event => {

      const row = event.target.closest('.bible-verse');

      if (!row) return;

      const number = row
        .querySelector('.bible-verse-number')
        ?.textContent
        ?.trim();

      const text = row
        .querySelector('.bible-verse-text')
        ?.textContent
        ?.trim();

      if (!number || !text) return;

      if (!confirm(
        `Bookmark verse ${number}?\n\n${text}`
      )) {
        return;
      }

      if (typeof onBookmarkVerse !== 'function') {

        toast('Bookmark service is not connected yet.');

        return;

      }

      Promise.resolve(
        onBookmarkVerse(number, text, bibleState.currentChapter)
      ).catch(error => {

        console.error('Bookmark error:', error);

        toast(error.message || 'Unable to bookmark this verse.');

      });

    });

  }


  /* =======================================================
     FONT SIZE CONTROLS
     ======================================================= */

  function updateFontSize() {

    const body = document.getElementById('readerBody');

    if (body) {
      body.style.fontSize = `${bibleState.fontSize}px`;
    }

    const display = document.getElementById('fontSize');

    if (display) {
      display.textContent = bibleState.fontSize;
    }

  }


  function increaseFontSize() {

    bibleState.fontSize = Math.min(
      30,
      bibleState.fontSize + 1
    );

    updateFontSize();

  }


  function decreaseFontSize() {

    bibleState.fontSize = Math.max(
      13,
      bibleState.fontSize - 1
    );

    updateFontSize();

  }


  function changeFontFamily(fontFamily) {

    if (!fontFamily) return;

    bibleState.fontFamily = fontFamily;

    const body = document.getElementById('readerBody');

    if (body) {
      body.style.fontFamily = `${fontFamily}, sans-serif`;
    }

  }


  /* =======================================================
     TEXT HIGHLIGHTING
     ======================================================= */

  function setupTextHighlighting() {

    const body = document.getElementById('readerBody');

    const colour = document.getElementById('highlightColor');

    if (!body || body.dataset.highlightBound === 'true') {
      return;
    }

    body.dataset.highlightBound = 'true';

    body.addEventListener('mouseup', () => {

      const selection = window.getSelection();

      if (!selection || !selection.toString().trim()) {
        return;
      }

      try {

        const range = selection.getRangeAt(0);

        if (!body.contains(range.commonAncestorContainer)) {
          return;
        }

        const mark = document.createElement('mark');

        mark.style.background =
          colour?.value || '#fff09a';

        range.surroundContents(mark);

        selection.removeAllRanges();

      } catch (error) {

        // Some selections cannot be wrapped safely.
        // The reader remains usable.

      }

    });

  }


  /* =======================================================
     BIND READER EVENTS
     ======================================================= */

  function bindEvents() {

    const openButton = document.getElementById('openBible');

    const closeButton = document.getElementById('closeBible');

    const modal = document.getElementById('bibleModal');

    const bookSelect = document.getElementById('bibleBook');

    const chapterSelect = document.getElementById('bibleChapter');

    const previousButton =
      document.getElementById('previousChapter');

    const fontUp = document.getElementById('fontUp');

    const fontDown = document.getElementById('fontDown');

    const fontSelect = document.getElementById('readerFont');


    if (openButton) {
      openButton.addEventListener('click', openBibleReader);
    }

    if (closeButton) {
      closeButton.addEventListener('click', closeBibleReader);
    }

    if (modal) {

      modal.addEventListener('click', event => {

        if (event.target === modal) {
          closeBibleReader();
        }

      });

    }

    if (bookSelect) {

      bookSelect.addEventListener('change', event => {
        changeBibleBook(event.target.value);
      });

    }

    if (chapterSelect) {

      chapterSelect.addEventListener('change', event => {
        changeBibleChapter(event.target.value);
      });

    }

    if (previousButton) {
      previousButton.addEventListener('click', previousBibleChapter);
    }

    if (fontUp) {
      fontUp.addEventListener('click', increaseFontSize);
    }

    if (fontDown) {
      fontDown.addEventListener('click', decreaseFontSize);
    }

    if (fontSelect) {

      fontSelect.addEventListener('change', event => {
        changeFontFamily(event.target.value);
      });

    }

    setupVerseBookmarks();

    setupTextHighlighting();

    updateFontSize();

  }


  /* =======================================================
     KEYBOARD ESCAPE
     ======================================================= */

  function handleEscape(event) {

    if (event.key !== 'Escape') return;

    const modal = document.getElementById('bibleModal');

    if (modal?.classList.contains('show')) {
      closeBibleReader();
    }

    if (typeof onEscape === 'function') {
      onEscape(event);
    }

  }


  /* =======================================================
     INITIALISE ONCE
     ======================================================= */

  function init() {

    if (initialized) return;

    initialized = true;

    bindEvents();

    document.addEventListener('keydown', handleEscape);

  }


  /* =======================================================
     PUBLIC READER API

     These functions are available to js/app.js.
     ======================================================= */

  return {

    init,

    openBibleReader,
    closeBibleReader,

    loadBibleBooks,
    loadBibleChapters,
    displayBibleChapter,

    changeBibleTranslation,
    changeBibleBook,
    changeBibleChapter,

    previousBibleChapter,

    formatBibleContent,

    setupVerseBookmarks,

    getState() {
      return bibleState;
    },

    getCurrentChapter() {
      return bibleState.currentChapter;
    },

    getCurrentTranslation() {
      return bibleState.translation;
    }

  };

}
