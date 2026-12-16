/* =========================================================
   DAILY WORD — BIBLE TRANSLATIONS MODULE
   File: js/bible/translations.js
   ========================================================= */

import {
  BIBLE_LANGUAGES,
  BIBLE_TRANSLATIONS,
  BIBLE_TRANSLATION_ALIASES,
  DEFAULT_BIBLE_TRANSLATION
} from '../config.js';


/* =========================================================
   AVAILABLE BIBLE TRANSLATIONS
   Translation IDs are maintained in config.js.
   ========================================================= */

export {
  BIBLE_LANGUAGES,
  BIBLE_TRANSLATIONS,
  BIBLE_TRANSLATION_ALIASES,
  DEFAULT_BIBLE_TRANSLATION
};


/* =========================================================
   NORMALIZE TRANSLATION KEY (handles legacy keys)
   ========================================================= */

export function normalizeTranslationKey(key) {
  const upper = String(key || '').trim().toUpperCase();
  if (!upper) return DEFAULT_BIBLE_TRANSLATION;
  if (Object.prototype.hasOwnProperty.call(BIBLE_TRANSLATIONS, upper)) {
    return upper;
  }
  const mapped = BIBLE_TRANSLATION_ALIASES[upper];
  if (mapped && Object.prototype.hasOwnProperty.call(BIBLE_TRANSLATIONS, mapped)) {
    return mapped;
  }
  return DEFAULT_BIBLE_TRANSLATION;
}


/* =========================================================
   GET A TRANSLATION
   ========================================================= */

export function getBibleTranslation(key) {
  const upper = String(key || '').trim().toUpperCase();
  const resolved = BIBLE_TRANSLATION_ALIASES[upper] || upper;
  return BIBLE_TRANSLATIONS[resolved] || null;
}


/* =========================================================
   GET THE DEFAULT TRANSLATION
   ========================================================= */

export function getDefaultBibleTranslation() {
  return DEFAULT_BIBLE_TRANSLATION;
}


/* =========================================================
   CHECK WHETHER A TRANSLATION EXISTS
   ========================================================= */

export function isSupportedTranslation(key) {
  const upper = String(key || '').trim().toUpperCase();
  const resolved = BIBLE_TRANSLATION_ALIASES[upper] || upper;
  return Object.prototype.hasOwnProperty.call(
    BIBLE_TRANSLATIONS,
    resolved
  );
}


/* =========================================================
   GET ALL AVAILABLE TRANSLATION KEYS
   ========================================================= */

export function getTranslationKeys() {
  return Object.keys(BIBLE_TRANSLATIONS);
}


/* =========================================================
   GROUP TRANSLATIONS BY LANGUAGE
   ========================================================= */

export function getTranslationsGroupedByLanguage(languageFilter = '') {
  const groups = [];
  const filter = String(languageFilter || '').trim();
  const languages = filter && filter !== 'All'
    ? BIBLE_LANGUAGES.filter(lang => lang === filter)
    : BIBLE_LANGUAGES;

  languages.forEach(language => {
    const items = Object.entries(BIBLE_TRANSLATIONS)
      .filter(([, meta]) => (meta.language || 'English') === language)
      .map(([key, meta]) => ({ key, ...meta }));
    if (items.length) {
      groups.push({ language, items });
    }
  });

  return groups;
}
