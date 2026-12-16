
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
  BIBLE_LANGUAGES,
  BIBLE_TRANSLATIONS,
  DEFAULT_BIBLE_TRANSLATION,
  normalizeTranslationKey,
  getTranslationsGroupedByLanguage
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

function readSavedBibleTranslation() {
  try {
    const saved = localStorage.getItem('dw-bible-translation');
    return saved ? normalizeTranslationKey(saved) : DEFAULT_BIBLE_TRANSLATION;
  } catch {
    return DEFAULT_BIBLE_TRANSLATION;
  }
}

function saveBibleTranslation(key) {
  try {
    localStorage.setItem('dw-bible-translation', key);
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

function readSavedReaderPref(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val || fallback;
  } catch {
    return fallback;
  }
}

function saveReaderPref(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage failures.
  }
}

function readSavedHighlights() {
  try {
    const raw = localStorage.getItem('dw-bible-highlights');
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveHighlightsMap(map) {
  try {
    localStorage.setItem('dw-bible-highlights', JSON.stringify(map || {}));
  } catch {
    // Ignore storage failures.
  }
}

const savedFontSize = Number(readSavedReaderPref('dw-bible-font-size', '18'));
const savedFontFamily = readSavedReaderPref('dw-bible-font-family', 'Lora');
const savedLayoutMode = readSavedReaderPref('dw-bible-layout', 'paragraph');
const savedLineSpacing = readSavedReaderPref('dw-bible-spacing', 'comfortable');
const savedReaderTheme = readSavedReaderPref('dw-bible-theme', 'auto');

const bibleState = {
  language: 'All',
  translation: readSavedBibleTranslation(),
  books: [],
  currentBook: null,
  chapters: [],
  currentChapter: null,
  loading: false,
  requestNumber: 0,
  fontSize: Number.isFinite(savedFontSize) && savedFontSize >= 14 && savedFontSize <= 26 ? savedFontSize : 18,
  fontFamily: savedFontFamily === 'Ranade' ? 'Ranade' : 'Lora',
  layoutMode: savedLayoutMode === 'verse' ? 'verse' : 'paragraph',
  lineSpacing: ['compact', 'comfortable', 'relaxed'].includes(savedLineSpacing) ? savedLineSpacing : 'comfortable',
  readerTheme: ['auto', 'paper', 'sepia', 'night'].includes(savedReaderTheme) ? savedReaderTheme : 'auto',
  highlights: readSavedHighlights(),
  activeVerse: null
};

let initialized = false;
let bibleReaderScrollY = 0;
let bibleReaderBodyStyles = null;
const bibleRequestCache = new Map();

function cachedBibleRequest(payload) {
  const key = JSON.stringify(payload);
  if (bibleRequestCache.has(key)) return bibleRequestCache.get(key);
  const request = bibleRequest(payload).catch(error => {
    bibleRequestCache.delete(key);
    throw error;
  });
  bibleRequestCache.set(key, request);
  return request;
}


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
  onEscape = null,
  onClose = null,
  onChapterChange = null,
  standalone = false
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

    let clean = String(value || '')
      .trim()
      .replace(/^iii\s+/i, '3 ')
      .replace(/^ii\s+/i, '2 ')
      .replace(/^i\s+/i, '1 ')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

    if (clean === 'revelations') clean = 'revelation';
    if (clean === 'psalm') clean = 'psalms';
    if (clean === 'songofsongs') clean = 'songofsolomon';

    return clean;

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
      'SMALL',
      'Q'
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

          const originalClass = child.getAttribute('class') || '';
          const originalVerseNumber = child.getAttribute('data-number') || '';
          const classTokens = originalClass.split(/\s+/).filter(Boolean);
          if (classTokens.some(token => /^cl$/i.test(token))) {
            child.remove();
            return;
          }
          const verseTokens = classTokens.filter(token =>
            /^(v|verse-number)$/i.test(token)
          );
          const headingTokens = classTokens.filter(token =>
            /^(s[1-4]?|ms[1-3]?|mt[1-4]?|mte[1-4]?|heading|section-heading|chapter-heading|title)$/i.test(token)
          );
          const introTokens = classTokens.filter(token =>
            /^(d|intro|bible-intro-text)$/i.test(token)
          );
          const jesusTokens = classTokens.filter(token =>
            /^(wj|words-of-jesus|jesus-words|red-letter)$/i.test(token)
          );
          const smallCapsTokens = classTokens.filter(token =>
            /^(sc|nd)$/i.test(token)
          );
          const italicTokens = classTokens.filter(token =>
            /^(it|add)$/i.test(token)
          );
          const poetryTokens = classTokens.filter(token =>
            /^(q[1-4]?|li[1-4]?)$/i.test(token)
          );

          [...child.attributes].forEach(attribute => {
            child.removeAttribute(attribute.name);
          });

          // Restore only recognised, safe Bible-formatting classes.
          if (verseTokens.length) child.classList.add(...verseTokens);
          if (/^\d+$/.test(originalVerseNumber)) {
            child.setAttribute('data-number', originalVerseNumber);
          }
          if (headingTokens.length || /^H[1-4]$/.test(child.tagName)) {
            child.classList.add('bible-section-heading');
          }
          if (introTokens.length) {
            child.classList.add('bible-intro-text');
          }
          if (jesusTokens.length) {
            child.classList.add('bible-words-of-jesus');
          }
          if (smallCapsTokens.length) {
            child.classList.add('bible-small-caps');
          }
          if (italicTokens.length) {
            child.classList.add('bible-italic');
          }
          if (poetryTokens.length) {
            child.classList.add('bible-poetry');
          }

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

    const markerSelector = 'span.v, span.verse-number, sup.verse-number';
    const verseMarkers = [...doc.body.querySelectorAll(markerSelector)];

    if (verseMarkers.length) {
      const output = [];
      let looseParagraph = null;

      const ensureLooseParagraph = () => {
        if (!looseParagraph) {
          looseParagraph = doc.createElement('p');
          looseParagraph.className = 'bible-paragraph';
          output.push(looseParagraph);
        }
        return looseParagraph;
      };

      const appendFormattedBlock = (blockNode) => {
        const isPoetry = blockNode.classList?.contains('bible-poetry');
        const markers = [
          ...(blockNode.matches?.(markerSelector) ? [blockNode] : []),
          ...(blockNode.querySelectorAll ? [...blockNode.querySelectorAll(markerSelector)] : [])
        ];

        if (!markers.length) {
          if (blockNode.textContent.trim()) {
            const p = doc.createElement('p');
            p.className = blockNode.classList?.contains('bible-intro-text')
              ? 'bible-intro-text'
              : isPoetry
                ? 'bible-paragraph bible-poetry'
                : 'bible-paragraph';
            p.innerHTML = blockNode.innerHTML || escapeHTML(blockNode.textContent);
            output.push(p);
          }
          return;
        }

        const paragraph = doc.createElement('p');
        paragraph.className = isPoetry ? 'bible-paragraph bible-poetry' : 'bible-paragraph';

        // Preserve any text before the first marker
        let pre = markers[0].previousSibling;
        const leadingNodes = [];
        while (pre) {
          leadingNodes.unshift(pre);
          pre = pre.previousSibling;
        }
        leadingNodes.forEach(n => {
          if (n.textContent && n.textContent.trim()) {
            paragraph.appendChild(n.cloneNode(true));
          }
        });

        markers.forEach((marker, idx) => {
          const number = (marker.getAttribute('data-number') || marker.textContent).trim();
          if (!/^\d+$/.test(number)) return;

          const verseSpan = doc.createElement('span');
          verseSpan.className = 'bible-verse';
          verseSpan.setAttribute('data-verse', number);

          const numEl = doc.createElement('sup');
          numEl.className = 'bible-verse-number';
          numEl.textContent = number;

          const textEl = doc.createElement('span');
          textEl.className = 'bible-verse-text';

          // Collect all nodes between this marker and the next marker cleanly
          const nextMarker = markers[idx + 1] || null;
          if (marker.parentNode === blockNode && (!nextMarker || nextMarker.parentNode === blockNode)) {
            let cursor = marker.nextSibling;
            while (cursor && cursor !== nextMarker) {
              const next = cursor.nextSibling;
              textEl.appendChild(cursor.cloneNode(true));
              cursor = next;
            }
          } else {
            const range = doc.createRange();
            try {
              range.setStartAfter(marker);
              if (nextMarker) {
                range.setEndBefore(nextMarker);
              } else {
                range.setEnd(blockNode, blockNode.childNodes.length);
              }
              textEl.appendChild(range.cloneContents());
            } catch {}
          }

          // Trim excess leading space after the superscript number
          if (textEl.firstChild && textEl.firstChild.nodeType === Node.TEXT_NODE) {
            textEl.firstChild.textContent = textEl.firstChild.textContent.replace(/^\s+/, '');
          }

          verseSpan.append(numEl, textEl);
          paragraph.appendChild(verseSpan);
          if (idx < markers.length - 1) {
            paragraph.appendChild(doc.createTextNode(' '));
          }
        });

        if (paragraph.childNodes.length) {
          output.push(paragraph);
        }
      };

      [...doc.body.childNodes].forEach(node => {
        if (
          node.nodeType === Node.ELEMENT_NODE &&
          node.matches('.bible-section-heading,h1,h2,h3,h4')
        ) {
          looseParagraph = null;
          const h = doc.createElement('h3');
          h.className = 'bible-section-heading';
          h.textContent = node.textContent.trim();
          if (h.textContent) output.push(h);
          return;
        }

        if (
          node.nodeType === Node.ELEMENT_NODE &&
          node.matches('.bible-intro-text')
        ) {
          looseParagraph = null;
          const intro = doc.createElement('p');
          intro.className = 'bible-intro-text';
          intro.innerHTML = node.innerHTML;
          output.push(intro);
          return;
        }

        if (node.nodeType === Node.ELEMENT_NODE && /^(P|DIV)$/.test(node.tagName)) {
          looseParagraph = null;
          // Extract any nested headings first
          node.querySelectorAll('.bible-section-heading,h1,h2,h3,h4').forEach(nestedHeading => {
            const h = doc.createElement('h3');
            h.className = 'bible-section-heading';
            h.textContent = nestedHeading.textContent.trim();
            if (h.textContent) output.push(h);
            nestedHeading.remove();
          });
          appendFormattedBlock(node);
          return;
        }

        if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) {
          return;
        }

        // Loose top-level verse markers or text
        const targetP = ensureLooseParagraph();
        targetP.appendChild(node.cloneNode(true));
      });

      if (looseParagraph) {
        const idx = output.indexOf(looseParagraph);
        if (idx >= 0) {
          output.splice(idx, 1);
          appendFormattedBlock(looseParagraph);
        }
      }

      if (output.length) {
        doc.body.innerHTML = '';
        output.forEach(el => doc.body.appendChild(el));
      }
    }

    doc.body.querySelectorAll('p:not(.bible-intro-text)').forEach(paragraph => {
      paragraph.classList.add('bible-paragraph');
    });

    return doc.body.innerHTML;

  }


  /* =======================================================
     READER MESSAGES
     ======================================================= */

  function syncTopbarPills() {
    const bookSelect = document.getElementById('bibleBook');
    const chapterSelect = document.getElementById('bibleChapter');

    const bookName =
      bookSelect?.options[bookSelect.selectedIndex]?.textContent.trim() ||
      bibleState.books.find(b => b.id === bibleState.currentBook)?.name ||
      'Genesis';
    const chapterNum =
      chapterSelect?.options[chapterSelect.selectedIndex]?.textContent.trim() ||
      bibleState.currentChapter?.number ||
      '1';

    const bookChapterLabel = document.getElementById('bibleBookChapterLabel');
    if (bookChapterLabel) {
      bookChapterLabel.textContent = `${bookName} ${chapterNum}`;
    }

    const versionLabel = document.getElementById('bibleVersionLabel');
    if (versionLabel) {
      versionLabel.textContent = bibleState.translation || DEFAULT_BIBLE_TRANSLATION;
    }

    const triggers = [
      'bibleBookChapterTrigger',
      'bibleVersionTrigger'
    ];
    triggers.forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = bibleState.loading;
    });
  }

  function applyReaderAppearance() {
    const body = document.getElementById('readerBody');
    const modal = document.getElementById('bibleModal');
    if (modal) {
      if (bibleState.readerTheme && bibleState.readerTheme !== 'auto') {
        modal.setAttribute('data-reader-theme', bibleState.readerTheme);
      } else {
        modal.removeAttribute('data-reader-theme');
      }
    }
    if (!body) return;
    body.style.fontSize = `${bibleState.fontSize}px`;
    body.style.fontFamily = bibleState.fontFamily === 'Ranade'
      ? `'Ranade', sans-serif`
      : `'Lora', Georgia, serif`;
    const lineHeightMap = {
      compact: '1.62',
      comfortable: '1.9',
      relaxed: '2.18'
    };
    body.style.lineHeight = lineHeightMap[bibleState.lineSpacing] || '1.9';
    body.classList.toggle('is-verse-mode', bibleState.layoutMode === 'verse');
  }

  function syncChapterNavButtons(previousDisabled, nextDisabled) {
    ['previousChapter', 'floatingPreviousChapter'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.disabled = previousDisabled;
        btn.setAttribute('aria-disabled', String(previousDisabled));
      }
    });
    ['nextChapter', 'floatingNextChapter'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.disabled = nextDisabled;
        btn.setAttribute('aria-disabled', String(nextDisabled));
      }
    });
  }

  function setReaderMessage(message) {

    const body = document.getElementById('readerBody');
    const masthead = document.getElementById('readerChapterMasthead');
    if (masthead) masthead.hidden = true;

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
    const masthead = document.getElementById('readerChapterMasthead');

    if (body && loading) {
      if (masthead) masthead.hidden = true;
      body.innerHTML =
        '<div class="reader-loading">Loading Bible chapter...</div>';
    }

    [
      'bibleBook',
      'bibleChapter',
      'bibleVerse',
      'bibleLanguage',
      'bibleTranslation',
      'previousChapter',
      'nextChapter',
      'floatingPreviousChapter',
      'floatingNextChapter'
    ].forEach(id => {

      const element = document.getElementById(id);

      if (element) {
        element.disabled = loading;
      }

    });

    syncTopbarPills();

  }


  /* =======================================================
     LANGUAGE & TRANSLATION DROPDOWNS
     ======================================================= */

  function populateLanguageSelector() {

    const select = document.getElementById('bibleLanguage');

    if (!select) return;

    select.innerHTML = [
      '<option value="All">All languages</option>',
      ...BIBLE_LANGUAGES.map(lang => `
        <option value="${escapeAttribute(lang)}">${escapeHTML(lang)}</option>
      `)
    ].join('');

    select.value = bibleState.language || 'All';
    select.disabled = bibleState.loading;

  }

  function populateTranslationSelector() {

    const select = document.getElementById('bibleTranslation');

    if (!select) return;

    const groups = getTranslationsGroupedByLanguage(bibleState.language);

    select.innerHTML = groups
      .map(({ language, items }) => `
        <optgroup label="${escapeAttribute(language)}">
          ${items.map(item => `
            <option value="${escapeAttribute(item.key)}">
              ${escapeHTML(item.key)} — ${escapeHTML(item.name || item.key)}
            </option>
          `).join('')}
        </optgroup>
      `)
      .join('');

    const availableKeys = groups.flatMap(group => group.items.map(item => item.key));
    if (availableKeys.includes(bibleState.translation)) {
      select.value = bibleState.translation;
    } else if (availableKeys.length) {
      select.value = availableKeys[0];
    }

    select.disabled = bibleState.loading;

  }


  /* =======================================================
     PRELOAD TODAY'S ASSIGNED CHAPTER
     Runs as the Study page initialises, before the reader opens.
     Cached in-flight requests are shared with the modal if opened early.
     ======================================================= */

  async function prefetchDailyChapter() {
    try {
      const translation = BIBLE_TRANSLATIONS[bibleState.translation];
      if (!translation) return;

      const booksResult = await cachedBibleRequest({
        action: 'books',
        bibleId: translation.id
      });
      const books = responseArray(booksResult);
      if (!books.length) return;

      const heading = dailyChapter();
      const book = books.find(item =>
        normalizeBookName(item.name) === normalizeBookName(heading.bookName)
      ) || books[0];
      if (!book) return;

      const chaptersResult = Array.isArray(book.chapters) && book.chapters.length
        ? { data: book.chapters }
        : await cachedBibleRequest({
            action: 'chapters',
            bibleId: translation.id,
            bookId: book.id
          });

      const chapters = getReadableChapters(responseArray(chaptersResult));
      const target = chapters.find(chapter =>
        String(getChapterNumber(chapter)) === String(heading.chapterNumber)
      ) || chapters[0];
      if (!target) return;

      await cachedBibleRequest({
        action: 'chapter',
        bibleId: translation.id,
        chapterId: target.id
      });
    } catch (error) {
      // Preloading is best-effort; normal reader loading handles errors.
    }
  }


  /* =======================================================
     LOAD BIBLE BOOKS
     ======================================================= */

  async function loadBibleBooks() {

    const translation =
      BIBLE_TRANSLATIONS[bibleState.translation];

    const result = await cachedBibleRequest({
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

  async function fetchChaptersForBook(bookId) {
    const translation = BIBLE_TRANSLATIONS[bibleState.translation];
    const book = bibleState.books.find(item => item.id === bookId);

    let chapters = Array.isArray(book?.chapters) ? book.chapters : [];

    if (!chapters.length) {
      const result = await cachedBibleRequest({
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

    return chapters;
  }

  async function loadBibleChapters(bookId) {
    const chapters = await fetchChaptersForBook(bookId);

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

  function extractVerseNumbersFromChapterHtml(rawHtml) {
    if (!rawHtml) return [];
    const probe = document.createElement('div');
    probe.innerHTML = formatBibleContent(rawHtml);
    return [...probe.querySelectorAll('.bible-verse-number')]
      .map(node => node.textContent.trim())
      .filter(number => /^\d+$/.test(number));
  }


  /* =======================================================
     VERSE SELECTOR
     ======================================================= */

  function populateVerseSelector() {
    const select = document.getElementById('bibleVerse');
    const body = document.getElementById('readerBody');
    if (!select || !body) return;
    const verses = [...body.querySelectorAll('.bible-verse-number')]
      .map(node => node.textContent.trim())
      .filter(number => /^\d+$/.test(number));
    select.innerHTML = '<option value="">All verses</option>' +
      verses.map(number => `<option value="${escapeAttribute(number)}">Verse ${escapeHTML(number)}</option>`).join('');
    select.value = '';
    select.disabled = !verses.length || bibleState.loading;
  }

  function clearVerseFocusOnManualScroll(body) {
    if (!body || body.dataset.manualFocusClearBound === 'true') return;

    const clearFocus = () => {
      dismissVerseActionDock();
    };

    body.addEventListener('wheel', clearFocus, { passive: true });
    body.addEventListener('keydown', event => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
        clearFocus();
      }
    });

    body.dataset.manualFocusClearBound = 'true';
  }


  function focusSelectedVerse(value) {
    const body = document.getElementById('readerBody');
    const stage = document.getElementById('bibleReaderStage') || body;
    if (!body) return;

    body.querySelectorAll('.bible-verse.is-focused').forEach(row => {
      row.classList.remove('is-focused');
    });

    syncTopbarPills();

    if (!value) {
      dismissVerseActionDock();
      stage.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const target = [...body.querySelectorAll('.bible-verse')].find(row =>
      (row.getAttribute('data-verse') || row.querySelector('.bible-verse-number')?.textContent.trim()) === String(value)
    );

    if (!target) return;

    clearVerseFocusOnManualScroll(body);
    target.classList.add('is-focused');
    showVerseActionDock(target);

    const stageRect = stage.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const targetTop = stage.scrollTop + targetRect.top - stageRect.top;
    const centeredTop = targetTop - (stage.clientHeight - target.offsetHeight) / 2;

    stage.scrollTo({
      top: Math.max(0, centeredTop),
      behavior: 'smooth'
    });
  }


  async function getAdjacentChapterId(direction) {
    const current = bibleState.currentChapter;
    if (!current) return null;

    const linkedId = current[direction]?.id;
    if (linkedId) return linkedId;

    const currentBookIndex = bibleState.books.findIndex(
      book => book.id === bibleState.currentBook
    );
    if (currentBookIndex < 0) return null;

    const currentIndex = bibleState.chapters.findIndex(
      chapter => chapter.id === current.id
    );
    const step = direction === 'next' ? 1 : -1;
    const adjacentIndex = currentIndex + step;

    if (adjacentIndex >= 0 && adjacentIndex < bibleState.chapters.length) {
      return bibleState.chapters[adjacentIndex].id;
    }

    const adjacentBook = bibleState.books[currentBookIndex + step];
    if (!adjacentBook) return null;

    let chapters = Array.isArray(adjacentBook.chapters)
      ? adjacentBook.chapters
      : [];

    if (!chapters.length) {
      const result = await cachedBibleRequest({
        action: 'chapters',
        bibleId: BIBLE_TRANSLATIONS[bibleState.translation].id,
        bookId: adjacentBook.id
      });
      chapters = responseArray(result);
    }

    chapters = getReadableChapters(chapters);
    if (!chapters.length) return null;

    return direction === 'next'
      ? chapters[0].id
      : chapters[chapters.length - 1].id;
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

      const result = await cachedBibleRequest({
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

      const body = document.getElementById('readerBody');
      const stage = document.getElementById('bibleReaderStage') || body;

      stopChapterAudio();
      dismissVerseActionDock();

      if (body) {

        body.innerHTML = formatBibleContent(chapter.content);
        applyReaderAppearance();
        applyChapterHighlights();

      }

      const chapterSelect =
        document.getElementById('bibleChapter');

      if (chapterSelect) {
        chapterSelect.value = chapterId;
      }

      const bookName =
        bibleState.books.find(b => b.id === bibleState.currentBook)?.name ||
        String(chapter.reference || '').replace(/\s+\d+$/, '') ||
        'Scripture';
      const chapterNum =
        chapter.number ||
        getChapterNumber(chapter) ||
        String(chapterId).split('.').pop() ||
        '';

      const masthead = document.getElementById('readerChapterMasthead');
      const mastBook = document.getElementById('readerMastheadBook');
      const mastNum = document.getElementById('readerMastheadNumber');
      const mastVer = document.getElementById('readerMastheadVersion');
      if (masthead && mastBook && mastNum && mastVer) {
        mastBook.textContent = bookName;
        mastNum.textContent = chapterNum;
        mastVer.textContent = translation?.name || bibleState.translation;
        masthead.hidden = false;
      }

      populateVerseSelector();
      syncTopbarPills();
      if (stage) {
        stage.scrollTop = 0;
      }
      updateScrollProgress();

      const copyright = document.getElementById('readerCopyright');

      if (copyright) {

        copyright.textContent = chapter.copyright || '';

        copyright.hidden = !chapter.copyright;

      }

      const [previousId, nextId] = await Promise.all([
        getAdjacentChapterId('previous'),
        getAdjacentChapterId('next')
      ]);
      if (requestId !== bibleState.requestNumber) return;

      syncChapterNavButtons(!previousId, !nextId);

      if (typeof onChapterChange === 'function') {
        onChapterChange({
          bookId: bibleState.currentBook,
          bookName,
          chapterNumber: chapterNum,
          chapterId: chapter.id,
          translation: bibleState.translation
        });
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
          'bibleChapter',
          'bibleVerse',
          'bibleLanguage',
          'bibleTranslation'
        ].forEach(id => {

          const element = document.getElementById(id);

          if (element) {
            element.disabled = false;
          }

        });

        syncTopbarPills();
      }

    }

  }


  /* =======================================================
     OPEN BIBLE READER
     ======================================================= */

  async function openBibleReader() {

    const modal = document.getElementById('bibleModal');

    if (!modal) return;

    /* Freeze the page behind the reader without losing its scroll position (modal mode only). */
    if (!standalone) {
      bibleReaderScrollY = window.scrollY || window.pageYOffset || 0;
      bibleReaderBodyStyles = {
        position: document.body.style.position,
        top: document.body.style.top,
        left: document.body.style.left,
        right: document.body.style.right,
        width: document.body.style.width
      };

      document.documentElement.classList.add('modal-open');
      document.body.classList.add('modal-open');
      document.body.style.position = 'fixed';
      document.body.style.top = `-${bibleReaderScrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
    }

    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');

    setReaderMessage('Preparing Bible reader...');

    try {

      populateLanguageSelector();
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

    if (typeof onClose === 'function') {
      const handled = onClose();
      if (handled === true) return;
    }

    stopChapterAudio();
    dismissVerseActionDock();
    closeCompareVerseModal();
    closeReaderPopovers();

    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');

    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');

    /* Restore the body's original inline styles and exact page position. */
    if (bibleReaderBodyStyles) {
      document.body.style.position = bibleReaderBodyStyles.position;
      document.body.style.top = bibleReaderBodyStyles.top;
      document.body.style.left = bibleReaderBodyStyles.left;
      document.body.style.right = bibleReaderBodyStyles.right;
      document.body.style.width = bibleReaderBodyStyles.width;
      bibleReaderBodyStyles = null;
    }

    window.scrollTo(0, bibleReaderScrollY);

  }


  /* =======================================================
     CHANGE TRANSLATION
     ======================================================= */

  async function changeBibleTranslation(rawKey) {

    const key = normalizeTranslationKey(rawKey);

    if (
      !BIBLE_TRANSLATIONS[key] ||
      key === bibleState.translation ||
      bibleState.loading
    ) {
      return;
    }

    // Capture the reader's actual selection before changing translation.
    // The dropdowns are the source of truth because the daily-plan passage
    // is only the initial reader position, not the user's current selection.
    const bookSelect = document.getElementById('bibleBook');
    const chapterSelect = document.getElementById('bibleChapter');
    const verseSelect = document.getElementById('bibleVerse');

    const selectedBook =
      bibleState.books.find(book => book.id === (bookSelect?.value || bibleState.currentBook)) ||
      bibleState.books.find(book => book.id === bibleState.currentBook);

    const previousBookName =
      selectedBook?.name ||
      bibleState.currentChapter?.reference?.trim().match(/^(.*?)\s+\d+$/)?.[1] ||
      dailyChapter().bookName;

    const selectedChapter =
      bibleState.chapters.find(chapter =>
        chapter.id === (chapterSelect?.value || bibleState.currentChapter?.id)
      ) || bibleState.currentChapter;

    const currentChapterNumber =
      getChapterNumber(selectedChapter) ||
      bibleState.currentChapter?.reference?.trim().match(/\s+(\d+)$/)?.[1] ||
      dailyChapter().chapterNumber;

    const selectedVerse = verseSelect?.value || '';

    bibleState.translation = key;
    saveBibleTranslation(key);
    setReaderLoading(true);

    bibleState.currentChapter = null;
    bibleState.chapters = [];
    bibleState.currentBook = null;
    bibleState.requestNumber++;

    try {
      populateLanguageSelector();
      populateTranslationSelector();
      await loadBibleBooks();

      // Match by the selected book's name in the new translation. Never
      // silently fall back to the first book (Genesis) if it is not found.
      const book = findBookByName(previousBookName);
      if (!book) {
        throw new Error(
          `Unable to find ${previousBookName} in the selected translation.`
        );
      }

      const chapters = await loadBibleChapters(book.id);
      const target = chapters.find(chapter =>
        String(getChapterNumber(chapter)) === String(currentChapterNumber)
      );

      if (!target) {
        throw new Error(
          `Unable to find ${previousBookName} ${currentChapterNumber} in the selected translation.`
        );
      }

      if (bookSelect) bookSelect.value = book.id;
      if (chapterSelect) chapterSelect.value = target.id;

      await displayBibleChapter(target.id);

      // Keep the same verse selected when it exists in the new translation.
      if (selectedVerse && verseSelect) {
        const verseExists = [...verseSelect.options].some(
          option => option.value === selectedVerse
        );
        if (verseExists) {
          verseSelect.value = selectedVerse;
          focusSelectedVerse(selectedVerse);
        }
      }

    } catch (error) {
      setReaderLoading(false);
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
     CHAPTER NAVIGATION
     Load the adjacent chapter, including across book boundaries.
     ======================================================= */

  async function navigateBibleChapter(direction) {
    const chapter = bibleState.currentChapter;
    if (!chapter || bibleState.loading) return;

    const target = await getAdjacentChapterId(direction);
    if (!target) return;

    try {
      const bookId = target.split('.')[0];

      if (bookId !== bibleState.currentBook) {
        await loadBibleChapters(bookId);
        const bookSelect = document.getElementById('bibleBook');
        if (bookSelect) {
          bookSelect.value = bookId;
        }
      }

      const chapterSelect = document.getElementById('bibleChapter');
      if (chapterSelect) chapterSelect.value = target;

      await displayBibleChapter(target);
    } catch (error) {
      setReaderMessage(
        error.message || `Unable to open the ${direction === 'next' ? 'next' : 'previous'} chapter.`
      );
    }
  }

  async function previousBibleChapter() {
    return navigateBibleChapter('previous');
  }

  async function nextBibleChapter() {
    return navigateBibleChapter('next');
  }

  /* =======================================================
     CHAPTER HIGHLIGHTS, VERSE DOCK, COMPARE & AUDIO
     ======================================================= */

  function currentChapterHighlightPrefix() {
    const chId = String(bibleState.currentChapter?.id || '').trim().toUpperCase();
    if (chId) return chId;
    const book = String(bibleState.currentBook || 'GEN').toUpperCase();
    const num = String(bibleState.currentChapter?.number || '1');
    return `${book}.${num}`;
  }

  function applyChapterHighlights() {
    const body = document.getElementById('readerBody');
    if (!body) return;
    const prefix = currentChapterHighlightPrefix();
    body.querySelectorAll('.bible-verse').forEach(verseEl => {
      const vNum = verseEl.getAttribute('data-verse') || verseEl.querySelector('.bible-verse-number')?.textContent.trim();
      const key = vNum ? `${prefix}:${vNum}` : '';
      const color = key ? bibleState.highlights[key] : '';
      if (color) {
        verseEl.setAttribute('data-highlight', color);
      } else {
        verseEl.removeAttribute('data-highlight');
      }
    });
  }

  function setActiveVerseHighlight(color) {
    const verse = bibleState.activeVerse;
    if (!verse?.number) return;
    const key = `${currentChapterHighlightPrefix()}:${verse.number}`;
    if (color) {
      bibleState.highlights[key] = color;
    } else {
      delete bibleState.highlights[key];
    }
    saveHighlightsMap(bibleState.highlights);
    applyChapterHighlights();
  }

  let activeVerseRow = null;
  let activeVerseOffsetY = null;
  let activeVerseClientX = null;

  function positionVerseActionDock(row = activeVerseRow) {
    if (!standalone) return;
    const dock = document.getElementById('bibleVerseActionBar');
    if (!dock || dock.hidden || !row || !row.isConnected) return;

    const rowRect = row.getBoundingClientRect();
    const stage = document.getElementById('bibleReaderStage');
    const stageRect = stage ? stage.getBoundingClientRect() : null;
    const footer = document.querySelector('.public-footer');
    const footerRect = footer ? footer.getBoundingClientRect() : null;

    if (stageRect && (rowRect.bottom < stageRect.top + 4 || rowRect.top > stageRect.bottom - 4)) {
      dismissVerseActionDock();
      return;
    }

    dock.classList.add('is-anchored');
    const dockWidth = dock.offsetWidth || Math.min(390, window.innerWidth - 24);
    const dockHeight = dock.offsetHeight || 56;

    const minTop = Math.max(12, stageRect ? stageRect.top + 8 : 88);
    const maxBottom = Math.min(
      window.innerHeight - 16,
      footerRect ? footerRect.top - 16 : window.innerHeight - 16,
      stageRect ? stageRect.bottom - 10 : window.innerHeight - 16
    );
    const maxTop = Math.max(minTop, maxBottom - dockHeight);

    let anchorTop = rowRect.top;
    let anchorBottom = rowRect.bottom;
    if (Number.isFinite(activeVerseOffsetY)) {
      const tappedY = rowRect.top + activeVerseOffsetY;
      if (tappedY >= rowRect.top - 8 && tappedY <= rowRect.bottom + 8) {
        anchorTop = Math.max(rowRect.top, tappedY - 14);
        anchorBottom = Math.min(rowRect.bottom, tappedY + 14);
      }
    }

    let top;
    if (anchorBottom + 12 + dockHeight <= maxBottom) {
      top = Math.max(minTop, anchorBottom + 12);
    } else if (anchorTop - 12 - dockHeight >= minTop) {
      top = anchorTop - 12 - dockHeight;
    } else {
      top = Math.min(maxTop, Math.max(minTop, anchorBottom + 8));
    }

    const centerX = Number.isFinite(activeVerseClientX)
      ? activeVerseClientX
      : (rowRect.left + rowRect.width / 2);
    const maxLeft = Math.max(12, window.innerWidth - dockWidth - 12);
    const left = Math.min(maxLeft, Math.max(12, centerX - dockWidth / 2));

    dock.style.left = `${Math.round(left)}px`;
    dock.style.top = `${Math.round(top)}px`;
  }

  function dismissVerseActionDock() {
    const dock = document.getElementById('bibleVerseActionBar');
    if (dock) {
      dock.hidden = true;
      dock.classList.remove('is-anchored');
      dock.style.left = '';
      dock.style.top = '';
    }
    activeVerseRow = null;
    activeVerseOffsetY = null;
    activeVerseClientX = null;
    bibleState.activeVerse = null;
    const body = document.getElementById('readerBody');
    if (body) {
      body.querySelectorAll('.bible-verse.is-focused').forEach(el => {
        el.classList.remove('is-focused');
      });
    }
  }

  function showVerseActionDock(row, coords = null) {
    const dock = document.getElementById('bibleVerseActionBar');
    const refEl = document.getElementById('bibleDockRef');
    if (!dock || !row) return;

    const number = row.getAttribute('data-verse') || row.querySelector('.bible-verse-number')?.textContent?.trim();
    const text = row.querySelector('.bible-verse-text')?.textContent?.replace(/\s+/g, ' ').trim();
    if (!number || !text) return;

    const bookName =
      bibleState.books.find(b => b.id === bibleState.currentBook)?.name ||
      String(bibleState.currentChapter?.reference || '').replace(/\s+\d+$/, '') ||
      'Scripture';
    const chapterNum =
      bibleState.currentChapter?.number ||
      getChapterNumber(bibleState.currentChapter) ||
      String(bibleState.currentChapter?.id || '').split('.').pop() ||
      '1';

    const refLabel = `${bookName} ${chapterNum}:${number}`;
    bibleState.activeVerse = {
      number,
      text,
      bookName,
      chapterNum,
      reference: refLabel
    };

    const highlightKey = `${currentChapterHighlightPrefix()}:${number}`;
    const currentHighlight = bibleState.highlights[highlightKey] || '';
    const clearBtn = document.getElementById('bibleDockClearHighlight') || dock.querySelector('.biblecom-swatch-clear');
    if (clearBtn) {
      clearBtn.hidden = !currentHighlight;
    }
    dock.querySelectorAll('.biblecom-swatch').forEach(btn => {
      btn.classList.toggle('is-active', Boolean(currentHighlight) && btn.getAttribute('data-color') === currentHighlight);
    });

    if (refEl) refEl.textContent = refLabel;

    activeVerseRow = row;
    const rowRect = row.getBoundingClientRect();
    activeVerseOffsetY = coords && Number.isFinite(coords.y) ? (coords.y - rowRect.top) : null;
    activeVerseClientX = coords && Number.isFinite(coords.x) ? coords.x : null;

    if (standalone) {
      dock.style.visibility = 'hidden';
      dock.hidden = false;
      positionVerseActionDock(row);
      dock.style.visibility = '';
    } else {
      dock.hidden = false;
    }
  }

  function closeCompareVerseModal() {
    const backdrop = document.getElementById('bibleCompareVerseModal');
    if (backdrop) backdrop.hidden = true;
  }

  function extractVerseTextFromHtml(html, verseNum) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(html || ''), 'text/html');
    const markerSelector = 'span.v, span.verse-number, sup.verse-number';
    const markers = [...doc.querySelectorAll(markerSelector)];
    const targetMarkers = markers.filter(m =>
      (m.getAttribute('data-number') || m.textContent || '').trim() === String(verseNum)
    );
    if (!targetMarkers.length) return '';

    const chunks = [];
    targetMarkers.forEach(marker => {
      const idx = markers.indexOf(marker);
      const next = markers[idx + 1] || null;
      const parent = marker.parentElement;
      if (!parent) return;
      const range = doc.createRange();
      try {
        range.setStartAfter(marker);
        if (next && parent.contains(next)) {
          range.setEndBefore(next);
        } else {
          range.setEnd(parent, parent.childNodes.length);
        }
        const piece = range.toString().replace(/\s+/g, ' ').trim();
        if (piece) chunks.push(piece);
      } catch {}
    });
    return chunks.join(' ').trim();
  }

  async function openVerseCompareSheet() {
    const verse = bibleState.activeVerse;
    const backdrop = document.getElementById('bibleCompareVerseModal');
    const titleEl = document.getElementById('bibleCompareTitle');
    const bodyEl = document.getElementById('bibleCompareBody');
    if (!verse || !backdrop || !bodyEl) return;

    if (titleEl) titleEl.textContent = `Compare ${verse.reference}`;
    bodyEl.innerHTML = '<div class="reader-loading">Loading versions...</div>';
    backdrop.hidden = false;

    const currentVer = bibleState.translation;
    const candidates = [currentVer, 'NKJV', 'NLT', 'AMP', 'ESV', 'NIV', 'KJV', 'YCB', 'IGBOB', 'OHCB', 'PCM'];
    const keys = [...new Set(candidates)].filter(k => BIBLE_TRANSLATIONS[k]);

    const chNum = verse.chapterNum;
    const curBookId = String(bibleState.currentBook || 'GEN').toUpperCase();

    const cards = await Promise.allSettled(
      keys.map(async key => {
        const meta = BIBLE_TRANSLATIONS[key];
        const chapterId = `${curBookId}.${chNum}`;
        const res = await cachedBibleRequest({
          action: 'chapter',
          bibleId: meta.id,
          chapterId
        });
        const ch = responseObject(res);
        const verseText = extractVerseTextFromHtml(ch?.content || '', verse.number);
        return { key, name: meta.name, language: meta.language, text: verseText };
      })
    );

    bodyEl.replaceChildren();
    let rendered = 0;
    cards.forEach(result => {
      if (result.status !== 'fulfilled' || !result.value?.text) return;
      rendered++;
      const card = document.createElement('div');
      card.className = 'biblecom-compare-card';
      const ver = document.createElement('span');
      ver.className = 'biblecom-compare-ver';
      ver.textContent = `${result.value.key} · ${result.value.name} (${result.value.language})`;
      const txt = document.createElement('p');
      txt.className = 'biblecom-compare-txt';
      txt.textContent = result.value.text;
      card.append(ver, txt);
      bodyEl.appendChild(card);
    });

    if (!rendered) {
      bodyEl.innerHTML = '<div class="reader-loading">Unable to load comparisons for this verse.</div>';
    }
  }

  let audioActive = false;
  let audioQueueToken = 0;
  let activeAudioUtterance = null;
  let audioKeepAliveTimer = null;
  let audioStartDelayTimer = null;
  let cachedVoices = [];

  const AUDIO_LANGUAGE_TAGS = {
    English: ['en-US', 'en-GB', 'en'],
    Yoruba: ['yo-NG', 'yo', 'en-NG', 'en'],
    Igbo: ['ig-NG', 'ig', 'en-NG', 'en'],
    Hausa: ['ha-NG', 'ha', 'en-NG', 'en'],
    'Nigerian Pidgin': ['en-NG', 'pcm', 'en-GB', 'en'],
  };

  function refreshSpeechVoices() {
    try {
      if (window.speechSynthesis && typeof window.speechSynthesis.getVoices === 'function') {
        const list = window.speechSynthesis.getVoices();
        if (Array.isArray(list) && list.length) {
          cachedVoices = list;
        }
      }
    } catch {
      // Ignore voice enumeration errors.
    }
    return cachedVoices;
  }

  function pickReaderSpeechVoice() {
    const voices = refreshSpeechVoices();
    const translationMeta = BIBLE_TRANSLATIONS[bibleState.translation];
    const langTags = AUDIO_LANGUAGE_TAGS[translationMeta?.language] || ['en-US', 'en'];
    const preferredLang = langTags[0];

    if (!voices.length) {
      return { voice: null, lang: preferredLang };
    }

    for (const tag of langTags) {
      const lowerTag = tag.toLowerCase();
      const exact = voices.find((v) => String(v.lang || '').toLowerCase() === lowerTag);
      if (exact) return { voice: exact, lang: exact.lang || tag };
      const prefix = lowerTag.split('-')[0];
      const byPrefix = voices.find((v) => String(v.lang || '').toLowerCase().startsWith(`${prefix}-`) || String(v.lang || '').toLowerCase() === prefix);
      if (byPrefix) return { voice: byPrefix, lang: byPrefix.lang || tag };
    }

    const fallbackVoice = voices.find((v) => v.default) || voices[0];
    return {
      voice: fallbackVoice || null,
      lang: fallbackVoice?.lang || preferredLang,
    };
  }

  function clearAudioTimers() {
    if (audioKeepAliveTimer) {
      clearInterval(audioKeepAliveTimer);
      audioKeepAliveTimer = null;
    }
    if (audioStartDelayTimer) {
      clearTimeout(audioStartDelayTimer);
      audioStartDelayTimer = null;
    }
  }

  function stopChapterAudio() {
    audioQueueToken++;
    audioActive = false;
    activeAudioUtterance = null;
    clearAudioTimers();
    try {
      if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
        window.speechSynthesis.cancel();
      }
    } catch {}
    const audioBtn = document.getElementById('bibleAudioTrigger');
    if (audioBtn) {
      audioBtn.classList.remove('is-playing');
      audioBtn.setAttribute('aria-label', 'Listen to chapter');
      audioBtn.setAttribute('title', 'Listen to chapter');
    }
    const body = document.getElementById('readerBody');
    if (body) {
      body.querySelectorAll('.bible-verse.is-speaking').forEach(el => {
        el.classList.remove('is-speaking');
      });
    }
  }

  function toggleChapterAudio() {
    if (audioActive) {
      stopChapterAudio();
      return;
    }
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      toast('Audio reading is not supported in this browser.');
      return;
    }
    const body = document.getElementById('readerBody');
    const verses = body ? [...body.querySelectorAll('.bible-verse')] : [];
    if (!verses.length) {
      toast('Wait for the chapter to finish loading before listening.');
      return;
    }

    const synth = window.speechSynthesis;
    const needsCancel = Boolean(synth.speaking || synth.pending);
    clearAudioTimers();
    audioQueueToken++;
    audioActive = true;
    const token = audioQueueToken;

    const audioBtn = document.getElementById('bibleAudioTrigger');
    if (audioBtn) {
      audioBtn.classList.add('is-playing');
      audioBtn.setAttribute('aria-label', 'Stop listening');
      audioBtn.setAttribute('title', 'Stop listening');
    }

    // Chromium keeps long speech queues paused occasionally; nudge resume while active.
    audioKeepAliveTimer = setInterval(() => {
      if (!audioActive || token !== audioQueueToken) {
        clearAudioTimers();
        return;
      }
      try {
        if (synth.paused) {
          synth.resume();
        }
      } catch {}
    }, 10000);

    const speakIndex = (idx, allowVoiceFallback = true) => {
      if (!audioActive || token !== audioQueueToken || idx >= verses.length) {
        stopChapterAudio();
        return;
      }
      body.querySelectorAll('.bible-verse.is-speaking').forEach(el => {
        el.classList.remove('is-speaking');
      });
      const row = verses[idx];
      row.classList.add('is-speaking');
      try {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {}

      const text = row.querySelector('.bible-verse-text')?.textContent?.replace(/\s+/g, ' ').trim();
      if (!text) {
        speakIndex(idx + 1, true);
        return;
      }

      const utter = new SpeechSynthesisUtterance(text);
      const picked = pickReaderSpeechVoice();
      utter.lang = picked.lang;
      if (allowVoiceFallback && picked.voice) {
        utter.voice = picked.voice;
      }
      utter.rate = 0.98;
      utter.pitch = 1;
      utter.volume = 1;
      activeAudioUtterance = utter;

      let utteranceStarted = false;
      const startWatchdog = setTimeout(() => {
        if (
          utteranceStarted ||
          !audioActive ||
          token !== audioQueueToken ||
          activeAudioUtterance !== utter
        ) {
          return;
        }
        if (!synth.speaking && !synth.pending) {
          if (allowVoiceFallback && utter.voice) {
            speakIndex(idx, false);
          } else {
            stopChapterAudio();
            toast('Audio voice could not start on this browser or device.');
          }
        }
      }, 3000);

      utter.onstart = () => {
        utteranceStarted = true;
        clearTimeout(startWatchdog);
      };

      utter.onend = () => {
        clearTimeout(startWatchdog);
        if (activeAudioUtterance === utter) {
          activeAudioUtterance = null;
        }
        if (audioActive && token === audioQueueToken) {
          speakIndex(idx + 1, true);
        }
      };

      utter.onerror = (event) => {
        clearTimeout(startWatchdog);
        if (activeAudioUtterance === utter) {
          activeAudioUtterance = null;
        }
        const errCode = String(event?.error || '');
        if (!audioActive || token !== audioQueueToken) {
          return;
        }
        if (errCode === 'canceled' || errCode === 'interrupted') {
          stopChapterAudio();
          return;
        }
        if (allowVoiceFallback && utter.voice) {
          speakIndex(idx, false);
          return;
        }
        stopChapterAudio();
        if (errCode === 'not-allowed') {
          toast('Audio playback was blocked by browser permissions.');
        } else {
          toast('No speech voice is available on this device or browser.');
        }
      };

      try {
        if (synth.paused) {
          synth.resume();
        }
        synth.speak(utter);
      } catch {
        stopChapterAudio();
        toast('Unable to start audio reading in this browser.');
      }
    };

    if (needsCancel) {
      try {
        synth.cancel();
      } catch {}
      audioStartDelayTimer = setTimeout(() => {
        audioStartDelayTimer = null;
        if (audioActive && token === audioQueueToken) {
          speakIndex(0, true);
        }
      }, 60);
    } else {
      speakIndex(0, true);
    }
  }

  function updateScrollProgress() {
    const fill = document.getElementById('bibleScrollProgress');
    const stage = document.getElementById('bibleReaderStage');
    if (!fill || !stage) return;
    const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
    const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (stage.scrollTop / maxScroll) * 100)) : 0;
    fill.style.width = `${pct.toFixed(1)}%`;
  }

  function setupVerseBookmarks() {
    const body = document.getElementById('readerBody');
    if (!body || body.dataset.bookmarkBound === 'true') return;
    body.dataset.bookmarkBound = 'true';

    body.addEventListener('click', event => {
      if (window.getSelection && window.getSelection().toString().trim()) {
        return;
      }

      const row = event.target.closest('.bible-verse');
      if (!row) {
        dismissVerseActionDock();
        return;
      }

      const wasFocused = row.classList.contains('is-focused');
      body.querySelectorAll('.bible-verse.is-focused').forEach(el => {
        el.classList.remove('is-focused');
      });

      if (wasFocused) {
        dismissVerseActionDock();
        return;
      }

      row.classList.add('is-focused');
      showVerseActionDock(row, { x: event.clientX, y: event.clientY });
    });
  }


  /* =======================================================
     FONT & ARRANGEMENT CONTROLS
     ======================================================= */

  function updateFontSize() {

    applyReaderAppearance();

    const display = document.getElementById('fontSize');

    if (display) {
      display.textContent = bibleState.fontSize;
    }

  }


  function increaseFontSize() {

    bibleState.fontSize = Math.min(
      26,
      bibleState.fontSize + 1
    );
    saveReaderPref('dw-bible-font-size', bibleState.fontSize);

    updateFontSize();

  }


  function decreaseFontSize() {

    bibleState.fontSize = Math.max(
      14,
      bibleState.fontSize - 1
    );
    saveReaderPref('dw-bible-font-size', bibleState.fontSize);

    updateFontSize();

  }


  function changeFontFamily(fontFamily) {

    if (!fontFamily) return;

    bibleState.fontFamily = fontFamily === 'Ranade' ? 'Ranade' : 'Lora';
    saveReaderPref('dw-bible-font-family', bibleState.fontFamily);
    applyReaderAppearance();

  }

  function changeLayoutMode(mode) {

    bibleState.layoutMode = mode === 'verse' ? 'verse' : 'paragraph';
    saveReaderPref('dw-bible-layout', bibleState.layoutMode);
    applyReaderAppearance();

  }

  function changeLineSpacing(spacing) {

    bibleState.lineSpacing = ['compact', 'comfortable', 'relaxed'].includes(spacing)
      ? spacing
      : 'comfortable';
    saveReaderPref('dw-bible-spacing', bibleState.lineSpacing);
    applyReaderAppearance();

  }

  function changeReaderTheme(theme) {

    bibleState.readerTheme = ['auto', 'paper', 'sepia', 'night'].includes(theme)
      ? theme
      : 'auto';
    saveReaderPref('dw-bible-theme', bibleState.readerTheme);
    applyReaderAppearance();

  }


  /* =======================================================
     TEXT HIGHLIGHTING
     ======================================================= */

  function setupTextHighlighting() {
    // Verse highlighting is handled cleanly via the verse action dock color swatches.
  }


  /* =======================================================
     BIBLE.COM STYLE POPOVER PICKERS
     ======================================================= */

  let activePopover = null;

  function closeReaderPopovers() {
    document.querySelectorAll('.biblecom-popover, .biblecom-version-backdrop, .biblecom-book-backdrop').forEach(el => {
      el.hidden = true;
    });
    ['bibleBookChapterTrigger', 'bibleVersionTrigger', 'bibleDisplayTrigger'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
    activePopover = null;
  }

  function positionPopover(popover, trigger, narrow = false, alignRight = false) {
    const rect = trigger.getBoundingClientRect();
    const isMobile = window.innerWidth <= 700;
    const desktopMax = narrow ? 296 : 352;
    const mobileMax = narrow ? 276 : 300;
    const maxW = Math.min(isMobile ? mobileMax : desktopMax, window.innerWidth - (isMobile && narrow ? 28 : 32));
    const desiredLeft = alignRight ? rect.right - maxW : rect.left;
    const left = Math.max(14, Math.min(desiredLeft, window.innerWidth - maxW - 14));
    popover.style.left = `${left}px`;

    if (rect.top > window.innerHeight / 2) {
      const bottomOffset = Math.max(12, window.innerHeight - rect.top + 12);
      popover.style.top = 'auto';
      popover.style.bottom = `${bottomOffset}px`;
      popover.style.maxHeight = `${Math.max(180, rect.top - 24)}px`;
    } else {
      const maxTop = Math.max(12, window.innerHeight - (isMobile ? 250 : 320));
      popover.style.bottom = 'auto';
      popover.style.top = `${Math.min(rect.bottom + 6, maxTop)}px`;
      popover.style.maxHeight = '';
    }
    popover.hidden = false;
  }

  function ensurePopoverElement(id, narrow = false) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = narrow ? 'biblecom-popover biblecom-popover-narrow' : 'biblecom-popover';
      el.setAttribute('role', 'dialog');
      el.hidden = true;
      el.addEventListener('click', event => {
        event.stopPropagation();
      });
      document.body.appendChild(el);
    }
    return el;
  }

  function ensureBookSheetElement() {
    let backdrop = document.getElementById('biblecomBookBackdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'biblecomBookBackdrop';
      backdrop.className = 'biblecom-book-backdrop';
      backdrop.hidden = true;
      backdrop.addEventListener('click', event => {
        if (event.target === backdrop) {
          closeReaderPopovers();
        }
      });

      const sheet = document.createElement('div');
      sheet.id = 'biblecomBookChapterPopover';
      sheet.className = 'biblecom-book-sheet';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', 'Select Bible Passage');
      sheet.addEventListener('click', event => event.stopPropagation());
      backdrop.appendChild(sheet);

      const host = document.getElementById('bibleModal') || document.body;
      host.appendChild(backdrop);
    }
    return {
      backdrop,
      sheet: document.getElementById('biblecomBookChapterPopover'),
    };
  }

  function openBookChapterPopover(trigger) {
    if (bibleState.loading) return;
    if (activePopover === 'bookChapter') {
      closeReaderPopovers();
      return;
    }
    closeReaderPopovers();

    const { backdrop, sheet } = ensureBookSheetElement();
    let activeStep = 'books';
    let pendingBook = bibleState.books.find(b => b.id === bibleState.currentBook) || bibleState.books[0] || null;
    let pendingChapters = [];
    let pendingChapter = null;
    let pendingVerses = [];
    let busyStep = false;
    let loadingVerses = false;
    let verseLoadError = '';

    const commitBookChapterAndVerse = async (verseNum = '') => {
      if (!pendingBook || !pendingChapter) return;
      closeReaderPopovers();

      const bookSelect = document.getElementById('bibleBook');
      if (bookSelect) bookSelect.value = pendingBook.id;

      await loadBibleChapters(pendingBook.id);

      const chSelect = document.getElementById('bibleChapter');
      if (chSelect) chSelect.value = pendingChapter.id;

      await displayBibleChapter(pendingChapter.id);

      if (verseNum) {
        const verseSelect = document.getElementById('bibleVerse');
        if (verseSelect) verseSelect.value = verseNum;
        focusSelectedVerse(verseNum);
      }
    };

    const render = () => {
      sheet.replaceChildren();

      const chNumDisplay = pendingChapter
        ? (getChapterNumber(pendingChapter) || String(pendingChapter.id).split('.').pop())
        : '';

      const header = document.createElement('div');
      header.className = 'biblecom-vs-header';

      const leftSlot = document.createElement('div');
      leftSlot.className = 'biblecom-vs-header-left';
      if (activeStep !== 'books') {
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'biblecom-vs-back';
        const backLabel = activeStep === 'verses' ? (pendingBook?.name || 'Chapters') : 'Books';
        backBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>${escapeHTML(backLabel)}</span>`;
        backBtn.onclick = () => {
          if (busyStep) return;
          activeStep = activeStep === 'verses' ? 'chapters' : 'books';
          verseLoadError = '';
          render();
        };
        leftSlot.appendChild(backBtn);
      }

      const title = document.createElement('h3');
      title.className = 'biblecom-vs-title';
      if (activeStep === 'books') {
        title.textContent = 'Select Book';
      } else if (activeStep === 'chapters') {
        title.textContent = pendingBook ? pendingBook.name : 'Select Chapter';
      } else {
        title.textContent = pendingBook ? `${pendingBook.name} ${chNumDisplay}` : 'Select Verse';
      }

      const rightSlot = document.createElement('div');
      rightSlot.className = 'biblecom-vs-header-right';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'reader-close';
      closeBtn.setAttribute('aria-label', 'Close book picker');
      closeBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      closeBtn.onclick = () => closeReaderPopovers();
      rightSlot.appendChild(closeBtn);

      header.append(leftSlot, title, rightSlot);
      sheet.appendChild(header);

      const body = document.createElement('div');
      body.className = 'biblecom-vs-body';

      if (activeStep === 'books') {
        const list = document.createElement('div');
        list.className = 'biblecom-book-list-clean';

        bibleState.books.forEach(book => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `biblecom-book-item${book.id === (pendingBook?.id || bibleState.currentBook) ? ' is-selected' : ''}`;
          btn.textContent = book.name;
          btn.onclick = async () => {
            if (busyStep) return;
            busyStep = true;
            try {
              pendingBook = book;
              pendingChapters = await fetchChaptersForBook(book.id);
              pendingChapter = null;
              pendingVerses = [];
              verseLoadError = '';
              activeStep = 'chapters';
              render();
            } catch (error) {
              toast(error?.message || 'Unable to load chapters for this book.');
            } finally {
              busyStep = false;
            }
          };
          list.appendChild(btn);
        });

        body.appendChild(list);
        sheet.appendChild(body);
        const selectedEl = list.querySelector('.is-selected');
        if (selectedEl) {
          requestAnimationFrame(() => selectedEl.scrollIntoView({ block: 'center' }));
        }
      } else if (activeStep === 'chapters') {
        const grid = document.createElement('div');
        grid.className = 'biblecom-chapter-grid';

        pendingChapters.forEach(ch => {
          const chNum = getChapterNumber(ch) || String(ch.id).split('.').pop();
          const isCurrent = ch.id === bibleState.currentChapter?.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `biblecom-chapter-cell${isCurrent ? ' is-selected' : ''}`;
          btn.textContent = chNum;
          btn.onclick = async () => {
            if (busyStep) return;
            busyStep = true;
            pendingChapter = ch;
            pendingVerses = [];
            verseLoadError = '';
            loadingVerses = true;
            activeStep = 'verses';
            render();

            try {
              const translation = BIBLE_TRANSLATIONS[bibleState.translation];
              const result = await cachedBibleRequest({
                action: 'chapter',
                bibleId: translation.id,
                chapterId: ch.id
              });
              const chapter = responseObject(result);
              pendingVerses = extractVerseNumbersFromChapterHtml(chapter?.content || '');
              if (!pendingVerses.length) {
                await commitBookChapterAndVerse('');
                return;
              }
            } catch (error) {
              verseLoadError = error?.message || 'Unable to load verses for this chapter.';
            } finally {
              loadingVerses = false;
              busyStep = false;
              if (activeStep === 'verses') {
                render();
              }
            }
          };
          grid.appendChild(btn);
        });

        body.appendChild(grid);
        sheet.appendChild(body);
      } else {
        if (loadingVerses) {
          const loading = document.createElement('div');
          loading.className = 'reader-loading';
          loading.textContent = 'Preparing verses...';
          body.appendChild(loading);
          sheet.appendChild(body);
          return;
        }

        if (verseLoadError) {
          const empty = document.createElement('div');
          empty.className = 'biblecom-vs-empty';
          empty.textContent = verseLoadError;
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'biblecom-vs-reset-btn';
          retryBtn.textContent = 'Open Chapter Anyway';
          retryBtn.onclick = () => commitBookChapterAndVerse('');
          empty.appendChild(retryBtn);
          body.appendChild(empty);
          sheet.appendChild(body);
          return;
        }

        const grid = document.createElement('div');
        grid.className = 'biblecom-chapter-grid';

        const activeVerseVal =
          pendingChapter?.id === bibleState.currentChapter?.id
            ? document.getElementById('bibleVerse')?.value
            : '';

        pendingVerses.forEach(num => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `biblecom-chapter-cell${activeVerseVal === num ? ' is-selected' : ''}`;
          btn.textContent = num;
          btn.onclick = () => {
            if (busyStep) return;
            busyStep = true;
            commitBookChapterAndVerse(num).finally(() => {
              busyStep = false;
            });
          };
          grid.appendChild(btn);
        });

        body.appendChild(grid);
        sheet.appendChild(body);
      }
    };

    render();
    backdrop.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    activePopover = 'bookChapter';
  }

  function ensureVersionSheetElement() {
    let backdrop = document.getElementById('biblecomVersionBackdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'biblecomVersionBackdrop';
      backdrop.className = 'biblecom-version-backdrop';
      backdrop.hidden = true;
      backdrop.addEventListener('click', event => {
        if (event.target === backdrop) {
          closeReaderPopovers();
        }
      });

      const sheet = document.createElement('div');
      sheet.id = 'biblecomVersionPopover';
      sheet.className = 'biblecom-version-sheet';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', 'Bible Versions');
      sheet.addEventListener('click', event => event.stopPropagation());
      backdrop.appendChild(sheet);

      const host = document.getElementById('bibleModal') || document.body;
      host.appendChild(backdrop);
    }
    return {
      backdrop,
      sheet: document.getElementById('biblecomVersionPopover'),
    };
  }

  function getTranslationAvailabilityLabel(meta) {
    const id = String(meta?.id || '');
    if (id === 'eng-amp') return 'Live + Offline fallback';
    return 'Offline ready';
  }

  function openVersionPopover(trigger) {
    if (bibleState.loading) return;
    if (activePopover === 'version') {
      closeReaderPopovers();
      return;
    }
    closeReaderPopovers();

    const { backdrop, sheet } = ensureVersionSheetElement();
    let selectedLanguage = bibleState.language || 'All';
    let currentView = 'versions';

    const selectVersion = (key) => {
      closeReaderPopovers();
      const verSelect = document.getElementById('bibleTranslation');
      if (verSelect) verSelect.value = key;
      changeBibleTranslation(key);
    };

    const buildVersionRow = (item) => {
      const isCurrent = item.key === bibleState.translation;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `biblecom-vs-item${isCurrent ? ' is-selected' : ''}`;

      const main = document.createElement('div');
      main.className = 'biblecom-vs-item-main';

      const abbr = document.createElement('span');
      abbr.className = 'biblecom-vs-abbr';
      abbr.textContent = item.key;

      const textWrap = document.createElement('div');
      textWrap.className = 'biblecom-vs-item-text';

      const name = document.createElement('span');
      name.className = 'biblecom-vs-name';
      name.textContent = item.name || item.key;

      const meta = document.createElement('span');
      meta.className = 'biblecom-vs-meta';
      meta.textContent = `${item.language || 'English'} • ${getTranslationAvailabilityLabel(item)}`;

      textWrap.append(name, meta);
      main.append(abbr, textWrap);

      const check = document.createElement('span');
      check.className = 'biblecom-vs-check';
      check.textContent = isCurrent ? '✓' : '›';

      row.append(main, check);
      row.onclick = () => selectVersion(item.key);
      return row;
    };

    const render = () => {
      sheet.replaceChildren();

      const header = document.createElement('div');
      header.className = 'biblecom-vs-header';

      const leftSlot = document.createElement('div');
      leftSlot.className = 'biblecom-vs-header-left';
      if (currentView === 'languages') {
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'biblecom-vs-back';
        backBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>Versions</span>';
        backBtn.onclick = () => {
          currentView = 'versions';
          render();
        };
        leftSlot.appendChild(backBtn);
      }

      const title = document.createElement('h3');
      title.className = 'biblecom-vs-title';
      title.textContent = currentView === 'languages' ? 'Languages' : 'Versions';

      const rightSlot = document.createElement('div');
      rightSlot.className = 'biblecom-vs-header-right';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'reader-close';
      closeBtn.setAttribute('aria-label', 'Close versions');
      closeBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      closeBtn.onclick = () => closeReaderPopovers();
      rightSlot.appendChild(closeBtn);

      header.append(leftSlot, title, rightSlot);
      sheet.appendChild(header);

      if (currentView === 'versions') {
        const controls = document.createElement('div');
        controls.className = 'biblecom-vs-controls';

        const totalForLang = getTranslationsGroupedByLanguage(selectedLanguage)
          .reduce((sum, g) => sum + g.items.length, 0);
        const langBar = document.createElement('button');
        langBar.type = 'button';
        langBar.className = 'biblecom-vs-lang-bar';

        const langLeft = document.createElement('div');
        langLeft.className = 'biblecom-vs-lang-left';
        langLeft.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><span class="biblecom-vs-lang-label">Language</span>';

        const langRight = document.createElement('div');
        langRight.className = 'biblecom-vs-lang-right';
        const displayLang = selectedLanguage === 'All' ? 'All Languages' : selectedLanguage;
        const strong = document.createElement('strong');
        strong.textContent = displayLang;
        const count = document.createElement('span');
        count.textContent = `(${totalForLang})`;
        langRight.append(strong, count);
        langRight.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>');

        langBar.append(langLeft, langRight);
        langBar.onclick = () => {
          currentView = 'languages';
          render();
        };
        controls.appendChild(langBar);
        sheet.appendChild(controls);
      }

      const body = document.createElement('div');
      body.className = 'biblecom-vs-body';

      if (currentView === 'versions') {
        const groups = getTranslationsGroupedByLanguage(selectedLanguage);
        groups.forEach(group => {
          if (!group.items.length) return;
          const sec = document.createElement('div');
          sec.className = 'biblecom-vs-section';

          const secTitle = document.createElement('div');
          secTitle.className = 'biblecom-vs-section-title';
          secTitle.textContent = `${group.language} (${group.items.length})`;

          const list = document.createElement('div');
          list.className = 'biblecom-vs-list';
          group.items.forEach(item => list.appendChild(buildVersionRow(item)));

          sec.append(secTitle, list);
          body.appendChild(sec);
        });
      } else {
        const allCount = Object.keys(BIBLE_TRANSLATIONS).length;
        const langOptions = [
          { value: 'All', label: 'All Languages', count: allCount },
          ...BIBLE_LANGUAGES.map(lang => ({
            value: lang,
            label: lang,
            count: getTranslationsGroupedByLanguage(lang).reduce((sum, g) => sum + g.items.length, 0),
          })),
        ];

        const sec = document.createElement('div');
        sec.className = 'biblecom-vs-section';
        const secTitle = document.createElement('div');
        secTitle.className = 'biblecom-vs-section-title';
        secTitle.textContent = 'Available Languages';

        const list = document.createElement('div');
        list.className = 'biblecom-vs-list';

        langOptions.forEach(opt => {
          const isCurrent = selectedLanguage === opt.value;
          const row = document.createElement('button');
          row.type = 'button';
          row.className = `biblecom-vs-lang-row${isCurrent ? ' is-selected' : ''}`;

          const name = document.createElement('span');
          name.className = 'biblecom-vs-lang-row-name';
          name.textContent = opt.label;

          const meta = document.createElement('span');
          meta.className = 'biblecom-vs-lang-row-meta';
          meta.textContent = `${opt.count} ${opt.count === 1 ? 'version' : 'versions'}`;

          const check = document.createElement('span');
          check.className = 'biblecom-vs-check';
          check.textContent = isCurrent ? '✓' : '›';

          const right = document.createElement('div');
          right.className = 'biblecom-vs-lang-row-meta';
          right.append(meta, check);

          row.append(name, right);
          row.onclick = () => {
            selectedLanguage = opt.value;
            bibleState.language = opt.value;
            const langSelect = document.getElementById('bibleLanguage');
            if (langSelect) langSelect.value = opt.value;
            populateTranslationSelector();
            currentView = 'versions';
            render();
          };
          list.appendChild(row);
        });

        sec.append(secTitle, list);
        body.appendChild(sec);
      }

      sheet.appendChild(body);
    };

    render();
    backdrop.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    activePopover = 'version';
  }

  function openDisplayPopover(trigger) {
    if (activePopover === 'display') {
      closeReaderPopovers();
      return;
    }
    closeReaderPopovers();

    const popover = ensurePopoverElement('biblecomDisplayPopover', true);
    popover.replaceChildren();

    const header = document.createElement('div');
    header.className = 'biblecom-popover-header';
    const title = document.createElement('span');
    title.className = 'biblecom-popover-title';
    title.textContent = 'Reading Settings';
    header.appendChild(title);
    popover.appendChild(header);

    const body = document.createElement('div');
    body.className = 'biblecom-popover-body';

    const block = document.createElement('div');
    block.className = 'biblecom-settings-block';

    // Font size group
    const sizeGroup = document.createElement('div');
    sizeGroup.className = 'biblecom-setting-group';
    const sizeLabel = document.createElement('span');
    sizeLabel.className = 'biblecom-setting-label';
    sizeLabel.textContent = 'Text size';
    const sizeRow = document.createElement('div');
    sizeRow.className = 'biblecom-font-row';

    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'biblecom-font-step';
    decBtn.textContent = 'A−';

    const readout = document.createElement('span');
    readout.className = 'biblecom-font-readout';

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'biblecom-font-step';
    incBtn.textContent = 'A+';

    sizeRow.append(decBtn, readout, incBtn);
    sizeGroup.append(sizeLabel, sizeRow);

    // Font family group
    const fontGroup = document.createElement('div');
    fontGroup.className = 'biblecom-setting-group';
    const fontLabel = document.createElement('span');
    fontLabel.className = 'biblecom-setting-label';
    fontLabel.textContent = 'Font style';
    const fontSeg = document.createElement('div');
    fontSeg.className = 'biblecom-segmented';

    const serifBtn = document.createElement('button');
    serifBtn.type = 'button';
    serifBtn.className = 'biblecom-seg-btn';
    serifBtn.textContent = 'Serif';

    const sansBtn = document.createElement('button');
    sansBtn.type = 'button';
    sansBtn.className = 'biblecom-seg-btn';
    sansBtn.textContent = 'Sans';

    fontSeg.append(serifBtn, sansBtn);
    fontGroup.append(fontLabel, fontSeg);

    // Reading arrangement group
    const layoutGroup = document.createElement('div');
    layoutGroup.className = 'biblecom-setting-group';
    const layoutLabel = document.createElement('span');
    layoutLabel.className = 'biblecom-setting-label';
    layoutLabel.textContent = 'Reading arrangement';
    const layoutSeg = document.createElement('div');
    layoutSeg.className = 'biblecom-segmented';

    const paraBtn = document.createElement('button');
    paraBtn.type = 'button';
    paraBtn.className = 'biblecom-seg-btn';
    paraBtn.textContent = 'Paragraphs';

    const verseBtn = document.createElement('button');
    verseBtn.type = 'button';
    verseBtn.className = 'biblecom-seg-btn';
    verseBtn.textContent = 'Verse-by-verse';

    layoutSeg.append(paraBtn, verseBtn);
    layoutGroup.append(layoutLabel, layoutSeg);

    // Line spacing group
    const spacingGroup = document.createElement('div');
    spacingGroup.className = 'biblecom-setting-group';
    const spacingLabel = document.createElement('span');
    spacingLabel.className = 'biblecom-setting-label';
    spacingLabel.textContent = 'Line spacing';
    const spacingSeg = document.createElement('div');
    spacingSeg.className = 'biblecom-segmented is-cols-3';

    const spacingBtns = [
      ['compact', 'Compact'],
      ['comfortable', 'Normal'],
      ['relaxed', 'Relaxed']
    ].map(([val, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'biblecom-seg-btn';
      btn.textContent = label;
      btn.dataset.spacing = val;
      btn.onclick = () => {
        changeLineSpacing(val);
        syncDisplayControls();
      };
      spacingSeg.appendChild(btn);
      return btn;
    });
    spacingGroup.append(spacingLabel, spacingSeg);

    // Reader paper theme group
    const themeGroup = document.createElement('div');
    themeGroup.className = 'biblecom-setting-group';
    const themeLabel = document.createElement('span');
    themeLabel.className = 'biblecom-setting-label';
    themeLabel.textContent = 'Page tone';
    const themeSeg = document.createElement('div');
    themeSeg.className = 'biblecom-segmented is-cols-4';

    const themeBtns = [
      ['auto', 'Auto'],
      ['paper', 'Paper'],
      ['sepia', 'Sepia'],
      ['night', 'Night']
    ].map(([val, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'biblecom-seg-btn';
      btn.textContent = label;
      btn.dataset.themeVal = val;
      btn.onclick = () => {
        changeReaderTheme(val);
        syncDisplayControls();
      };
      themeSeg.appendChild(btn);
      return btn;
    });
    themeGroup.append(themeLabel, themeSeg);

    function syncDisplayControls() {
      readout.textContent = `${bibleState.fontSize}px`;
      decBtn.disabled = bibleState.fontSize <= 14;
      incBtn.disabled = bibleState.fontSize >= 26;
      serifBtn.classList.toggle('is-active', bibleState.fontFamily !== 'Ranade');
      sansBtn.classList.toggle('is-active', bibleState.fontFamily === 'Ranade');
      paraBtn.classList.toggle('is-active', bibleState.layoutMode !== 'verse');
      verseBtn.classList.toggle('is-active', bibleState.layoutMode === 'verse');
      spacingBtns.forEach(b => b.classList.toggle('is-active', b.dataset.spacing === bibleState.lineSpacing));
      themeBtns.forEach(b => b.classList.toggle('is-active', b.dataset.themeVal === bibleState.readerTheme));
    }

    decBtn.onclick = () => { decreaseFontSize(); syncDisplayControls(); };
    incBtn.onclick = () => { increaseFontSize(); syncDisplayControls(); };
    serifBtn.onclick = () => { changeFontFamily('Lora'); syncDisplayControls(); };
    sansBtn.onclick = () => { changeFontFamily('Ranade'); syncDisplayControls(); };
    paraBtn.onclick = () => { changeLayoutMode('paragraph'); syncDisplayControls(); };
    verseBtn.onclick = () => { changeLayoutMode('verse'); syncDisplayControls(); };

    syncDisplayControls();
    block.append(sizeGroup, fontGroup, layoutGroup, spacingGroup, themeGroup);
    body.appendChild(block);
    popover.appendChild(body);

    positionPopover(popover, trigger, true, true);
    trigger.setAttribute('aria-expanded', 'true');
    activePopover = 'display';
  }

  function setupBrandedReaderSelects() {
    const bookChapterTrigger = document.getElementById('bibleBookChapterTrigger');
    const versionTrigger = document.getElementById('bibleVersionTrigger');
    const displayTrigger = document.getElementById('bibleDisplayTrigger');

    if (bookChapterTrigger && !bookChapterTrigger.dataset.bound) {
      bookChapterTrigger.dataset.bound = 'true';
      bookChapterTrigger.addEventListener('click', () => openBookChapterPopover(bookChapterTrigger));
    }
    if (versionTrigger && !versionTrigger.dataset.bound) {
      versionTrigger.dataset.bound = 'true';
      versionTrigger.addEventListener('click', () => openVersionPopover(versionTrigger));
    }
    if (displayTrigger && !displayTrigger.dataset.bound) {
      displayTrigger.dataset.bound = 'true';
      displayTrigger.addEventListener('click', () => openDisplayPopover(displayTrigger));
    }

    if (!document.documentElement.dataset.readerPopoverDismissBound) {
      document.documentElement.dataset.readerPopoverDismissBound = 'true';
      document.addEventListener('click', event => {
        if (event.target.closest('.biblecom-popover, .biblecom-version-sheet, .biblecom-book-sheet, #bibleBookChapterTrigger, #bibleVersionTrigger, #bibleDisplayTrigger')) {
          return;
        }
        closeReaderPopovers();
      });
      let lastViewportWidth = window.innerWidth;
      window.addEventListener('resize', () => {
        if (!activePopover || activePopover === 'version' || activePopover === 'bookChapter') return;
        const widthChanged = window.innerWidth !== lastViewportWidth;
        lastViewportWidth = window.innerWidth;
        if (!widthChanged && document.activeElement?.closest?.('.biblecom-popover')) {
          return;
        }
        closeReaderPopovers();
      });
    }
  }


  /* =======================================================
     BIND READER EVENTS
     ======================================================= */

  function bindEvents() {

    setupBrandedReaderSelects();

    const openButton = document.getElementById('openBible');

    const closeButton = document.getElementById('closeBible');

    const modal = document.getElementById('bibleModal');

    const bookSelect = document.getElementById('bibleBook');

    const chapterSelect = document.getElementById('bibleChapter');

    const verseSelect = document.getElementById('bibleVerse');

    const languageSelect = document.getElementById('bibleLanguage');

    const translationSelect = document.getElementById('bibleTranslation');

    const previousButton = document.getElementById('previousChapter');
    const nextButton = document.getElementById('nextChapter');
    const floatingPrevButton = document.getElementById('floatingPreviousChapter');
    const floatingNextButton = document.getElementById('floatingNextChapter');

    const audioButton = document.getElementById('bibleAudioTrigger');
    const readerStage = document.getElementById('bibleReaderStage');
    const verseDock = document.getElementById('bibleVerseActionBar');
    const dockCopy = document.getElementById('bibleDockCopy');
    const dockCompare = document.getElementById('bibleDockCompare');
    const dockShare = document.getElementById('bibleDockShare');
    const compareModal = document.getElementById('bibleCompareVerseModal');
    const compareClose = document.getElementById('bibleCompareClose');

    const fontUp = document.getElementById('fontUp');

    const fontDown = document.getElementById('fontDown');

    const fontSelect = document.getElementById('readerFont');


    if (openButton) {
      openButton.addEventListener('click', openBibleReader);
    }

    if (closeButton) {
      closeButton.addEventListener('click', () => {
        closeBibleReader();
      });
    }

    if (modal && !standalone) {

      modal.addEventListener('click', event => {

        if (event.target === modal) {
          closeBibleReader();
        }

      });

    }

    if (audioButton) {
      refreshSpeechVoices();
      if (window.speechSynthesis && typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', refreshSpeechVoices);
      }
      window.addEventListener('pagehide', stopChapterAudio);
      audioButton.addEventListener('click', toggleChapterAudio);
    }

    if (readerStage) {
      let dockSyncRaf = 0;
      readerStage.addEventListener('scroll', () => {
        updateScrollProgress();
        if (standalone && activeVerseRow) {
          if (dockSyncRaf) cancelAnimationFrame(dockSyncRaf);
          dockSyncRaf = requestAnimationFrame(() => positionVerseActionDock(activeVerseRow));
        }
      }, { passive: true });
      if (standalone) {
        window.addEventListener('resize', () => {
          if (activeVerseRow) positionVerseActionDock(activeVerseRow);
        });
      }
      let swipeStartX = 0;
      let swipeStartY = 0;
      let swipeStartTime = 0;
      readerStage.addEventListener('touchstart', event => {
        if (event.touches.length !== 1 || activePopover) {
          swipeStartTime = 0;
          return;
        }
        swipeStartX = event.touches[0].clientX;
        swipeStartY = event.touches[0].clientY;
        swipeStartTime = Date.now();
      }, { passive: true });
      readerStage.addEventListener('touchend', event => {
        if (!swipeStartTime || event.changedTouches.length !== 1 || activePopover || bibleState.loading) {
          swipeStartTime = 0;
          return;
        }
        const elapsed = Date.now() - swipeStartTime;
        swipeStartTime = 0;
        if (elapsed > 650) return;
        const selectedText = window.getSelection?.()?.toString?.() || '';
        if (selectedText.trim()) return;
        const dx = event.changedTouches[0].clientX - swipeStartX;
        const dy = event.changedTouches[0].clientY - swipeStartY;
        if (Math.abs(dx) < 76 || Math.abs(dx) < Math.abs(dy) * 2.4) return;
        if (dx < 0) {
          nextBibleChapter();
        } else {
          previousBibleChapter();
        }
      }, { passive: true });
    }

    if (verseDock) {
      verseDock.addEventListener('click', event => event.stopPropagation());
      verseDock.querySelectorAll('.biblecom-swatch, .biblecom-swatch-clear').forEach(btn => {
        btn.addEventListener('click', () => {
          setActiveVerseHighlight(btn.getAttribute('data-color') || '');
          dismissVerseActionDock();
        });
      });
    }

    if (dockCopy) {
      dockCopy.addEventListener('click', async () => {
        const v = bibleState.activeVerse;
        if (!v) return;
        const formatted = `"${v.text}" — ${v.reference} (${bibleState.translation})`;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(formatted);
            toast(`Copied ${v.reference}`);
          } else {
            toast(`${v.reference} ready`);
          }
        } catch {
          toast('Unable to copy verse.');
        }
      });
    }

    if (dockCompare) {
      dockCompare.addEventListener('click', openVerseCompareSheet);
    }

    if (dockShare) {
      dockShare.addEventListener('click', async () => {
        const v = bibleState.activeVerse;
        if (!v) return;
        const formatted = `"${v.text}" — ${v.reference} (${bibleState.translation})`;
        if (typeof navigator.share === 'function') {
          try {
            await navigator.share({
              title: `${v.reference} — Daily Word`,
              text: formatted,
            });
            return;
          } catch (error) {
            if (error?.name === 'AbortError') return;
          }
        }
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(formatted);
            toast(`Copied ${v.reference} to share`);
          } else {
            toast(`${v.reference} ready to share`);
          }
        } catch {
          toast('Unable to share verse.');
        }
      });
    }

    if (compareClose) {
      compareClose.addEventListener('click', closeCompareVerseModal);
    }

    if (compareModal) {
      compareModal.addEventListener('click', event => {
        if (event.target === compareModal) closeCompareVerseModal();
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

    if (verseSelect) {
      verseSelect.addEventListener('change', event => focusSelectedVerse(event.target.value));
    }

    if (languageSelect) {
      languageSelect.addEventListener('change', event => {
        const nextLang = event.target.value || 'All';
        bibleState.language = nextLang;
        populateTranslationSelector();
        if (nextLang !== 'All') {
          const currentLang = BIBLE_TRANSLATIONS[bibleState.translation]?.language;
          if (currentLang !== nextLang) {
            const firstMatch = Object.entries(BIBLE_TRANSLATIONS)
              .find(([, meta]) => meta.language === nextLang);
            if (firstMatch) {
              changeBibleTranslation(firstMatch[0]);
            }
          }
        }
      });
    }

    if (translationSelect) {
      translationSelect.addEventListener('change', event => {
        changeBibleTranslation(event.target.value);
      });
    }

    if (previousButton) {
      previousButton.addEventListener('click', previousBibleChapter);
    }

    if (nextButton) {
      nextButton.addEventListener('click', nextBibleChapter);
    }

    if (floatingPrevButton) {
      floatingPrevButton.addEventListener('click', previousBibleChapter);
    }

    if (floatingNextButton) {
      floatingNextButton.addEventListener('click', nextBibleChapter);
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

    const compareModal = document.getElementById('bibleCompareVerseModal');
    if (compareModal && !compareModal.hidden) {
      closeCompareVerseModal();
      return;
    }

    if (activePopover) {
      closeReaderPopovers();
      return;
    }

    const modal = document.getElementById('bibleModal');

    if (!standalone && modal?.classList.contains('show')) {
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

    // Warm the assigned chapter right away so opening the reader is instant.
    setTimeout(() => prefetchDailyChapter(), 40);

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
    nextBibleChapter,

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
