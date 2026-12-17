(function (global) {
  const DW = (global.DW = global.DW || {});

  DW.BIBLE_BOOKS = [
    ['Genesis', 50], ['Exodus', 40], ['Leviticus', 27], ['Numbers', 36], ['Deuteronomy', 34],
    ['Joshua', 24], ['Judges', 21], ['Ruth', 4], ['1 Samuel', 31], ['2 Samuel', 24],
    ['1 Kings', 22], ['2 Kings', 25], ['1 Chronicles', 29], ['2 Chronicles', 36], ['Ezra', 10],
    ['Nehemiah', 13], ['Esther', 10], ['Job', 42], ['Psalms', 150], ['Proverbs', 31],
    ['Ecclesiastes', 12], ['Song of Solomon', 8], ['Isaiah', 66], ['Jeremiah', 52],
    ['Lamentations', 5], ['Ezekiel', 48], ['Daniel', 12], ['Hosea', 14], ['Joel', 3],
    ['Amos', 9], ['Obadiah', 1], ['Jonah', 4], ['Micah', 7], ['Nahum', 3],
    ['Habakkuk', 3], ['Zephaniah', 3], ['Haggai', 2], ['Zechariah', 14], ['Malachi', 4],
    ['Matthew', 28], ['Mark', 16], ['Luke', 24], ['John', 21], ['Acts', 28],
    ['Romans', 16], ['1 Corinthians', 16], ['2 Corinthians', 13], ['Galatians', 6],
    ['Ephesians', 6], ['Philippians', 4], ['Colossians', 4], ['1 Thessalonians', 5],
    ['2 Thessalonians', 3], ['1 Timothy', 6], ['2 Timothy', 4], ['Titus', 3],
    ['Philemon', 1], ['Hebrews', 13], ['James', 5], ['1 Peter', 5], ['2 Peter', 3],
    ['1 John', 5], ['2 John', 1], ['3 John', 1], ['Jude', 1], ['Revelation', 22],
  ];

  DW.MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  DW.PLAN_YEAR = 2027;
  DW.PLAN_DAYS = 365;
  DW.PLAN_TIME_ZONE = 'Africa/Lagos';

  DW.getLagosDate = function getLagosDate() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: DW.PLAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const values = {};
    parts.forEach(function (part) {
      values[part.type] = part.value;
    });

    return {
      year: Number(values.year),
      month: Number(values.month),
      day: Number(values.day),
    };
  };

  DW.adminLagosToday = function adminLagosToday() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: DW.PLAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  };

  DW.lagosFullDateLabel = function lagosFullDateLabel() {
    return new Intl.DateTimeFormat('en-NG', {
      dateStyle: 'full',
      timeZone: DW.PLAN_TIME_ZONE,
    }).format(new Date());
  };

  DW.chapterAt = function chapterAt(dayNumber) {
    let remaining = Number(dayNumber);
    if (!Number.isInteger(remaining) || remaining < 1 || remaining > DW.PLAN_DAYS) {
      return 'End of reading plan';
    }
    for (let i = 0; i < DW.BIBLE_BOOKS.length; i++) {
      const book = DW.BIBLE_BOOKS[i][0];
      const chapterCount = DW.BIBLE_BOOKS[i][1];
      if (remaining <= chapterCount) {
        return `${book} ${remaining}`;
      }
      remaining -= chapterCount;
    }
    return 'End of reading plan';
  };

  DW.getPlanDayNumber = function getPlanDayNumber(year, month, day) {
    const date = Date.UTC(year, month - 1, day);
    const start = Date.UTC(DW.PLAN_YEAR, 0, 1);
    return Math.floor((date - start) / 86400000) + 1;
  };

  DW.daysInPlanMonth = function daysInPlanMonth(month) {
    return new Date(Date.UTC(DW.PLAN_YEAR, month, 0)).getUTCDate();
  };

  DW.studyPlanForDate = function studyPlanForDate(value) {
    if (!value) return null;
    const parts = value.split('-').map(Number);
    const year = parts[0];
    const month = parts[1];
    const day = parts[2];
    if (year !== DW.PLAN_YEAR || !month || !day) return null;
    const days = DW.daysInPlanMonth(month);
    const clampedDay = Math.max(1, Math.min(days, day));
    const dayNumber = DW.getPlanDayNumber(DW.PLAN_YEAR, month, clampedDay);
    return {
      mi: month - 1,
      d: clampedDay,
      studyDate: `${DW.PLAN_YEAR}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`,
      dayNumber: dayNumber,
      chapter: DW.chapterAt(dayNumber),
    };
  };

  DW.todayPlanChapter = function todayPlanChapter() {
    const today = DW.getLagosDate();
    if (today.year === DW.PLAN_YEAR) {
      const dayNumber = DW.getPlanDayNumber(today.year, today.month, today.day);
      return {
        date: `${DW.PLAN_YEAR}-${String(today.month).padStart(2, '0')}-${String(today.day).padStart(2, '0')}`,
        chapter: DW.chapterAt(dayNumber),
        dayNumber: dayNumber,
      };
    }
    return {
      date: `${DW.PLAN_YEAR}-01-01`,
      chapter: DW.chapterAt(1),
      dayNumber: 1,
    };
  };

  DW.parseChapterReference = function parseChapterReference(reference) {
    const m = String(reference || '').match(/^(.+?)\s+(\d+)(?::(\d+))?$/);
    return m
      ? {
          book: m[1].trim(),
          chapter: Number(m[2]),
          verse: Number(m[3] || 1),
        }
      : null;
  };
})(window);
