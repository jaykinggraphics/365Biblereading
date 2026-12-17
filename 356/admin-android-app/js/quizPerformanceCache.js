(function (global) {
  const DW = (global.DW = global.DW || {});

  DW.QUIZ_ATTEMPT_SUMMARY_COLUMNS =
    'id,user_id,study_date,chapter_reference,total_questions,correct_answers,score,passed,created_at';

  const profileMap = new Map();
  let profilesWarmedAt = 0;
  let profilesInFlight = null;

  const dayAttemptsCache = new Map();
  const quizBankCache = new Map();
  const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;

  DW.getCachedProfilesMap = function getCachedProfilesMap() {
    return profileMap;
  };

  DW.ensureProfilesWarm = async function ensureProfilesWarm(force) {
    const fresh = !force && Date.now() - profilesWarmedAt < PROFILE_CACHE_TTL_MS;
    if (fresh && profileMap.size > 0) return;
    if (profilesInFlight && !force) return profilesInFlight;

    profilesInFlight = (async function () {
      try {
        const { data, error } = await DW.sb
          .from('profiles')
          .select('id,username,full_name')
          .limit(2000);
        if (error) throw error;
        (data || []).forEach(function (p) {
          profileMap.set(p.id, {
            username: p.username || '',
            full_name: p.full_name || '',
          });
        });
        profilesWarmedAt = Date.now();
      } finally {
        profilesInFlight = null;
      }
    })();

    return profilesInFlight;
  };

  DW.ensureMissingProfiles = async function ensureMissingProfiles(userIds) {
    const missing = [...new Set(userIds.filter(function (id) { return id && !profileMap.has(id); }))];
    if (missing.length === 0) return;
    const { data, error } = await DW.sb
      .from('profiles')
      .select('id,username,full_name')
      .in('id', missing);
    if (error) throw error;
    (data || []).forEach(function (p) {
      profileMap.set(p.id, {
        username: p.username || '',
        full_name: p.full_name || '',
      });
    });
  };

  DW.getCachedDayAttempts = function getCachedDayAttempts(date) {
    const entry = dayAttemptsCache.get(date);
    return entry ? entry.rows : null;
  };

  DW.setCachedDayAttempts = function setCachedDayAttempts(date, rows) {
    dayAttemptsCache.set(date, { rows: rows, fetchedAt: Date.now() });
  };

  DW.invalidateDayAttempts = function invalidateDayAttempts(date) {
    if (date) {
      dayAttemptsCache.delete(date);
    } else {
      dayAttemptsCache.clear();
    }
  };

  DW.fetchDayQuizAttempts = async function fetchDayQuizAttempts(date) {
    const { data, error } = await DW.sb
      .from('quiz_attempts')
      .select(DW.QUIZ_ATTEMPT_SUMMARY_COLUMNS)
      .eq('study_date', date)
      .order('created_at', { ascending: true })
      .limit(500);
    if (error) throw error;
    const rows = data || [];
    DW.setCachedDayAttempts(date, rows);
    return rows;
  };

  DW.getCachedDailyQuiz = function getCachedDailyQuiz(date) {
    return quizBankCache.has(date) ? quizBankCache.get(date) : undefined;
  };

  DW.invalidateQuizBankCache = function invalidateQuizBankCache(date) {
    if (date) {
      quizBankCache.delete(date);
    } else {
      quizBankCache.clear();
    }
  };

  DW.fetchDailyQuizCached = async function fetchDailyQuizCached(date) {
    if (quizBankCache.has(date)) {
      const val = quizBankCache.get(date);
      return val !== undefined ? val : null;
    }
    const { data, error } = await DW.sb
      .from('daily_quizzes')
      .select('quiz_date,chapter_reference,questions,published,auto_generated')
      .eq('quiz_date', date)
      .maybeSingle();
    if (error) throw error;
    const record = data || null;
    quizBankCache.set(date, record);
    return record;
  };
})(window);
