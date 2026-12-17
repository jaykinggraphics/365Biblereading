/* =========================================================
   DAILY WORD — SELF-HOSTED LOCAL BIBLE ADAPTER
   File: js/bible/local-bible.js

   Serves bundled canonical 66-book Bible datasets from
   /data/bible/*.json with zero external API keys required,
   plus live Bolls API integration for AMP (2015) with AMPC
   offline fallback.
   Works identically in Cloudflare Pages Functions and browser ES modules.
   ========================================================= */

export const BIBLE_TRANSLATION_SOURCES = {
  // Public-domain / self-hosted English translations
  'de4e12af7f28f599-02': { slug: 'kjv', key: 'KJV', mode: 'local', structLang: 'en' },
  KJV: { slug: 'kjv', key: 'KJV', mode: 'local', structLang: 'en' },

  '9879dbb7cfe39e4d-04': { slug: 'web', key: 'WEB', mode: 'local', structLang: 'en' },
  WEB: { slug: 'web', key: 'WEB', mode: 'local', structLang: 'en' },

  'eng-bsb': { slug: 'bsb', key: 'BSB', mode: 'local', structLang: 'en' },
  BSB: { slug: 'bsb', key: 'BSB', mode: 'local', structLang: 'en' },

  'eng-nlt': { slug: 'nlt', key: 'NLT', mode: 'local', structLang: 'en' },
  NLT: { slug: 'nlt', key: 'NLT', mode: 'local', structLang: 'en' },

  'eng-ampc': { slug: 'ampc', key: 'AMPC', mode: 'local', structLang: 'en' },
  AMPC: { slug: 'ampc', key: 'AMPC', mode: 'local', structLang: 'en' },

  'eng-amp': {
    slug: 'ampc',
    key: 'AMP',
    mode: 'bolls',
    structLang: 'en',
    bollsTranslation: 'AMP',
    copyright: 'Amplified Bible (AMP)',
    fallbackNotice: 'Amplified Bible, Classic Edition (offline fallback — live AMP unavailable)',
  },
  AMP: {
    slug: 'ampc',
    key: 'AMP',
    mode: 'bolls',
    structLang: 'en',
    bollsTranslation: 'AMP',
    copyright: 'Amplified Bible (AMP)',
    fallbackNotice: 'Amplified Bible, Classic Edition (offline fallback — live AMP unavailable)',
  },

  'eng-esv': { slug: 'esv', key: 'ESV', mode: 'local', structLang: 'en' },
  ESV: { slug: 'esv', key: 'ESV', mode: 'local', structLang: 'en' },

  // Yoruba versions
  'yor-ybcv': { slug: 'yoruba', key: 'YBCV', mode: 'local', structLang: 'yo' },
  YBCV: { slug: 'yoruba', key: 'YBCV', mode: 'local', structLang: 'yo' },
  YORUBA: { slug: 'yoruba', key: 'YBCV', mode: 'local', structLang: 'yo' },

  'b8d1feac6e94bd74-01': { slug: 'yoruba_ycb', key: 'YCB', mode: 'local', structLang: 'yo' },
  YCB: { slug: 'yoruba_ycb', key: 'YCB', mode: 'local', structLang: 'yo' },

  'yor-2010': { slug: 'yoruba_2010', key: 'YCE', mode: 'local', structLang: 'yo' },
  YCE: { slug: 'yoruba_2010', key: 'YCE', mode: 'local', structLang: 'yo' },

  // Igbo versions
  'ibo-classic': { slug: 'igbo', key: 'IGBOB', mode: 'local', structLang: 'ig' },
  IGBOB: { slug: 'igbo', key: 'IGBOB', mode: 'local', structLang: 'ig' },
  IGBO: { slug: 'igbo', key: 'IGBOB', mode: 'local', structLang: 'ig' },

  'a36fc06b086699f1-02': { slug: 'igbo_oicb', key: 'OICB', mode: 'local', structLang: 'ig' },
  OICB: { slug: 'igbo_oicb', key: 'OICB', mode: 'local', structLang: 'ig' },

  // Hausa versions
  '0ab0c764d56a715d-02': { slug: 'hausa', key: 'OHCB', mode: 'local', structLang: 'ha' },
  OHCB: { slug: 'hausa', key: 'OHCB', mode: 'local', structLang: 'ha' },
  HAUSA: { slug: 'hausa', key: 'OHCB', mode: 'local', structLang: 'ha' },

  'hau-1979': { slug: 'hausa_classic', key: 'HAU', mode: 'local', structLang: 'ha' },
  HAU: { slug: 'hausa_classic', key: 'HAU', mode: 'local', structLang: 'ha' },

  // Nigerian Pidgin (uses English section titles & paragraph structure)
  'pcm-wbt': { slug: 'pidgin', key: 'PCM', mode: 'local', structLang: 'en' },
  PCM: { slug: 'pidgin', key: 'PCM', mode: 'local', structLang: 'en' },
  PIDGIN: { slug: 'pidgin', key: 'PCM', mode: 'local', structLang: 'en' },

  // Mapped to bundled public-domain modern English JSON datasets (no external Bible API required)
  '63097d2a0a2f7db3-01': {
    slug: 'msb',
    key: 'NKJV',
    mode: 'local',
    structLang: 'en',
  },
  NKJV: {
    slug: 'msb',
    key: 'NKJV',
    mode: 'local',
    structLang: 'en',
  },

  '78a9f6124f344018-01': {
    slug: 'bsb',
    key: 'NIV',
    mode: 'local',
    structLang: 'en',
  },
  NIV: {
    slug: 'bsb',
    key: 'NIV',
    mode: 'local',
    structLang: 'en',
  },

  '555fef9a6cb31151-01': {
    slug: 'web',
    key: 'CEV',
    mode: 'local',
    structLang: 'en',
  },
  CEV: {
    slug: 'web',
    key: 'CEV',
    mode: 'local',
    structLang: 'en',
  },
};

export function getLocalBibleSource(bibleId) {
  const raw = String(bibleId || '').trim();
  return (
    BIBLE_TRANSLATION_SOURCES[raw] ||
    BIBLE_TRANSLATION_SOURCES[raw.toUpperCase()] ||
    null
  );
}

export function isLocalFirstBibleId(bibleId) {
  const source = getLocalBibleSource(bibleId);
  return Boolean(source && source.mode === 'local');
}

export function isBollsBibleId(bibleId) {
  const source = getLocalBibleSource(bibleId);
  return Boolean(source && source.mode === 'bolls');
}

export function hasLocalBibleSupport(bibleId) {
  return Boolean(getLocalBibleSource(bibleId));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanBollsVerseText(raw) {
  return String(raw || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function safeLoadStructureEntry(loadDataset, structLang, chapterKey) {
  if (!structLang) return null;
  const bookId = String(chapterKey || '').split('.')[0].toUpperCase();
  try {
    const structMap = await loadDataset(`structure_${structLang}`, {
      action: 'structure',
      bookId,
    });
    const entry = (structMap && structMap[chapterKey]) || null;
    if (structLang === 'en' || (entry?.h && Object.keys(entry.h).length)) {
      return entry;
    }
    const enMap = await loadDataset('structure_en', {
      action: 'structure',
      bookId,
    });
    const enEntry = (enMap && enMap[chapterKey]) || null;
    if (!entry) return enEntry;
    if (enEntry?.h && Object.keys(enEntry.h).length) {
      return { ...entry, h: enEntry.h };
    }
    return entry;
  } catch {
    return null;
  }
}

function getBookChapterCount(book) {
  if (!book) return 0;
  if (Array.isArray(book.chapters)) return book.chapters.length;
  return Number(book.chapterCount) || 0;
}

function buildChapterSummaries(book) {
  const count = getBookChapterCount(book);
  const summaries = [];
  for (let index = 0; index < count; index++) {
    const num = String(index + 1);
    summaries.push({
      id: `${book.id}.${num}`,
      bookId: book.id,
      number: num,
      reference: `${book.name} ${num}`,
    });
  }
  return summaries;
}

function formatChapterHtml(verseMap, structEntry = null) {
  const parts = [];
  const headings = structEntry?.h || null;
  const breakSet = new Set((structEntry?.p || []).map(Number));
  let currentParagraph = [];

  const flushParagraph = () => {
    if (!currentParagraph.length) return;
    parts.push(`<p class="bible-paragraph">${currentParagraph.join(' ')}</p>`);
    currentParagraph = [];
  };

  const verseNumbers = Object.keys(verseMap || {})
    .filter((key) => /^\d+$/.test(key))
    .sort((a, b) => Number(a) - Number(b));

  const firstHeading = headings && verseNumbers.length ? headings[verseNumbers[0]] : null;
  if (firstHeading) {
    parts.push(`<h3 class="bible-section-heading">${escapeHtml(firstHeading)}</h3>`);
  }

  if (verseMap && typeof verseMap._s === 'string' && verseMap._s.trim()) {
    parts.push(`<p class="bible-intro-text"><em>${escapeHtml(verseMap._s.trim())}</em></p>`);
  }

  for (let i = 0; i < verseNumbers.length; i++) {
    const num = verseNumbers[i];
    const text = String(verseMap[num] || '').trim();
    if (!text) continue;

    if (i > 0 && headings && headings[num]) {
      flushParagraph();
      parts.push(`<h3 class="bible-section-heading">${escapeHtml(headings[num])}</h3>`);
    } else if (currentParagraph.length && breakSet.has(Number(num))) {
      flushParagraph();
    }

    currentParagraph.push(
      `<span class="v" data-number="${num}">${num}</span> ${escapeHtml(text)}`
    );
  }

  flushParagraph();

  return parts.join('\n');
}

function buildPrevNext(dataset, bookIndex, chapterNum) {
  const book = dataset.books[bookIndex];
  const bookChapCount = getBookChapterCount(book);
  let previous = null;
  if (chapterNum > 1) {
    previous = {
      id: `${book.id}.${chapterNum - 1}`,
      bookId: book.id,
      number: String(chapterNum - 1),
    };
  } else if (bookIndex > 0) {
    const prevBook = dataset.books[bookIndex - 1];
    const prevChapCount = getBookChapterCount(prevBook);
    previous = {
      id: `${prevBook.id}.${prevChapCount}`,
      bookId: prevBook.id,
      number: String(prevChapCount),
    };
  }

  let next = null;
  if (chapterNum < bookChapCount) {
    next = {
      id: `${book.id}.${chapterNum + 1}`,
      bookId: book.id,
      number: String(chapterNum + 1),
    };
  } else if (bookIndex + 1 < dataset.books.length) {
    const nextBook = dataset.books[bookIndex + 1];
    next = {
      id: `${nextBook.id}.1`,
      bookId: nextBook.id,
      number: '1',
    };
  }

  return { previous, next };
}

export async function resolveBollsBibleRequest(payload, loadDataset, fetchFn = fetch) {
  const action = String(payload?.action || '').trim().toLowerCase();
  const source = getLocalBibleSource(payload?.bibleId);

  if (!source || source.mode !== 'bolls') {
    throw new Error('Requested Bible translation is not configured for live Bolls lookup.');
  }

  if (action !== 'chapter') {
    return resolveLocalBibleRequest(payload, loadDataset);
  }

  const dataset = await loadDataset(source.slug, { action: 'books' });
  if (!dataset || !Array.isArray(dataset.books)) {
    throw new Error('Unable to load Bible book index.');
  }

  const chapterId = String(payload?.chapterId || '').trim();
  const dotIndex = chapterId.indexOf('.');
  if (dotIndex <= 0) {
    throw new Error('Invalid Bible chapter identifier.');
  }

  const bookId = chapterId.slice(0, dotIndex).toUpperCase();
  const chapterNum = Number(chapterId.slice(dotIndex + 1));
  const bookIndex = dataset.books.findIndex((item) => item.id.toUpperCase() === bookId);
  const book = bookIndex >= 0 ? dataset.books[bookIndex] : null;
  const bookChapCount = getBookChapterCount(book);

  if (!book || !Number.isInteger(chapterNum) || chapterNum < 1 || chapterNum > bookChapCount) {
    throw new Error('Requested Bible chapter was not found.');
  }

  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(4000)
      : undefined;

  const [res, structEntry] = await Promise.all([
    fetchFn(
      `https://bolls.life/get-text/${encodeURIComponent(source.bollsTranslation)}/${bookIndex + 1}/${chapterNum}/`,
      { signal }
    ),
    safeLoadStructureEntry(loadDataset, source.structLang || 'en', `${book.id}.${chapterNum}`),
  ]);

  if (!res.ok) {
    throw new Error(`Unable to load ${source.bollsTranslation} chapter (${res.status}).`);
  }

  const verses = await res.json();
  if (!Array.isArray(verses) || !verses.length) {
    throw new Error('Empty chapter returned from Bible service.');
  }

  const verseMap = {};
  for (const row of verses) {
    const num = Number(row?.verse);
    const text = cleanBollsVerseText(row?.text);
    if (Number.isInteger(num) && num >= 1 && text) {
      verseMap[String(num)] = text;
    }
  }

  const html = formatChapterHtml(verseMap, structEntry);
  if (!html) {
    throw new Error('This Bible chapter has no readable verses.');
  }

  const { previous, next } = buildPrevNext(dataset, bookIndex, chapterNum);

  return {
    data: {
      id: `${book.id}.${chapterNum}`,
      bibleId: String(payload?.bibleId || source.key),
      bookId: book.id,
      number: String(chapterNum),
      reference: `${book.name} ${chapterNum}`,
      copyright: source.copyright || '',
      content: html,
      previous,
      next,
    },
    source: 'bolls',
  };
}

export async function resolveLocalBibleRequest(payload, loadDataset, options = {}) {
  const action = String(payload?.action || '').trim().toLowerCase();
  const source = getLocalBibleSource(payload?.bibleId);

  if (!source) {
    throw new Error('Requested Bible translation is not available in the local library.');
  }

  let datasetHint = { action };
  let parsedChapterBookId = '';
  let parsedChapterNum = 0;

  if (action === 'chapter') {
    const chapterId = String(payload?.chapterId || '').trim();
    const dotIndex = chapterId.indexOf('.');
    if (dotIndex <= 0) {
      throw new Error('Invalid Bible chapter identifier.');
    }
    parsedChapterBookId = chapterId.slice(0, dotIndex).toUpperCase();
    parsedChapterNum = Number(chapterId.slice(dotIndex + 1));
    datasetHint = { action: 'chapter', bookId: parsedChapterBookId };
  } else if (action === 'chapters') {
    datasetHint = { action: 'chapters', bookId: String(payload?.bookId || '').trim().toUpperCase() };
  }

  const dataset = await loadDataset(source.slug, datasetHint);
  if (!dataset || !Array.isArray(dataset.books)) {
    throw new Error('Unable to load local Bible dataset.');
  }

  if (action === 'books') {
    return {
      data: dataset.books.map((book) => ({
        id: book.id,
        name: book.name,
        chapters: buildChapterSummaries(book),
      })),
      source: options.isFallback ? 'local-fallback' : 'local',
    };
  }

  if (action === 'chapters') {
    const bookId = String(payload?.bookId || '').trim().toUpperCase();
    const book = dataset.books.find((item) => item.id.toUpperCase() === bookId);
    if (!book) {
      throw new Error('Requested Bible book was not found.');
    }
    return {
      data: buildChapterSummaries(book),
      source: options.isFallback ? 'local-fallback' : 'local',
    };
  }

  if (action === 'chapter') {
    const bookId = parsedChapterBookId;
    const chapterNum = parsedChapterNum;
    const bookIndex = dataset.books.findIndex((item) => item.id.toUpperCase() === bookId);
    const book = bookIndex >= 0 ? dataset.books[bookIndex] : null;

    if (!book || !Array.isArray(book.chapters) || !Number.isInteger(chapterNum) || chapterNum < 1 || chapterNum > book.chapters.length) {
      throw new Error('Requested Bible chapter was not found.');
    }

    const verseMap = book.chapters[chapterNum - 1];
    const structEntry = await safeLoadStructureEntry(
      loadDataset,
      source.structLang || 'en',
      `${book.id}.${chapterNum}`
    );
    const html = formatChapterHtml(verseMap, structEntry);
    if (!html) {
      throw new Error('This Bible chapter has no readable verses.');
    }

    const { previous, next } = buildPrevNext(dataset, bookIndex, chapterNum);

    const copyright = options.isFallback && source.fallbackNotice
      ? source.fallbackNotice
      : dataset.copyright || '';

    return {
      data: {
        id: `${book.id}.${chapterNum}`,
        bibleId: String(payload?.bibleId || dataset.id || ''),
        bookId: book.id,
        number: String(chapterNum),
        reference: `${book.name} ${chapterNum}`,
        copyright,
        content: html,
        previous,
        next,
      },
      source: options.isFallback ? 'local-fallback' : 'local',
    };
  }

  throw new Error('Unsupported Bible action requested.');
}

const browserDatasetCache = new Map();

function fetchJsonCached(cacheKey, url, fallbackFn = null) {
  if (browserDatasetCache.has(cacheKey)) {
    return browserDatasetCache.get(cacheKey);
  }
  const promise = fetch(url, { credentials: 'same-origin' })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Unable to load local Bible data (${cacheKey}).`);
      }
      return response.json();
    })
    .catch((error) => {
      browserDatasetCache.delete(cacheKey);
      if (typeof fallbackFn === 'function') {
        return fallbackFn();
      }
      throw error;
    });
  browserDatasetCache.set(cacheKey, promise);
  return promise;
}

function loadFullBrowserDataset(slug) {
  const dataUrl = new URL(`../../data/bible/${encodeURIComponent(slug)}.json`, import.meta.url).href;
  return fetchJsonCached(`full:${slug}`, dataUrl);
}

export async function loadBrowserBibleDataset(slug, hint = {}) {
  const safeSlug = encodeURIComponent(slug);
  if (browserDatasetCache.has(`full:${slug}`)) {
    return browserDatasetCache.get(`full:${slug}`);
  }

  if (hint?.action === 'structure' && hint?.bookId) {
    const bookId = encodeURIComponent(String(hint.bookId).toUpperCase());
    const splitUrl = new URL(`../../data/bible/split/${safeSlug}/${bookId}.json`, import.meta.url).href;
    return fetchJsonCached(`struct:${slug}:${bookId}`, splitUrl, () => loadFullBrowserDataset(slug));
  }

  if (hint?.action === 'books' || hint?.action === 'chapters') {
    const indexUrl = new URL(`../../data/bible/split/${safeSlug}/index.json`, import.meta.url).href;
    return fetchJsonCached(`index:${slug}`, indexUrl, () => loadFullBrowserDataset(slug));
  }

  if (hint?.action === 'chapter' && hint?.bookId) {
    const bookId = encodeURIComponent(String(hint.bookId).toUpperCase());
    const indexUrl = new URL(`../../data/bible/split/${safeSlug}/index.json`, import.meta.url).href;
    const bookUrl = new URL(`../../data/bible/split/${safeSlug}/${bookId}.json`, import.meta.url).href;
    try {
      const [indexData, bookData] = await Promise.all([
        fetchJsonCached(`index:${slug}`, indexUrl),
        fetchJsonCached(`book:${slug}:${bookId}`, bookUrl),
      ]);
      const targetBook = bookData?.book;
      if (indexData && Array.isArray(indexData.books) && targetBook) {
        return {
          id: indexData.id,
          name: indexData.name,
          copyright: indexData.copyright || '',
          books: indexData.books.map((item) =>
            item.id.toUpperCase() === targetBook.id.toUpperCase() ? targetBook : item
          ),
        };
      }
    } catch {
      // Fall back to full dataset below.
    }
  }

  return loadFullBrowserDataset(slug);
}

export async function localBibleRequest(payload, options = {}) {
  if (!options.isFallback && isBollsBibleId(payload?.bibleId)) {
    try {
      return await resolveBollsBibleRequest(payload, loadBrowserBibleDataset);
    } catch {
      return resolveLocalBibleRequest(payload, loadBrowserBibleDataset, { isFallback: true });
    }
  }
  return resolveLocalBibleRequest(payload, loadBrowserBibleDataset, options);
}
