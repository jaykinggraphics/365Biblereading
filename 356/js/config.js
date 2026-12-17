/* =========================================================
   DAILY WORD — APPLICATION CONFIGURATION
   File: js/config.js
   ========================================================= */

export const SUPABASE_URL =
  'https://rziqsnbvitjjhxqofvrb.supabase.co';

export const SUPABASE_KEY =
  'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';


/* =========================================================
   BIBLE LANGUAGES & TRANSLATIONS
   Grouped by language for reader & comparison dropdowns.
   ========================================================= */

export const BIBLE_LANGUAGES = [
  'English',
  'Yoruba',
  'Igbo',
  'Hausa',
  'Nigerian Pidgin'
];

export const BIBLE_TRANSLATIONS = {
  // English
  KJV: {
    name: 'King James Version',
    id: 'de4e12af7f28f599-02',
    language: 'English'
  },
  NKJV: {
    name: 'New King James Version',
    id: '63097d2a0a2f7db3-01',
    language: 'English'
  },
  NIV: {
    name: 'New International Version',
    id: '78a9f6124f344018-01',
    language: 'English'
  },
  NLT: {
    name: 'New Living Translation',
    id: 'eng-nlt',
    language: 'English'
  },
  AMP: {
    name: 'Amplified Bible',
    id: 'eng-amp',
    language: 'English'
  },
  AMPC: {
    name: 'Amplified Bible, Classic Edition',
    id: 'eng-ampc',
    language: 'English'
  },
  ESV: {
    name: 'English Standard Version',
    id: 'eng-esv',
    language: 'English'
  },
  CEV: {
    name: 'Contemporary English Version',
    id: '555fef9a6cb31151-01',
    language: 'English'
  },
  BSB: {
    name: 'Berean Standard Bible',
    id: 'eng-bsb',
    language: 'English'
  },
  WEB: {
    name: 'World English Bible',
    id: '9879dbb7cfe39e4d-04',
    language: 'English'
  },

  // Yoruba
  YBCV: {
    name: 'Bibeli Mimọ (Classic Crowther)',
    id: 'yor-ybcv',
    language: 'Yoruba'
  },
  YCB: {
    name: 'Bíbélì Mímọ́ Òde-Òní (Contemporary 2017)',
    id: 'b8d1feac6e94bd74-01',
    language: 'Yoruba'
  },
  YCE: {
    name: 'Bibeli Mimọ (Revised 2010)',
    id: 'yor-2010',
    language: 'Yoruba'
  },

  // Igbo
  IGBOB: {
    name: 'Baịbụlụ Nsọ / Akwụkwọ Nsọ (Classic)',
    id: 'ibo-classic',
    language: 'Igbo'
  },
  OICB: {
    name: 'Baịbụlụ Nsọ nʼIgbo Ndị Ugbu a (Contemporary 2020)',
    id: 'a36fc06b086699f1-02',
    language: 'Igbo'
  },

  // Hausa
  OHCB: {
    name: 'Sabon Rai Don Kowa (Contemporary 2020)',
    id: '0ab0c764d56a715d-02',
    language: 'Hausa'
  },
  HAU: {
    name: 'Littafi Mai Tsarki (Classic 1979)',
    id: 'hau-1979',
    language: 'Hausa'
  },

  // Nigerian Pidgin
  PCM: {
    name: 'Di Holy Bible (Nigerian Pidgin)',
    id: 'pcm-wbt',
    language: 'Nigerian Pidgin'
  }
};

export const BIBLE_TRANSLATION_ALIASES = {
  YORUBA: 'YBCV',
  IGBO: 'IGBOB',
  HAUSA: 'OHCB',
  PIDGIN: 'PCM'
};


/* =========================================================
   DEFAULT BIBLE SETTINGS
   Preserve the existing application's default translation.
   ========================================================= */

export const DEFAULT_BIBLE_TRANSLATION = 'NKJV';
