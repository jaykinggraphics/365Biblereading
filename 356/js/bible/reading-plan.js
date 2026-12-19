
/* =========================================================
   DAILY WORD — 2027 BIBLE READING PLAN
   File: js/bible/reading-plan.js

   Handles:
   - The complete 66-book Bible reading sequence
   - 365 daily chapter assignments
   - Monthly reading ranges
   - Daily study date and chapter references
   - Africa/Lagos date calculations
   ========================================================= */


/* =========================================================
   BIBLE BOOKS AND CHAPTER COUNTS
   ========================================================= */

export const BIBLE_BOOKS = [
  ['Genesis', 50],
  ['Exodus', 40],
  ['Leviticus', 27],
  ['Numbers', 36],
  ['Deuteronomy', 34],
  ['Joshua', 24],
  ['Judges', 21],
  ['Ruth', 4],
  ['1 Samuel', 31],
  ['2 Samuel', 24],
  ['1 Kings', 22],
  ['2 Kings', 25],
  ['1 Chronicles', 29],
  ['2 Chronicles', 36],
  ['Ezra', 10],
  ['Nehemiah', 13],
  ['Esther', 10],
  ['Job', 42],
  ['Psalms', 150],
  ['Proverbs', 31],
  ['Ecclesiastes', 12],
  ['Song of Solomon', 8],
  ['Isaiah', 66],
  ['Jeremiah', 52],
  ['Lamentations', 5],
  ['Ezekiel', 48],
  ['Daniel', 12],
  ['Hosea', 14],
  ['Joel', 3],
  ['Amos', 9],
  ['Obadiah', 1],
  ['Jonah', 4],
  ['Micah', 7],
  ['Nahum', 3],
  ['Habakkuk', 3],
  ['Zephaniah', 3],
  ['Haggai', 2],
  ['Zechariah', 14],
  ['Malachi', 4],
  ['Matthew', 28],
  ['Mark', 16],
  ['Luke', 24],
  ['John', 21],
  ['Acts', 28],
  ['Romans', 16],
  ['1 Corinthians', 16],
  ['2 Corinthians', 13],
  ['Galatians', 6],
  ['Ephesians', 6],
  ['Philippians', 4],
  ['Colossians', 4],
  ['1 Thessalonians', 5],
  ['2 Thessalonians', 3],
  ['1 Timothy', 6],
  ['2 Timothy', 4],
  ['Titus', 3],
  ['Philemon', 1],
  ['Hebrews', 13],
  ['James', 5],
  ['1 Peter', 5],
  ['2 Peter', 3],
  ['1 John', 5],
  ['2 John', 1],
  ['3 John', 1],
  ['Jude', 1],
  ['Revelation', 22]
];


/* =========================================================
   MONTHS AND EXISTING MONTH COLOURS
   ========================================================= */

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

export const MONTH_STYLES = [
  '#9a4514,#401b09',
  '#005440,#002d25',
  '#075a55,#002f2d',
  '#456719,#1d3009',
  '#86500f,#3c1d08',
  '#a53616,#43180b',
  '#46413d,#201e1c',
  '#244d79,#102944',
  '#6a3c76,#2c1839',
  '#7b4c20,#35200d',
  '#245b66,#102c36',
  '#385c35,#1c321d'
];


/* =========================================================
   PLAN CONFIGURATION
   ========================================================= */

export const PLAN_YEAR = 2027;
export const PLAN_DAYS = 365;
export const PLAN_TIME_ZONE = 'Africa/Lagos';


/* =========================================================
   GET CURRENT DATE IN AFRICA/LAGOS
   ========================================================= */

export function getLagosDate() {

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PLAN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = {};

  parts.forEach(part => {
    values[part.type] = part.value;
  });

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day)
  };
}


/* =========================================================
   GET CHAPTER ASSIGNED TO A PARTICULAR DAY

   Day 1   = Genesis 1
   Day 2   = Genesis 2
   ...
   ========================================================= */

export function chapterAt(dayNumber) {

  let remaining = Number(dayNumber);

  if (
    !Number.isInteger(remaining) ||
    remaining < 1 ||
    remaining > PLAN_DAYS
  ) {
    return 'End of reading plan';
  }

  for (const [book, chapterCount] of BIBLE_BOOKS) {

    if (remaining <= chapterCount) {
      return `${book} ${remaining}`;
    }

    remaining -= chapterCount;
  }

  return 'End of reading plan';
}


/* =========================================================
   GET DAY NUMBER FROM A DATE
   ========================================================= */

export function getPlanDayNumber(year, month, day) {

  const date = new Date(
    Date.UTC(year, month - 1, day)
  );

  const start = new Date(
    Date.UTC(PLAN_YEAR, 0, 1)
  );

  return Math.floor(
    (date - start) / 86400000
  ) + 1;
}


/* =========================================================
   GET TODAY'S ASSIGNED CHAPTER

   The plan follows Africa/Lagos calendar dates.
   Outside 2027, the fallback is Genesis 1.
   ========================================================= */

export function todayPlanReference() {

  const today = getLagosDate();

  if (today.year !== PLAN_YEAR) {
    return 'Genesis 1';
  }

  const dayNumber = getPlanDayNumber(
    today.year,
    today.month,
    today.day
  );

  if (
    dayNumber < 1 ||
    dayNumber > PLAN_DAYS
  ) {
    return 'Genesis 1';
  }

  return chapterAt(dayNumber);
}


/* =========================================================
   GET THE READING RANGE FOR A MONTH
   ========================================================= */

export function rangeForMonth(monthIndex) {

  const index = Number(monthIndex);

  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index > 11
  ) {
    return '';
  }

  const days = new Date(
    PLAN_YEAR,
    index + 1,
    0
  ).getDate();

  const firstDay = getPlanDayNumber(
    PLAN_YEAR,
    index + 1,
    1
  );

  const lastDay = getPlanDayNumber(
    PLAN_YEAR,
    index + 1,
    days
  );

  const firstChapter = chapterAt(firstDay);
  const lastChapter = chapterAt(lastDay);

  return `${firstChapter} → ${lastChapter} · ${days} days`;
}


/* =========================================================
   GET DETAILS FOR THE SELECTED DAILY STUDY

   URL parameters:
   ?m=0&d=1

   m = zero-based month index
   d = day of the month
   ========================================================= */

export function getStudyDetails(search = window.location.search) {

  const params = new URLSearchParams(search);

  const rawMonth = Number(params.get('m') ?? 0);
  const rawDay = Number(params.get('d') ?? 1);

  const monthIndex = Number.isFinite(rawMonth)
    ? Math.max(0, Math.min(11, rawMonth))
    : 0;

  const daysInMonth = new Date(
    PLAN_YEAR,
    monthIndex + 1,
    0
  ).getDate();

  const day = Number.isFinite(rawDay)
    ? Math.max(1, Math.min(daysInMonth, rawDay))
    : 1;

  const studyDate =
    `${PLAN_YEAR}-` +
    `${String(monthIndex + 1).padStart(2, '0')}-` +
    `${String(day).padStart(2, '0')}`;

  const dayNumber = getPlanDayNumber(
    PLAN_YEAR,
    monthIndex + 1,
    day
  );

  return {
    mi: monthIndex,
    d: day,
    studyDate,
    dayNumber,
    chapter: chapterAt(dayNumber)
  };
}


/* =========================================================
   DETERMINE THE LAST AVAILABLE MONTH

   A month becomes available when its first day arrives
   in Africa/Lagos.

   The existing test account access can be preserved by
   passing its email to isTestAccess().
   ========================================================= */

export function isTestAccess(email) {

  return String(email || '').trim().toLowerCase() ===
    'joshuaiyanu249@gmail.com';

}


export function getAvailableMonthIndex(email = '') {

  if (isTestAccess(email)) {
    return 11;
  }

  const today = getLagosDate();

  if (today.year < PLAN_YEAR) {
    return -1;
  }

  if (today.year > PLAN_YEAR) {
    return 11;
  }

  return today.month - 1;

}


/* =========================================================
   CHECK WHETHER A MONTH IS AVAILABLE
   ========================================================= */

export function isMonthAvailable(monthIndex, email = '') {

  const index = Number(monthIndex);

  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index > 11
  ) {
    return false;
  }

  return index <= getAvailableMonthIndex(email);

}


export function isDayAvailable(monthIndex, day, email = '') {

  if (isTestAccess(email)) {
    return true;
  }

  const m = Number(monthIndex);
  const d = Number(day);

  if (
    !Number.isInteger(m) ||
    m < 0 ||
    m > 11 ||
    !Number.isInteger(d) ||
    d < 1
  ) {
    return false;
  }

  const daysInMonth = new Date(PLAN_YEAR, m + 1, 0).getDate();
  if (d > daysInMonth) {
    return false;
  }

  if (!isMonthAvailable(m, email)) {
    return false;
  }

  const today = getLagosDate();
  if (today.year > PLAN_YEAR) {
    return true;
  }
  if (today.year < PLAN_YEAR) {
    return false;
  }

  if (m + 1 < today.month) {
    return true;
  }
  if (m + 1 === today.month) {
    return d <= today.day;
  }

  return false;

}


export function getTodayStudyTarget() {

  const today = getLagosDate();

  if (today.year === PLAN_YEAR) {
    return {
      m: today.month - 1,
      d: today.day
    };
  }

  if (today.year > PLAN_YEAR) {
    return {
      m: 11,
      d: 31
    };
  }

  return {
    m: 0,
    d: 1
  };

}


/* =========================================================
   DAILY COMMUNITY REFLECTION HELPERS (AFRICA/LAGOS, UTC+1)
   ========================================================= */

const BOOK_ALIASES = {
  gen: 'genesis',
  ge: 'genesis',
  gn: 'genesis',
  exo: 'exodus',
  exod: 'exodus',
  ex: 'exodus',
  lev: 'leviticus',
  le: 'leviticus',
  lv: 'leviticus',
  num: 'numbers',
  nu: 'numbers',
  nm: 'numbers',
  nb: 'numbers',
  deu: 'deuteronomy',
  deut: 'deuteronomy',
  dt: 'deuteronomy',
  jos: 'joshua',
  josh: 'joshua',
  jdg: 'judges',
  judg: 'judges',
  jgs: 'judges',
  rth: 'ruth',
  ru: 'ruth',
  '1sam': '1 samuel',
  '1sa': '1 samuel',
  '1sm': '1 samuel',
  '2sam': '2 samuel',
  '2sa': '2 samuel',
  '2sm': '2 samuel',
  '1ki': '1 kings',
  '1kgs': '1 kings',
  '1king': '1 kings',
  '2ki': '2 kings',
  '2kgs': '2 kings',
  '2king': '2 kings',
  '1chr': '1 chronicles',
  '1ch': '1 chronicles',
  '1chron': '1 chronicles',
  '2chr': '2 chronicles',
  '2ch': '2 chronicles',
  '2chron': '2 chronicles',
  ezr: 'ezra',
  neh: 'nehemiah',
  ne: 'nehemiah',
  est: 'esther',
  esth: 'esther',
  es: 'esther',
  jb: 'job',
  ps: 'psalms',
  psa: 'psalms',
  psm: 'psalms',
  pss: 'psalms',
  psalm: 'psalms',
  pro: 'proverbs',
  prov: 'proverbs',
  pr: 'proverbs',
  prv: 'proverbs',
  ecc: 'ecclesiastes',
  eccl: 'ecclesiastes',
  eccles: 'ecclesiastes',
  sos: 'song of solomon',
  song: 'song of solomon',
  songs: 'song of solomon',
  'song of songs': 'song of solomon',
  sng: 'song of solomon',
  isa: 'isaiah',
  is: 'isaiah',
  jer: 'jeremiah',
  je: 'jeremiah',
  jr: 'jeremiah',
  lam: 'lamentations',
  la: 'lamentations',
  eze: 'ezekiel',
  ezek: 'ezekiel',
  ezk: 'ezekiel',
  dan: 'daniel',
  da: 'daniel',
  dn: 'daniel',
  hos: 'hosea',
  ho: 'hosea',
  joe: 'joel',
  jl: 'joel',
  amo: 'amos',
  am: 'amos',
  oba: 'obadiah',
  obad: 'obadiah',
  ob: 'obadiah',
  jon: 'jonah',
  jnh: 'jonah',
  mic: 'micah',
  mi: 'micah',
  nah: 'nahum',
  na: 'nahum',
  hab: 'habakkuk',
  hb: 'habakkuk',
  zep: 'zephaniah',
  zeph: 'zephaniah',
  zp: 'zephaniah',
  hag: 'haggai',
  hg: 'haggai',
  zec: 'zechariah',
  zech: 'zechariah',
  zc: 'zechariah',
  mal: 'malachi',
  ml: 'malachi',
  mat: 'matthew',
  matt: 'matthew',
  mt: 'matthew',
  mrk: 'mark',
  mar: 'mark',
  mk: 'mark',
  mr: 'mark',
  luk: 'luke',
  lk: 'luke',
  jhn: 'john',
  jn: 'john',
  act: 'acts',
  ac: 'acts',
  rom: 'romans',
  ro: 'romans',
  rm: 'romans',
  '1cor': '1 corinthians',
  '1co': '1 corinthians',
  '2cor': '2 corinthians',
  '2co': '2 corinthians',
  gal: 'galatians',
  ga: 'galatians',
  eph: 'ephesians',
  ep: 'ephesians',
  php: 'philippians',
  phil: 'philippians',
  pp: 'philippians',
  col: 'colossians',
  co: 'colossians',
  '1th': '1 thessalonians',
  '1thess': '1 thessalonians',
  '1thes': '1 thessalonians',
  '2th': '2 thessalonians',
  '2thess': '2 thessalonians',
  '2thes': '2 thessalonians',
  '1ti': '1 timothy',
  '1tim': '1 timothy',
  '2ti': '2 timothy',
  '2tim': '2 timothy',
  tit: 'titus',
  ti: 'titus',
  phm: 'philemon',
  phlm: 'philemon',
  heb: 'hebrews',
  he: 'hebrews',
  jas: 'james',
  jm: 'james',
  jam: 'james',
  '1pe': '1 peter',
  '1pet': '1 peter',
  '1pt': '1 peter',
  '2pe': '2 peter',
  '2pet': '2 peter',
  '2pt': '2 peter',
  '1jn': '1 john',
  '1jhn': '1 john',
  '1jo': '1 john',
  '2jn': '2 john',
  '2jhn': '2 john',
  '2jo': '2 john',
  '3jn': '3 john',
  '3jhn': '3 john',
  '3jo': '3 john',
  jud: 'jude',
  jd: 'jude',
  rev: 'revelation',
  re: 'revelation',
  revelations: 'revelation'
};

const SINGLE_CHAPTER_BOOKS = new Set([
  'obadiah',
  'philemon',
  '2 john',
  '3 john',
  'jude'
]);

function normalizeBookName(rawBook) {
  const cleaned = String(rawBook || '')
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const compact = cleaned.replace(/\s+/g, '');
  if (BOOK_ALIASES[cleaned]) return BOOK_ALIASES[cleaned];
  if (BOOK_ALIASES[compact]) return BOOK_ALIASES[compact];
  return cleaned;
}

export function getLagosDayBounds(yearOrIso, month, day) {
  let y;
  let m;
  let d;

  if (typeof yearOrIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(yearOrIso)) {
    [y, m, d] = yearOrIso.split('-').map(Number);
  } else if (yearOrIso && typeof yearOrIso === 'object') {
    y = Number(yearOrIso.year);
    m = Number(yearOrIso.month);
    d = Number(yearOrIso.day);
  } else {
    y = Number(yearOrIso);
    m = Number(month);
    d = Number(day);
  }

  // Africa/Lagos is strictly UTC+01:00 all year (no DST).
  const startMs = Date.UTC(y, m - 1, d, 0, 0, 0) - 3600000;
  const endMs = startMs + 86400000;
  const dateISO =
    `${String(y).padStart(4, '0')}-` +
    `${String(m).padStart(2, '0')}-` +
    `${String(d).padStart(2, '0')}`;

  return {
    dateISO,
    startISO: new Date(startMs).toISOString(),
    endISO: new Date(endMs).toISOString()
  };
}

export function getPlanDateFromDayNumber(dayNumber) {
  const n = Math.max(1, Math.min(PLAN_DAYS, Math.floor(Number(dayNumber) || 1)));
  const date = new Date(Date.UTC(PLAN_YEAR, 0, n));
  const year = date.getUTCFullYear();
  const monthIndex = date.getUTCMonth();
  const month = monthIndex + 1;
  const day = date.getUTCDate();
  const dateISO =
    `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    year,
    monthIndex,
    month,
    day,
    dateISO,
    dayNumber: n,
    chapter: chapterAt(n)
  };
}

export function matchesChapterReference(referenceText, targetChapter) {
  const targetMatch = String(targetChapter || '')
    .trim()
    .match(/^([1-3]?\s*[A-Za-z][A-Za-z\s]*?)\s+(\d+)$/);
  if (!targetMatch) return false;

  const targetBook = normalizeBookName(targetMatch[1]);
  const targetNum = Number(targetMatch[2]);
  if (!targetBook || !Number.isFinite(targetNum)) return false;

  const rawRef = String(referenceText || '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\b(?:chapter|chap|ch)\b\.?\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!rawRef) return false;

  const refMatch = rawRef.match(/^([1-3]?\s*[a-z][a-z.\s]*?)\s*(\d+)(?:\s*[:.,-]|\s|$)/);
  if (refMatch) {
    const refBook = normalizeBookName(refMatch[1]);
    const refNum = Number(refMatch[2]);
    if (refBook === targetBook) {
      if (SINGLE_CHAPTER_BOOKS.has(targetBook)) return true;
      return refNum === targetNum;
    }
    return false;
  }

  if (SINGLE_CHAPTER_BOOKS.has(targetBook)) {
    const bookOnly = normalizeBookName(rawRef);
    return bookOnly === targetBook;
  }

  return false;
}
