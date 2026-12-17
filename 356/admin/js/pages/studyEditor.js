(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};

  const STUDY_STEPS = [
    { id: 'introduction', shortLabel: 'Introduction', label: 'Introduction' },
    { id: 'background', shortLabel: 'Background', label: 'Biblical background' },
    { id: 'keyVerse', shortLabel: 'Verse of the Day', label: 'Key verse (Verse of the Day)' },
    { id: 'studyReflection', shortLabel: 'Reflection', label: 'Study reflection' },
    { id: 'questions', shortLabel: 'Questions', label: 'Questions for reflection' },
    { id: 'application', shortLabel: 'Application', label: 'Practical application' },
    { id: 'prayer', shortLabel: 'Prayer', label: 'Prayer point' },
  ];

  const VERSE_BG_SETTING_PREFIX = 'daily_verse_bg_';
  const VERSE_BG_FALLBACK_GRADIENT = 'linear-gradient(145deg,#2b180e 0%,#542407 52%,#873b13 100%)';
  const VERSE_BG_MAX_BYTES = 8 * 1024 * 1024;
  const VERSE_BG_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  const SCENE_LABELS = {
    light: 'Creation Light',
    garden: 'Garden of Eden',
    hiding: 'Shadow & Shelter',
    field: 'Open Field',
    forest: 'Ancient Forest',
    storm: 'Gathering Storm',
    flood: 'Deep Waters',
    receding: 'Parting Waters',
    rainbow: 'Covenant Rainbow',
    nations: 'Distant Horizons',
    tower: 'Stone Tower',
    promise: 'Starry Promise',
    desert: 'Wilderness Dunes',
    mountain: 'Sacred Mountain',
    fire: 'Pillar of Fire',
    sea: 'Red Sea Crossing',
    river: 'Still River',
    pasture: 'Green Pastures',
    bethlehem: 'Bethlehem Night',
    calvary: 'Calvary Hill',
    resurrection: 'Easter Dawn',
    temple: 'Temple Courts',
    throne: 'Throne of Grace',
    harvest: 'Golden Harvest',
    lament: 'Quiet Lament',
    walls: 'City Walls',
    oasis: 'Desert Oasis',
    lamp: 'Warm Lamp',
    hope: 'Morning Hope',
    gethsemane: 'Olive Garden',
    road: 'Pilgrim Road',
  };

  const svgThumbCache = {};

  function getAvailableSvgScenes() {
    if (global.VerseBG && Array.isArray(global.VerseBG.sceneNames)) {
      return global.VerseBG.sceneNames.slice();
    }
    return Object.keys(SCENE_LABELS);
  }

  function getSceneLabel(scene) {
    if (SCENE_LABELS[scene]) return SCENE_LABELS[scene];
    return String(scene || '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function getYearSvgCatalog() {
    if (global.VerseBG && typeof global.VerseBG.catalogForYear === 'function') {
      return global.VerseBG.catalogForYear(DW.PLAN_YEAR);
    }
    return [];
  }

  function getCatalogEntryForDay(dayNumber) {
    const n = Number(dayNumber);
    if (!Number.isFinite(n) || n < 1) return null;
    const catalog = getYearSvgCatalog();
    return catalog[Math.min(catalog.length, Math.max(1, Math.floor(n))) - 1] || null;
  }

  function getSvgSceneDataUrl(scene, width, height, dayNumber, month) {
    if (!scene || !global.VerseBG || typeof global.VerseBG.svg !== 'function') return '';
    const d = Number(dayNumber) || 0;
    const m = Number(month) || 0;
    const cacheKey = `${scene}|d${d}|m${m}|${width}x${height}`;
    if (width <= 240 && svgThumbCache[cacheKey]) return svgThumbCache[cacheKey];
    const markup = global.VerseBG.svg(scene, {
      width: width,
      height: height,
      day: d > 0 ? d : undefined,
      month: m > 0 ? m : undefined,
    });
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
    if (width <= 240) svgThumbCache[cacheKey] = dataUrl;
    return dataUrl;
  }

  const DEFAULT_POSTER_LAYOUT = {
    bgScale: 1,
    bgX: 50,
    bgY: 50,
    bgColor: '#542407',
    bgTintOpacity: 0,
    textX: 50,
    textY: 54,
    textScale: 1,
    textAlign: 'center',
    textColor: 'auto',
    textWeight: '600',
    textItalic: false,
    textFont: 'ranade',
    textLineHeight: 1.48,
    textShadow: true,
    refColor: 'auto',
    refScale: 1,
    refFont: 'inherit',
    refWeight: '700',
    refItalic: false,
    refAlign: 'inherit',
    refBgColor: 'auto',
    refBgOpacity: -1,
    refBgPad: 1,
    refBgRadius: 999,
    refBgBorderStyle: 'none',
    refBgBorderWidth: 1,
    refBgBorderColor: 'auto',
    posterLabel: 'VERSE OF THE DAY',
    labelColor: 'auto',
    labelScale: 1,
    labelFont: 'inherit',
    labelWeight: '700',
    labelItalic: false,
    labelAlign: 'inherit',
    textTheme: 'auto',
    cardColor: '#120d0a',
    cardOpacity: 0.58,
    cardWidth: 86,
    cardRadius: 18,
    logoX: 50,
    logoY: 10,
    logoScale: 1,
    logoTone: 'auto',
  };

  const BG_COLOR_SWATCHES = ['#542407', '#1e293b', '#14332a', '#2c1d3d', '#0f172a', '#7c2d12', '#f7efe3', '#e5d4be'];
  const TEXT_COLOR_SWATCHES = ['#fffaf4', '#f6e8d8', '#fde68a', '#382316', '#1e293b', '#8b3a0e'];
  const CARD_COLOR_SWATCHES = ['#120d0a', '#0f172a', '#1c2b24', '#3b1f14', '#fff9ef', '#f3e7d5'];

  function clampNum(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
  }

  function normalizeHexColor(value, fallback) {
    const raw = String(value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
      const r = raw[1], g = raw[2], b = raw[3];
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return fallback;
  }

  function rgbaFromHex(hex, alpha) {
    const clean = normalizeHexColor(hex, '#120d0a').slice(1);
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const a = clampNum(alpha, 0, 1, 0.58);
    return `rgba(${r},${g},${b},${a})`;
  }

  function isHexLight(hex) {
    const clean = normalizeHexColor(hex, '#120d0a').slice(1);
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.58;
  }

  function resolvePosterFontFamily(fontKey) {
    if (fontKey === 'serif') return "Georgia, 'Times New Roman', serif";
    if (fontKey === 'sans') return "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    return "'Ranade', sans-serif";
  }

  function detectTextCaseMode(text) {
    const str = String(text || '').trim();
    if (!str) return 'Empty (hidden)';
    const hasUpper = /[A-Z]/.test(str);
    const hasLower = /[a-z]/.test(str);
    if (hasUpper && !hasLower) return 'ALL CAPS detected';
    if (hasLower && !hasUpper) return 'lowercase detected';
    if (hasUpper && hasLower) return 'Mixed case detected';
    return 'Symbols / numbers';
  }

  function toTitleCaseText(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function cloneDefaultPosterLayout() {
    return Object.assign({}, DEFAULT_POSTER_LAYOUT);
  }

  function normalizePosterLayout(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const normAuto = function (val) {
      const s = String(val || 'auto').trim().toLowerCase();
      return s === 'auto' ? 'auto' : normalizeHexColor(s, 'auto');
    };
    const weights = ['400', '500', '600', '700', '800'];
    const pickWeight = function (val, fb) {
      return weights.indexOf(String(val)) !== -1 ? String(val) : fb;
    };
    const pickFont = function (val, allowInherit, fb) {
      const allowed = allowInherit ? ['inherit', 'ranade', 'serif', 'sans'] : ['ranade', 'serif', 'sans'];
      return allowed.indexOf(val) !== -1 ? val : fb;
    };
    const pickAlign = function (val, allowInherit, fb) {
      const allowed = allowInherit ? ['inherit', 'left', 'center', 'right'] : ['left', 'center', 'right'];
      return allowed.indexOf(val) !== -1 ? val : fb;
    };
    return {
      bgScale: clampNum(src.bgScale, 1, 2.5, DEFAULT_POSTER_LAYOUT.bgScale),
      bgX: clampNum(src.bgX, 0, 100, DEFAULT_POSTER_LAYOUT.bgX),
      bgY: clampNum(src.bgY, 0, 100, DEFAULT_POSTER_LAYOUT.bgY),
      bgColor: normalizeHexColor(src.bgColor, DEFAULT_POSTER_LAYOUT.bgColor),
      bgTintOpacity: clampNum(src.bgTintOpacity, 0, 0.85, DEFAULT_POSTER_LAYOUT.bgTintOpacity),
      textX: clampNum(src.textX, 15, 85, DEFAULT_POSTER_LAYOUT.textX),
      textY: clampNum(src.textY, 16, 86, DEFAULT_POSTER_LAYOUT.textY),
      textScale: clampNum(src.textScale, 0.65, 1.65, DEFAULT_POSTER_LAYOUT.textScale),
      textAlign: pickAlign(src.textAlign, false, 'center'),
      textColor: normAuto(src.textColor),
      textWeight: pickWeight(src.textWeight, DEFAULT_POSTER_LAYOUT.textWeight),
      textItalic: Boolean(src.textItalic),
      textFont: pickFont(src.textFont, false, DEFAULT_POSTER_LAYOUT.textFont),
      textLineHeight: clampNum(src.textLineHeight, 1.2, 1.9, DEFAULT_POSTER_LAYOUT.textLineHeight),
      textShadow: src.textShadow !== undefined ? Boolean(src.textShadow) : DEFAULT_POSTER_LAYOUT.textShadow,
      refColor: normAuto(src.refColor),
      refScale: clampNum(src.refScale, 0.7, 1.65, DEFAULT_POSTER_LAYOUT.refScale),
      refFont: pickFont(src.refFont, true, DEFAULT_POSTER_LAYOUT.refFont),
      refWeight: pickWeight(src.refWeight, DEFAULT_POSTER_LAYOUT.refWeight),
      refItalic: Boolean(src.refItalic),
      refAlign: pickAlign(src.refAlign, true, DEFAULT_POSTER_LAYOUT.refAlign),
      refBgColor: normAuto(src.refBgColor),
      refBgOpacity: Number.isFinite(Number(src.refBgOpacity)) && Number(src.refBgOpacity) >= 0
        ? clampNum(src.refBgOpacity, 0, 1, 0.14)
        : -1,
      refBgPad: clampNum(src.refBgPad, 0.4, 2.2, DEFAULT_POSTER_LAYOUT.refBgPad),
      refBgRadius: Number.isFinite(Number(src.refBgRadius)) && Number(src.refBgRadius) >= 30
        ? 999
        : clampNum(src.refBgRadius, 0, 28, DEFAULT_POSTER_LAYOUT.refBgRadius),
      refBgBorderStyle: ['none', 'solid', 'dashed', 'dotted'].indexOf(src.refBgBorderStyle) !== -1
        ? src.refBgBorderStyle
        : DEFAULT_POSTER_LAYOUT.refBgBorderStyle,
      refBgBorderWidth: clampNum(src.refBgBorderWidth, 0.5, 4, DEFAULT_POSTER_LAYOUT.refBgBorderWidth),
      refBgBorderColor: normAuto(src.refBgBorderColor),
      posterLabel: src.posterLabel === undefined ? DEFAULT_POSTER_LAYOUT.posterLabel : String(src.posterLabel).slice(0, 48),
      labelColor: normAuto(src.labelColor),
      labelScale: clampNum(src.labelScale, 0.7, 1.65, DEFAULT_POSTER_LAYOUT.labelScale),
      labelFont: pickFont(src.labelFont, true, DEFAULT_POSTER_LAYOUT.labelFont),
      labelWeight: pickWeight(src.labelWeight, DEFAULT_POSTER_LAYOUT.labelWeight),
      labelItalic: Boolean(src.labelItalic),
      labelAlign: pickAlign(src.labelAlign, true, DEFAULT_POSTER_LAYOUT.labelAlign),
      textTheme: ['auto', 'dark', 'light', 'custom', 'none'].indexOf(src.textTheme) !== -1 ? src.textTheme : 'auto',
      cardColor: normalizeHexColor(src.cardColor, DEFAULT_POSTER_LAYOUT.cardColor),
      cardOpacity: clampNum(src.cardOpacity, 0, 1, DEFAULT_POSTER_LAYOUT.cardOpacity),
      cardWidth: clampNum(src.cardWidth, 56, 94, DEFAULT_POSTER_LAYOUT.cardWidth),
      cardRadius: clampNum(src.cardRadius, 0, 36, DEFAULT_POSTER_LAYOUT.cardRadius),
      logoX: clampNum(src.logoX, 10, 90, DEFAULT_POSTER_LAYOUT.logoX),
      logoY: clampNum(src.logoY, 5, 92, DEFAULT_POSTER_LAYOUT.logoY),
      logoScale: clampNum(src.logoScale, 0.65, 1.6, DEFAULT_POSTER_LAYOUT.logoScale),
      logoTone: ['auto', 'light', 'dark'].indexOf(src.logoTone) !== -1 ? src.logoTone : 'auto',
    };
  }

  function parseSingleBackgroundNode(node) {
    if (!node) return null;
    if (typeof node === 'string') {
      const trimmed = node.trim();
      if (/^https?:\/\//i.test(trimmed)) {
        return { type: 'image', url: trimmed, layout: null };
      }
      return null;
    }
    if (typeof node !== 'object') return null;
    const layout = node.layout ? normalizePosterLayout(node.layout) : null;
    if (node.type === 'svg' && node.scene) {
      return {
        type: 'svg',
        scene: String(node.scene).trim(),
        dayNumber: Number(node.dayNumber || 0) || 0,
        layout: layout,
      };
    }
    if (node.type === 'image' && node.url) {
      return { type: 'image', url: String(node.url).trim(), layout: layout };
    }
    if (node.type === 'color') {
      const color = normalizeHexColor(node.color || (layout && layout.bgColor), '#542407');
      return { type: 'color', color: color, layout: layout };
    }
    return null;
  }

  function parseVerseBackgroundSetting(raw) {
    if (!raw) return null;
    let parsed = raw;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (/^https?:\/\//i.test(trimmed)) {
        const single = { type: 'image', url: trimmed, layout: null };
        return { type: 'image', url: trimmed, layout: null, modes: { dark: single, light: single } };
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        return null;
      }
    }
    if (!parsed || typeof parsed !== 'object') return null;
    const base = parseSingleBackgroundNode(parsed);
    const rawModes = parsed.modes && typeof parsed.modes === 'object' ? parsed.modes : null;
    const darkMode = parseSingleBackgroundNode(rawModes && rawModes.dark) || base;
    const lightMode = parseSingleBackgroundNode(rawModes && rawModes.light) || base;
    const primary = base || darkMode || lightMode;
    if (!primary) return null;
    return Object.assign({}, primary, {
      modes: {
        dark: darkMode || primary,
        light: lightMode || primary,
      },
    });
  }

  DW.Pages.StudyEditorPage = {
    mount: function (container, ctx) {
      let alive = true;
      let selectedDate = ctx.getStudyDate() || `${DW.PLAN_YEAR}-01-01`;

      function createEmptyBgModeState() {
        return {
          type: 'svg',
          scene: '',
          dayNumber: 0,
          imageUrl: '',
          color: '#542407',
          file: null,
          previewUrl: '',
          layout: cloneDefaultPosterLayout(),
          status: 'Choose a chapter SVG background, upload an image from your device, or pick a solid color.',
          cleared: false,
        };
      }

      function cloneBgModeState(src) {
        const m = src || createEmptyBgModeState();
        const color = normalizeHexColor(m.color || (m.layout && m.layout.bgColor), '#542407');
        return {
          type: m.type === 'image' || m.type === 'color' ? m.type : 'svg',
          scene: String(m.scene || ''),
          dayNumber: Number(m.dayNumber || 0) || 0,
          imageUrl: String(m.imageUrl || ''),
          color: color,
          file: m.file || null,
          previewUrl: String(m.previewUrl || ''),
          layout: normalizePosterLayout(Object.assign({}, m.layout, { bgColor: color })),
          status: String(m.status || ''),
          cleared: Boolean(m.cleared),
        };
      }

      const initialMonthMatch = selectedDate.match(/^\d{4}-(\d{2})-/);

      const state = {
        introduction: '',
        background: '',
        studyReflection: '',
        questions: '',
        application: '',
        prayer: '',
        published: false,
        statusLabel: 'Not published',
        savingMode: null,
        activeStepIndex: 0,
        slideDirection: 1,
        fullPasteText: '',
        pasteStatus: 'Your existing fields will be replaced when you auto-fill.',
        monthStats: null,
        monthProgressError: '',
        keyBook: 'Genesis',
        keyChapter: 1,
        keyVerse: 1,
        keyVersion: 'NKJV',
        keyVerseText: '',
        availableVerses: [{ number: 1, text: '' }],
        loadingVerses: false,
        svgGalleryMonth: (initialMonthMatch && Number(initialMonthMatch[1])) || 1,
        bgModes: {
          dark: createEmptyBgModeState(),
          light: createEmptyBgModeState(),
        },
        previewAppearance: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      };

      const bibleCache = { books: {}, chapters: {}, chapterContent: {} };
      const trackedBlobUrls = new Set();
      let activeDraftModesRef = null;
      let loadRequestSeq = 0;
      let verseRequestSeq = 0;
      let closePosterEditorFn = null;
      let savedSnapshot = '';
      let dirtyGuardReady = false;

      function computeStudySnapshot() {
        function modeSnap(m) {
          if (!m) return null;
          return {
            type: m.type || 'svg',
            scene: m.scene || '',
            dayNumber: Number(m.dayNumber || 0) || 0,
            imageUrl: m.imageUrl || '',
            color: m.color || '',
            fileSig: m.file ? `${m.file.name}:${m.file.size}:${m.file.lastModified || 0}` : '',
            cleared: Boolean(m.cleared),
            layout: normalizePosterLayout(m.layout),
          };
        }
        return JSON.stringify({
          introduction: state.introduction,
          background: state.background,
          studyReflection: state.studyReflection,
          questions: state.questions,
          application: state.application,
          prayer: state.prayer,
          published: Boolean(state.published),
          keyBook: state.keyBook,
          keyChapter: Number(state.keyChapter),
          keyVerse: Number(state.keyVerse),
          keyVersion: state.keyVersion,
          keyVerseText: cleanedKeyVerseText(),
          dark: modeSnap(state.bgModes.dark),
          light: modeSnap(state.bgModes.light),
        });
      }

      function markCleanSnapshot() {
        savedSnapshot = computeStudySnapshot();
        dirtyGuardReady = true;
      }

      function isStudyDirty() {
        if (!dirtyGuardReady) return false;
        return computeStudySnapshot() !== savedSnapshot;
      }

      function handleBeforeUnload(e) {
        if (!isStudyDirty()) return;
        e.preventDefault();
        e.returnValue = '';
      }
      window.addEventListener('beforeunload', handleBeforeUnload);

      function guardDiscardChanges(proceedFn) {
        if (!isStudyDirty()) return true;
        ctx.onAskConfirm({
          title: 'Discard unsaved study changes?',
          message: 'You have unsaved edits on this Bible study. Leaving now will lose those changes.',
          cancelLabel: 'Stay here',
          acceptLabel: 'Discard changes',
          tone: 'danger',
          onConfirm: async function () {
            savedSnapshot = computeStudySnapshot();
            if (typeof proceedFn === 'function') proceedFn();
          },
        });
        return false;
      }

      function activeBgModeKey() {
        return state.previewAppearance === 'light' ? 'light' : 'dark';
      }

      function activeBgState(modeKey) {
        const key = modeKey === 'light' || modeKey === 'dark' ? modeKey : activeBgModeKey();
        return state.bgModes[key];
      }

      function createTrackedPreviewUrl(file) {
        const url = URL.createObjectURL(file);
        trackedBlobUrls.add(url);
        return url;
      }

      function cleanupUnusedBlobUrls() {
        const inUse = new Set();
        ['dark', 'light'].forEach(function (k) {
          if (state.bgModes[k] && state.bgModes[k].previewUrl) inUse.add(state.bgModes[k].previewUrl);
          if (activeDraftModesRef && activeDraftModesRef[k] && activeDraftModesRef[k].previewUrl) {
            inUse.add(activeDraftModesRef[k].previewUrl);
          }
        });
        Array.from(trackedBlobUrls).forEach(function (url) {
          if (!inUse.has(url)) {
            URL.revokeObjectURL(url);
            trackedBlobUrls.delete(url);
          }
        });
      }

      function revokeAllBlobUrls() {
        Array.from(trackedBlobUrls).forEach(function (url) {
          URL.revokeObjectURL(url);
        });
        trackedBlobUrls.clear();
        ['dark', 'light'].forEach(function (k) {
          if (state.bgModes[k]) state.bgModes[k].previewUrl = '';
        });
      }

      function verseBgSettingKey(date) {
        return `${VERSE_BG_SETTING_PREFIX}${date}`;
      }

      function modeHasBackground(m) {
        if (!m) return false;
        if (m.type === 'svg') return Boolean(m.scene);
        if (m.type === 'image') return Boolean(m.previewUrl || m.imageUrl);
        if (m.type === 'color') return Boolean(m.color);
        return false;
      }

      function hasSelectedBackground() {
        return modeHasBackground(state.bgModes.dark) || modeHasBackground(state.bgModes.light);
      }

      function seedOtherModeBackgroundIfEmpty(sourceModeKey, modesMap) {
        const map = modesMap || state.bgModes;
        const otherKey = sourceModeKey === 'light' ? 'dark' : 'light';
        const src = map[sourceModeKey];
        const dst = map[otherKey];
        if (!src || !dst || modeHasBackground(dst) || dst.cleared || !modeHasBackground(src)) return;
        dst.type = src.type;
        dst.scene = src.scene;
        dst.dayNumber = Number(src.dayNumber || 0) || 0;
        dst.imageUrl = src.imageUrl;
        dst.file = src.file;
        dst.previewUrl = src.previewUrl;
        dst.color = src.color;
        dst.layout = normalizePosterLayout(Object.assign({}, dst.layout, { bgColor: src.color }));
        dst.status = src.status;
      }

      function modeBgPreviewSrc(m) {
        if (!m) return '';
        if (m.type === 'svg' && m.scene) {
          const parts = dateParts();
          const dayNum = Number(m.dayNumber || (parts.planDetails && parts.planDetails.dayNumber) || 0);
          return getSvgSceneDataUrl(m.scene, 480, 600, dayNum, parts.currentMonth);
        }
        if (m.type === 'image') {
          return m.previewUrl || m.imageUrl || '';
        }
        return '';
      }

      function applyPosterStageStyles(refs, layout, bgSrc, overrideBgType, overrideBgColor, appearanceMode) {
        const L = normalizePosterLayout(layout);
        const curBg = activeBgState();
        const activeType = overrideBgType || curBg.type;
        const activeColor = normalizeHexColor(overrideBgColor || L.bgColor || curBg.color, '#542407');
        const mode = (appearanceMode || state.previewAppearance) === 'light' ? 'light' : 'dark';

        if (refs.stage) {
          if (activeType === 'color') {
            refs.stage.style.backgroundImage = 'none';
            refs.stage.style.backgroundColor = activeColor;
          } else {
            refs.stage.style.backgroundColor = '#2b180e';
            refs.stage.style.backgroundImage = VERSE_BG_FALLBACK_GRADIENT;
          }
        }
        if (refs.bgTint) {
          refs.bgTint.style.backgroundColor =
            activeType !== 'color' && L.bgTintOpacity > 0
              ? rgbaFromHex(L.bgColor, L.bgTintOpacity)
              : 'transparent';
        }
        if (refs.bgImg) {
          if (bgSrc && activeType !== 'color') {
            if (refs.bgImg.getAttribute('src') !== bgSrc) refs.bgImg.setAttribute('src', bgSrc);
            refs.bgImg.classList.remove('hidden');
            refs.bgImg.style.objectPosition = `${L.bgX}% ${L.bgY}%`;
            refs.bgImg.style.transform = `scale(${L.bgScale})`;
            refs.bgImg.style.transformOrigin = `${L.bgX}% ${L.bgY}%`;
          } else {
            refs.bgImg.removeAttribute('src');
            refs.bgImg.classList.add('hidden');
          }
        }
        if (refs.empty) {
          refs.empty.classList.toggle('hidden', Boolean(bgSrc) || activeType === 'color');
        }
        if (refs.logoWrap) {
          refs.logoWrap.style.left = `${L.logoX}%`;
          refs.logoWrap.style.top = `${L.logoY}%`;
          refs.logoWrap.style.transform = `translate(-50%, -50%) scale(${L.logoScale})`;
        }
        if (refs.logoImg) {
          let wantDarkLogo = mode === 'light';
          if (L.logoTone === 'dark') wantDarkLogo = true;
          else if (L.logoTone === 'light') wantDarkLogo = false;
          else if (activeType === 'color') wantDarkLogo = isHexLight(activeColor);
          const desiredLogo = wantDarkLogo ? 'assets/logo2.png' : 'assets/logo1.png';
          if (refs.logoImg.getAttribute('src') !== desiredLogo) refs.logoImg.setAttribute('src', desiredLogo);
        }

        const effectiveTheme = L.textTheme === 'auto' ? mode : L.textTheme;
        const effectiveCardColor = effectiveTheme === 'light'
          ? '#fff9ef'
          : effectiveTheme === 'dark'
            ? '#120d0a'
            : L.cardColor;
        const effectiveCardOpacity = effectiveTheme === 'none'
          ? 0
          : L.textTheme === 'auto'
            ? (mode === 'light' ? Math.max(L.cardOpacity, 0.84) : L.cardOpacity)
            : L.cardOpacity;
        const isLightBackdrop = effectiveTheme !== 'none' && effectiveCardOpacity >= 0.28
          ? isHexLight(effectiveCardColor)
          : false;

        const autoQuoteColor = isLightBackdrop ? '#382316' : '#fffaf4';
        const autoRefColor = isLightBackdrop ? '#563923' : '#f6e8d8';
        const autoLabelColor = isLightBackdrop ? 'rgba(69,40,23,0.95)' : 'rgba(255,248,239,0.95)';
        const quoteColor = L.textColor !== 'auto' ? L.textColor : autoQuoteColor;
        const refColor = L.refColor !== 'auto' ? L.refColor : (L.textColor !== 'auto' ? L.textColor : autoRefColor);
        const labelColor = L.labelColor !== 'auto' ? L.labelColor : (L.textColor !== 'auto' ? L.textColor : autoLabelColor);
        const defaultRefBgHex = effectiveTheme === 'none' || effectiveCardOpacity <= 0.08
          ? '#100a06'
          : isLightBackdrop
            ? '#503018'
            : '#ffffff';
        const defaultRefBgOpacity = effectiveTheme === 'none' || effectiveCardOpacity <= 0.08
          ? 0.38
          : isLightBackdrop
            ? 0.10
            : 0.14;
        const resolvedRefBgHex = L.refBgColor !== 'auto' ? L.refBgColor : defaultRefBgHex;
        const resolvedRefBgOpacity = L.refBgOpacity >= 0 ? L.refBgOpacity : defaultRefBgOpacity;
        const refBg = resolvedRefBgOpacity <= 0.005
          ? 'transparent'
          : rgbaFromHex(resolvedRefBgHex, resolvedRefBgOpacity);
        const isMiniPreview = (refs.baseRefPx || 10) < 9.5;
        const refPadV = Math.round((isMiniPreview ? 3 : 5) * L.refBgPad * 10) / 10;
        const refPadH = Math.round((isMiniPreview ? 10 : 13) * L.refBgPad * 10) / 10;
        const refRadiusCss = L.refBgRadius >= 30 ? '999px' : `${L.refBgRadius}px`;
        const resolvedRefBorderColor = L.refBgBorderColor !== 'auto' ? L.refBgBorderColor : refColor;
        const refBorderCss = L.refBgBorderStyle === 'none'
          ? '0px solid transparent'
          : `${L.refBgBorderWidth}px ${L.refBgBorderStyle} ${resolvedRefBorderColor}`;
        const textShadowCss = L.textShadow
          ? (isLightBackdrop && L.textColor === 'auto'
              ? '0 1px 2px rgba(255,255,255,0.35)'
              : effectiveTheme === 'none' || effectiveCardOpacity <= 0.15
                ? '0 2px 12px rgba(0,0,0,0.82)'
                : '0 1px 6px rgba(0,0,0,0.35)')
          : 'none';
        const quoteFontCss = resolvePosterFontFamily(L.textFont);
        const refFontCss = resolvePosterFontFamily(L.refFont === 'inherit' ? L.textFont : L.refFont);
        const labelFontCss = resolvePosterFontFamily(L.labelFont === 'inherit' ? L.textFont : L.labelFont);
        const resolvedRefAlign = L.refAlign === 'inherit' ? L.textAlign : L.refAlign;
        const resolvedLabelAlign = L.labelAlign === 'inherit' ? L.textAlign : L.labelAlign;
        const alignToSelf = function (a) { return a === 'left' ? 'flex-start' : a === 'right' ? 'flex-end' : 'center'; };

        if (refs.textWrap) {
          refs.textWrap.style.display = 'flex';
          refs.textWrap.style.flexDirection = 'column';
          refs.textWrap.style.alignItems = alignToSelf(L.textAlign);
          refs.textWrap.style.gap = '6px';
          refs.textWrap.style.left = `${L.textX}%`;
          refs.textWrap.style.top = `${L.textY}%`;
          refs.textWrap.style.width = `${L.cardWidth}%`;
          refs.textWrap.style.maxWidth = 'none';
          refs.textWrap.style.borderRadius = `${L.cardRadius}px`;
          refs.textWrap.style.transform = 'translate(-50%, -50%)';
          refs.textWrap.style.textAlign = L.textAlign;
          if (effectiveTheme === 'none' || effectiveCardOpacity <= 0.01) {
            refs.textWrap.style.background = 'transparent';
            refs.textWrap.style.borderColor = 'transparent';
            refs.textWrap.style.boxShadow = 'none';
            refs.textWrap.style.backdropFilter = 'none';
          } else {
            refs.textWrap.style.background = rgbaFromHex(effectiveCardColor, effectiveCardOpacity);
            refs.textWrap.style.borderColor = effectiveCardOpacity <= 0.04
              ? 'transparent'
              : isLightBackdrop
                ? 'rgba(83,54,31,0.18)'
                : 'rgba(255,255,255,0.20)';
            refs.textWrap.style.boxShadow = effectiveCardOpacity <= 0.08
              ? 'none'
              : isLightBackdrop
                ? '0 10px 26px rgba(42,25,12,0.16)'
                : '0 10px 26px rgba(0,0,0,0.22)';
            refs.textWrap.style.backdropFilter = effectiveCardOpacity <= 0.04 ? 'none' : 'blur(4px)';
          }
        }
        if (refs.quote) {
          const cleanText = cleanedKeyVerseText();
          refs.quote.textContent = cleanText
            ? `“${cleanText}”`
            : '“Select a Bible verse above to preview it on the poster.”';
          refs.quote.style.width = '100%';
          refs.quote.style.textAlign = L.textAlign;
          refs.quote.style.fontFamily = quoteFontCss;
          refs.quote.style.fontWeight = L.textWeight;
          refs.quote.style.fontStyle = L.textItalic ? 'italic' : 'normal';
          refs.quote.style.lineHeight = String(L.textLineHeight);
          refs.quote.style.fontSize = `${Math.round((refs.baseQuotePx || 11.5) * L.textScale * 10) / 10}px`;
          refs.quote.style.color = quoteColor;
          refs.quote.style.textShadow = textShadowCss;
        }
        if (refs.ref) {
          refs.ref.textContent = `${keyReference()} (${state.keyVersion || 'NKJV'})`;
          refs.ref.style.display = 'inline-block';
          refs.ref.style.alignSelf = alignToSelf(resolvedRefAlign);
          refs.ref.style.textAlign = 'center';
          refs.ref.style.margin = '2px 0 0';
          refs.ref.style.padding = `${refPadV}px ${refPadH}px`;
          refs.ref.style.borderRadius = refRadiusCss;
          refs.ref.style.border = refBorderCss;
          refs.ref.style.backgroundColor = refBg;
          refs.ref.style.fontFamily = refFontCss;
          refs.ref.style.fontWeight = L.refWeight;
          refs.ref.style.fontStyle = L.refItalic ? 'italic' : 'normal';
          refs.ref.style.fontSize = `${Math.round((refs.baseRefPx || 10) * L.refScale * 10) / 10}px`;
          refs.ref.style.color = refColor;
          refs.ref.style.textShadow = textShadowCss;
        }
        if (refs.label) {
          const trimmedLabel = String(L.posterLabel || '').trim();
          refs.label.textContent = trimmedLabel;
          refs.label.classList.toggle('hidden', !trimmedLabel);
          refs.label.style.alignSelf = alignToSelf(resolvedLabelAlign);
          refs.label.style.textAlign = resolvedLabelAlign;
          refs.label.style.margin = '2px 0 0';
          refs.label.style.textTransform = 'none';
          refs.label.style.fontFamily = labelFontCss;
          refs.label.style.fontWeight = L.labelWeight;
          refs.label.style.fontStyle = L.labelItalic ? 'italic' : 'normal';
          refs.label.style.fontSize = `${Math.round((refs.baseLabelPx || 9) * L.labelScale * 10) / 10}px`;
          refs.label.style.color = labelColor;
          refs.label.style.textShadow = textShadowCss;
        }
      }

      function updateVerseBgPreviewDom() {
        if (!alive) return;
        const modeKey = activeBgModeKey();
        const modeLabel = modeKey === 'light' ? 'Light' : 'Dark';
        const curBg = activeBgState(modeKey);
        const statusEl = document.getElementById('dw-kv-bg-status');
        const clearBtn = document.getElementById('dw-kv-bg-clear');
        const editingPill = document.getElementById('dw-kv-editing-mode-pill');
        const src = modeBgPreviewSrc(curBg);

        applyPosterStageStyles(
          {
            stage: document.getElementById('dw-kv-bg-preview'),
            bgImg: document.getElementById('dw-kv-bg-preview-img'),
            bgTint: document.getElementById('dw-kv-bg-preview-tint'),
            empty: document.getElementById('dw-kv-bg-preview-empty'),
            logoWrap: document.getElementById('dw-kv-bg-preview-logo-wrap'),
            logoImg: document.getElementById('dw-kv-bg-preview-logo'),
            textWrap: document.getElementById('dw-kv-bg-preview-text-wrap'),
            quote: document.getElementById('dw-kv-bg-preview-quote'),
            ref: document.getElementById('dw-kv-bg-preview-ref'),
            label: document.getElementById('dw-kv-bg-preview-label'),
            baseQuotePx: 11,
            baseRefPx: 8.5,
            baseLabelPx: 7.5,
          },
          curBg.layout,
          src,
          curBg.type,
          curBg.color,
          modeKey
        );

        if (editingPill) {
          editingPill.textContent = `Editing ${modeLabel} mode`;
        }
        if (statusEl) {
          statusEl.textContent = `${modeLabel} mode: ${curBg.status}`;
        }
        if (clearBtn) {
          clearBtn.classList.toggle('hidden', !modeHasBackground(curBg));
        }

        const activeBtnCls = 'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]';
        const idleBtnCls = 'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors border border-[#E7DCD4] bg-[#FAF6F3] text-[#756358] hover:text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]';
        const modeSvgBtn = document.getElementById('dw-kv-bg-mode-svg');
        const modeImgBtn = document.getElementById('dw-kv-bg-mode-image');
        const modeColorBtn = document.getElementById('dw-kv-bg-mode-color');
        if (modeSvgBtn) modeSvgBtn.className = curBg.type === 'svg' ? activeBtnCls : idleBtnCls;
        if (modeImgBtn) modeImgBtn.className = curBg.type === 'image' ? activeBtnCls : idleBtnCls;
        if (modeColorBtn) modeColorBtn.className = curBg.type === 'color' ? activeBtnCls : idleBtnCls;

        const svgPanel = document.getElementById('dw-kv-bg-svg-panel');
        const imgPanel = document.getElementById('dw-kv-bg-image-panel');
        const colorPanel = document.getElementById('dw-kv-bg-color-panel');
        if (svgPanel) svgPanel.classList.toggle('hidden', curBg.type !== 'svg');
        if (imgPanel) imgPanel.classList.toggle('hidden', curBg.type !== 'image');
        if (colorPanel) colorPanel.classList.toggle('hidden', curBg.type !== 'color');

        document.querySelectorAll('.dw-kv-svg-opt').forEach(function (btn) {
          const scene = btn.getAttribute('data-scene');
          const optDay = Number(btn.getAttribute('data-day') || 0);
          const curDayNum = Number(curBg.dayNumber || 0);
          const selected =
            curBg.type === 'svg' &&
            curBg.scene === scene &&
            (curDayNum > 0 ? optDay === curDayNum : true);
          btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
          btn.className = `dw-kv-svg-opt group overflow-hidden rounded-xl border text-left transition-all ${
            selected
              ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/35 dark:border-[#FB923C] dark:ring-[#FB923C]/40'
              : 'border-[#E7DCD4] hover:border-[#C5A894] dark:border-[#2F333E] dark:hover:border-[#4B5563]'
          }`;
        });

        document.querySelectorAll('.dw-kv-color-swatch').forEach(function (btn) {
          const hex = normalizeHexColor(btn.getAttribute('data-color'), '');
          const selected = curBg.type === 'color' && normalizeHexColor(curBg.color, '') === hex;
          btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
          btn.className = `dw-kv-color-swatch h-9 w-full rounded-xl border transition-transform hover:scale-105 ${
            selected
              ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/45 dark:border-[#FB923C] dark:ring-[#FB923C]/50'
              : 'border-[#D9CCC2] dark:border-[#3A3F4B]'
          }`;
        });

        const colorPicker = document.getElementById('dw-kv-bg-color-input');
        const colorHexLabel = document.getElementById('dw-kv-bg-color-hex');
        if (colorPicker) colorPicker.value = normalizeHexColor(curBg.color, '#542407');
        if (colorHexLabel) colorHexLabel.textContent = normalizeHexColor(curBg.color, '#542407').toUpperCase();

        document.querySelectorAll('.dw-kv-preview-mode-btn').forEach(function (btn) {
          const m = btn.getAttribute('data-preview-mode');
          const active = m === modeKey;
          btn.className = `dw-kv-preview-mode-btn h-6 rounded-md px-2 text-[10px] font-semibold transition-colors ${
            active
              ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
              : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
          }`;
        });
      }

      function openPosterEditorModal(initialTab) {
        const modalRoot = document.getElementById('modal-root');
        if (!modalRoot) return;
        if (typeof closePosterEditorFn === 'function') {
          closePosterEditorFn();
        }

        let activeTab = initialTab || 'bg';
        let activeTextSection = 'quote';
        let draftAppearance = state.previewAppearance === 'light' ? 'light' : 'dark';
        const draftModes = {
          dark: cloneBgModeState(state.bgModes.dark),
          light: cloneBgModeState(state.bgModes.light),
        };
        activeDraftModesRef = draftModes;

        function activeDraft() {
          return draftModes[draftAppearance];
        }

        let draftBgType = activeDraft().type;
        let draftBgColor = normalizeHexColor(activeDraft().color || activeDraft().layout.bgColor, '#542407');
        let draft = normalizePosterLayout(Object.assign({}, activeDraft().layout, { bgColor: draftBgColor }));

        function loadDraftVarsFromMode() {
          const m = activeDraft();
          draftBgType = m.type;
          draftBgColor = normalizeHexColor(m.color || m.layout.bgColor, '#542407');
          draft = normalizePosterLayout(Object.assign({}, m.layout, { bgColor: draftBgColor }));
        }

        function saveDraftVarsToMode() {
          const m = activeDraft();
          m.type = draftBgType;
          m.color = normalizeHexColor(draftBgColor, '#542407');
          draft.bgColor = m.color;
          m.layout = normalizePosterLayout(draft);
        }

        const overlay = document.createElement('div');
        overlay.className =
          'fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-5';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Edit poster background, text, backdrop and logo');

        overlay.innerHTML = `
          <div class="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#EAE0D8] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1E7DF] px-4 py-3 dark:border-[#23262F] sm:px-6">
              <div>
                <h3 class="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                  Edit Verse of the Day poster
                </h3>
                <p id="dw-pe-mode-subtitle" class="text-[11px] text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                  Dark mode settings only affect the Dark mode poster; Light mode settings only affect the Light mode poster.
                </p>
              </div>
              <div class="flex items-center gap-2">
                <div class="inline-flex items-center rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] p-0.5 dark:border-[#2F333E] dark:bg-[#101115]" role="group" aria-label="Test poster appearance mode">
                  <button type="button" data-pe-mode="light" class="dw-pe-mode-btn inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors">
                    ${DW.icon('sun', 'h-3 w-3')}
                    <span>Light mode</span>
                  </button>
                  <button type="button" data-pe-mode="dark" class="dw-pe-mode-btn inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors">
                    ${DW.icon('moon', 'h-3 w-3')}
                    <span>Dark mode</span>
                  </button>
                </div>
                <button
                  type="button"
                  id="dw-pe-close"
                  aria-label="Close poster editor"
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] text-[#756358] transition-colors hover:bg-[#FAF6F3] hover:text-[#23150E] dark:border-[#2F333E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
                >
                  ${DW.icon('x', 'h-4 w-4')}
                </button>
              </div>
            </div>

            <div class="grid flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6 sm:p-6">
              <div id="dw-pe-stage-shell" class="flex flex-col items-center justify-center rounded-2xl border border-[#EFE5DD] p-3 transition-colors dark:border-[#262932] sm:p-5">
                <div
                  id="dw-pe-stage"
                  class="relative aspect-[4/5] w-full max-w-[390px] touch-none select-none overflow-hidden rounded-2xl shadow-xl"
                >
                  <img
                    id="dw-pe-bg-img"
                    alt=""
                    class="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  />
                  <div id="dw-pe-bg-tint" class="pointer-events-none absolute inset-0"></div>
                  <div class="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/25"></div>

                  <div
                    id="dw-pe-logo"
                    title="Drag to move Daily Word logo"
                    class="absolute z-20 cursor-grab rounded-lg p-1.5 transition-shadow active:cursor-grabbing"
                  >
                    <img
                      id="dw-pe-logo-img"
                      src="assets/logo1.png"
                      alt="Daily Word"
                      class="pointer-events-none h-9 w-auto object-contain drop-shadow sm:h-11"
                    />
                  </div>

                  <div
                    id="dw-pe-text"
                    title="Drag to move verse backdrop"
                    class="absolute z-20 flex cursor-grab flex-col items-center gap-1.5 rounded-2xl border px-4 py-3.5 transition-shadow active:cursor-grabbing"
                  >
                    <p id="dw-pe-quote" class="line-clamp-6 leading-relaxed"></p>
                    <p id="dw-pe-ref" class="font-bold"></p>
                    <p id="dw-pe-label" class="font-bold tracking-[0.14em]">VERSE OF THE DAY</p>
                  </div>

                  <p
                    id="dw-pe-empty"
                    class="pointer-events-none absolute bottom-3 left-0 right-0 z-10 text-center text-xs font-medium text-[#fffaf4]/85"
                  >
                    No image or SVG chosen yet
                  </p>
                </div>
                <p id="dw-pe-stage-hint" class="mt-2.5 text-center text-[11px] text-[#756358] dark:text-[#9CA3AF]">
                  Drag the backdrop card, logo, or zoomed background directly. Scroll wheel zooms background.
                </p>
              </div>

              <div class="flex flex-col justify-between space-y-4">
                <div class="space-y-4">
                  <div class="grid grid-cols-4 gap-1 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] p-1 dark:border-[#262932] dark:bg-[#101115]">
                    <button type="button" data-pe-tab="bg" class="dw-pe-tab h-8 rounded-lg text-[11px] font-semibold transition-colors">Background</button>
                    <button type="button" data-pe-tab="text" class="dw-pe-tab h-8 rounded-lg text-[11px] font-semibold transition-colors">Text</button>
                    <button type="button" data-pe-tab="backdrop" class="dw-pe-tab h-8 rounded-lg text-[11px] font-semibold transition-colors">Backdrop</button>
                    <button type="button" data-pe-tab="logo" class="dw-pe-tab h-8 rounded-lg text-[11px] font-semibold transition-colors">Logo</button>
                  </div>

                  <!-- Background Panel -->
                  <div id="dw-pe-panel-bg" class="space-y-3.5">
                    <div class="space-y-1.5">
                      <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Background style</span>
                      <div class="grid grid-cols-3 gap-1.5">
                        <button type="button" data-pe-bgtype="svg" class="dw-pe-bgtype-btn h-8 rounded-lg border text-xs font-semibold">SVG scene</button>
                        <button type="button" data-pe-bgtype="image" class="dw-pe-bgtype-btn h-8 rounded-lg border text-xs font-semibold">Image</button>
                        <button type="button" data-pe-bgtype="color" class="dw-pe-bgtype-btn h-8 rounded-lg border text-xs font-semibold">Solid color</button>
                      </div>
                    </div>

                    <div id="dw-pe-svg-picker" class="space-y-2 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-2.5 dark:border-[#262932] dark:bg-[#101115]">
                      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        <span>365-day chapter SVG scenes</span>
                        <span id="dw-pe-val-scene" class="text-[#8B3A0E] dark:text-[#FB923C]"></span>
                      </div>
                      <div class="flex items-center gap-1.5">
                        <select id="dw-pe-svg-month" aria-label="Filter artwork by month" class="h-7 flex-1 rounded-lg border border-[#E7DCD4] bg-white px-2 text-[11px] font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7]">
                          <option value="0">All 365 days (Jan–Dec)</option>
                          ${DW.MONTHS.map(function (m, idx) {
                            const selM = (state.svgGalleryMonth || dateParts().currentMonth) === idx + 1;
                            return `<option value="${idx + 1}" ${selM ? 'selected' : ''}>${DW.escapeHtml(m)}</option>`;
                          }).join('')}
                        </select>
                        <button type="button" id="dw-pe-svg-match-day" class="h-7 shrink-0 rounded-lg border border-[#E7DCD4] bg-white px-2 text-[10px] font-semibold text-[#8B3A0E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#FB923C] dark:hover:bg-[#22252D]">
                          Match date
                        </button>
                      </div>
                      <div id="dw-pe-svg-grid" class="grid max-h-[240px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-3"></div>
                    </div>

                    <div class="space-y-2 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115]">
                      <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        <span id="dw-pe-bgcolor-title">Background color / overlay tint</span>
                        <span id="dw-pe-val-bgColor" class="font-mono text-[11px] text-[#8B3A0E] dark:text-[#FB923C]"></span>
                      </div>
                      <div class="grid grid-cols-9 items-center gap-1.5">
                        ${BG_COLOR_SWATCHES.map(function (hex) {
                          return `<button type="button" data-pe-bgswatch="${hex}" aria-label="Color ${hex}" style="background:${hex}" class="dw-pe-bgswatch h-6 w-full rounded-md border border-black/15 dark:border-white/20"></button>`;
                        }).join('')}
                        <label title="Custom background color" class="relative flex h-6 w-full cursor-pointer items-center justify-center overflow-hidden rounded-md border border-[#D9CCC2] bg-white dark:border-[#3A3F4B] dark:bg-[#16181D]">
                          ${DW.icon('palette', 'h-3.5 w-3.5 text-[#542407] dark:text-[#E5E7EB]')}
                          <input type="color" id="dw-pe-in-bgColor" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                        </label>
                      </div>
                      <div id="dw-pe-tint-row" class="space-y-1 pt-1">
                        <div class="flex items-center justify-between text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF]">
                          <span>Color tint opacity over artwork</span>
                          <span id="dw-pe-val-bgTintOpacity" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <input id="dw-pe-in-bgTintOpacity" type="range" min="0" max="0.85" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                      </div>
                    </div>

                    <div id="dw-pe-crop-controls" class="space-y-3">
                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Resize / Zoom</span>
                          <span id="dw-pe-val-bgScale" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <div class="flex items-center gap-2">
                          <button type="button" id="dw-pe-zoom-out" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-sm font-bold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">-</button>
                          <input id="dw-pe-in-bgScale" type="range" min="1" max="2.5" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                          <button type="button" id="dw-pe-zoom-in" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-sm font-bold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">+</button>
                        </div>
                      </div>

                      <div class="grid grid-cols-2 gap-3">
                        <div class="space-y-1">
                          <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                            <span>Crop X</span>
                            <span id="dw-pe-val-bgX" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                          </div>
                          <input id="dw-pe-in-bgX" type="range" min="0" max="100" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                        </div>
                        <div class="space-y-1">
                          <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                            <span>Crop Y</span>
                            <span id="dw-pe-val-bgY" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                          </div>
                          <input id="dw-pe-in-bgY" type="range" min="0" max="100" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                        </div>
                      </div>

                      <div class="flex flex-wrap gap-2">
                        <button type="button" id="dw-pe-bg-center" class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">
                          Center &amp; reset zoom
                        </button>
                      </div>
                    </div>

                    <label class="block space-y-1.5 border-t border-[#F1E7DF] pt-3 dark:border-[#23262F]">
                      <span class="block text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Upload / replace image from device</span>
                      <input
                        type="file"
                        id="dw-pe-file"
                        accept="image/jpeg,image/png,image/webp"
                        class="block w-full cursor-pointer rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 py-1.5 text-xs text-[#23150E] file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#8B3A0E] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:file:bg-[#EA6A2C]"
                      />
                    </label>
                  </div>

                  <!-- Verse Text Panel (Quote, Bible Reference, Caption Badge) -->
                  <div id="dw-pe-panel-text" class="hidden space-y-3">
                    <div class="grid grid-cols-3 gap-1 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] p-1 dark:border-[#262932] dark:bg-[#101115]">
                      <button type="button" data-pe-textsec="quote" class="dw-pe-textsec-btn h-7 rounded-lg text-[11px] font-semibold transition-colors">Verse Text</button>
                      <button type="button" data-pe-textsec="reference" class="dw-pe-textsec-btn h-7 rounded-lg text-[11px] font-semibold transition-colors">Bible Verse Ref</button>
                      <button type="button" data-pe-textsec="badge" class="dw-pe-textsec-btn h-7 rounded-lg text-[11px] font-semibold transition-colors">Caption Badge</button>
                    </div>

                    <!-- Sub-section 1: Verse Quote -->
                    <div id="dw-pe-textsec-quote" class="space-y-3">
                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Verse text size</span>
                          <span id="dw-pe-val-textScale" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <div class="flex items-center gap-2">
                          <button type="button" id="dw-pe-text-smaller" title="Reduce text size" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-sm font-bold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">-</button>
                          <input id="dw-pe-in-textScale" type="range" min="0.65" max="1.65" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                          <button type="button" id="dw-pe-text-larger" title="Increase text size" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-sm font-bold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">+</button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Verse text color</span>
                          <span id="dw-pe-val-textColor" class="font-mono text-[11px] text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <div class="grid grid-cols-8 items-center gap-1.5">
                          <button type="button" id="dw-pe-textcolor-auto" class="h-7 rounded-md border px-1.5 text-[10px] font-bold">Auto</button>
                          ${TEXT_COLOR_SWATCHES.map(function (hex) {
                            return `<button type="button" data-pe-textswatch="${hex}" aria-label="Text color ${hex}" style="background:${hex}" class="dw-pe-textswatch h-7 w-full rounded-md border border-black/15 dark:border-white/25"></button>`;
                          }).join('')}
                          <label title="Custom text color" class="relative flex h-7 w-full cursor-pointer items-center justify-center overflow-hidden rounded-md border border-[#D9CCC2] bg-white dark:border-[#3A3F4B] dark:bg-[#16181D]">
                            ${DW.icon('palette', 'h-3.5 w-3.5 text-[#542407] dark:text-[#E5E7EB]')}
                            <input type="color" id="dw-pe-in-textColor" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                          </label>
                        </div>
                      </div>

                      <div class="grid grid-cols-[1fr_auto] gap-2">
                        <label class="space-y-1">
                          <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Font weight</span>
                          <select id="dw-pe-in-textWeight" class="h-8 w-full rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">
                            <option value="400">Regular (400)</option>
                            <option value="500">Medium (500)</option>
                            <option value="600">SemiBold (600)</option>
                            <option value="700">Bold (700)</option>
                            <option value="800">ExtraBold (800)</option>
                          </select>
                        </label>
                        <div class="space-y-1">
                          <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Style</span>
                          <button type="button" id="dw-pe-in-textItalic" class="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold italic">
                            <span>Italics</span>
                          </button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Font style</span>
                        <div class="grid grid-cols-3 gap-1.5">
                          <button type="button" data-pe-font="ranade" class="dw-pe-font-btn h-8 rounded-lg border text-xs font-semibold">Ranade</button>
                          <button type="button" data-pe-font="serif" class="dw-pe-font-btn h-8 rounded-lg border font-serif text-xs font-semibold">Serif</button>
                          <button type="button" data-pe-font="sans" class="dw-pe-font-btn h-8 rounded-lg border font-sans text-xs font-semibold">Clean Sans</button>
                        </div>
                      </div>

                      <div class="grid grid-cols-2 gap-3">
                        <div class="space-y-1">
                          <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                            <span>Line spacing</span>
                            <span id="dw-pe-val-textLineHeight" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                          </div>
                          <input id="dw-pe-in-textLineHeight" type="range" min="1.2" max="1.9" step="0.04" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                        </div>
                        <div class="space-y-1">
                          <span class="block text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">Text shadow</span>
                          <button type="button" id="dw-pe-in-textShadow" class="h-8 w-full rounded-lg border text-xs font-semibold"></button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Verse alignment</span>
                        <div class="grid grid-cols-3 gap-1.5">
                          <button type="button" data-pe-align="left" class="dw-pe-align-btn h-8 rounded-lg border text-xs font-semibold">Left</button>
                          <button type="button" data-pe-align="center" class="dw-pe-align-btn h-8 rounded-lg border text-xs font-semibold">Center</button>
                          <button type="button" data-pe-align="right" class="dw-pe-align-btn h-8 rounded-lg border text-xs font-semibold">Right</button>
                        </div>
                      </div>
                    </div>

                    <!-- Sub-section 2: Bible Verse Reference -->
                    <div id="dw-pe-textsec-reference" class="hidden space-y-3">
                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Bible reference size</span>
                          <span id="dw-pe-val-refScale" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <div class="flex items-center gap-2">
                          <button type="button" id="dw-pe-ref-smaller" title="Reduce reference size" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-sm font-bold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">-</button>
                          <input id="dw-pe-in-refScale" type="range" min="0.7" max="1.65" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                          <button type="button" id="dw-pe-ref-larger" title="Increase reference size" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-sm font-bold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">+</button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Reference color</span>
                          <span id="dw-pe-val-refColor" class="font-mono text-[11px] text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <div class="grid grid-cols-8 items-center gap-1.5">
                          <button type="button" id="dw-pe-refcolor-auto" class="h-7 rounded-md border px-1.5 text-[10px] font-bold">Auto</button>
                          ${TEXT_COLOR_SWATCHES.map(function (hex) {
                            return `<button type="button" data-pe-refswatch="${hex}" aria-label="Reference color ${hex}" style="background:${hex}" class="dw-pe-refswatch h-7 w-full rounded-md border border-black/15 dark:border-white/25"></button>`;
                          }).join('')}
                          <label title="Custom reference color" class="relative flex h-7 w-full cursor-pointer items-center justify-center overflow-hidden rounded-md border border-[#D9CCC2] bg-white dark:border-[#3A3F4B] dark:bg-[#16181D]">
                            ${DW.icon('palette', 'h-3.5 w-3.5 text-[#542407] dark:text-[#E5E7EB]')}
                            <input type="color" id="dw-pe-in-refColor" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                          </label>
                        </div>
                      </div>

                      <div class="grid grid-cols-[1fr_auto] gap-2">
                        <label class="space-y-1">
                          <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Font weight</span>
                          <select id="dw-pe-in-refWeight" class="h-8 w-full rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">
                            <option value="400">Regular (400)</option>
                            <option value="500">Medium (500)</option>
                            <option value="600">SemiBold (600)</option>
                            <option value="700">Bold (700)</option>
                            <option value="800">ExtraBold (800)</option>
                          </select>
                        </label>
                        <div class="space-y-1">
                          <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Style</span>
                          <button type="button" id="dw-pe-in-refItalic" class="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold italic">
                            <span>Italics</span>
                          </button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Reference font style</span>
                        <div class="grid grid-cols-4 gap-1">
                          <button type="button" data-pe-reffont="inherit" class="dw-pe-reffont-btn h-8 rounded-lg border text-[11px] font-semibold">Match</button>
                          <button type="button" data-pe-reffont="ranade" class="dw-pe-reffont-btn h-8 rounded-lg border text-[11px] font-semibold">Ranade</button>
                          <button type="button" data-pe-reffont="serif" class="dw-pe-reffont-btn h-8 rounded-lg border font-serif text-[11px] font-semibold">Serif</button>
                          <button type="button" data-pe-reffont="sans" class="dw-pe-reffont-btn h-8 rounded-lg border font-sans text-[11px] font-semibold">Sans</button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Reference alignment</span>
                        <div class="grid grid-cols-4 gap-1">
                          <button type="button" data-pe-refalign="inherit" class="dw-pe-refalign-btn h-8 rounded-lg border text-[11px] font-semibold">Match</button>
                          <button type="button" data-pe-refalign="left" class="dw-pe-refalign-btn h-8 rounded-lg border text-[11px] font-semibold">Left</button>
                          <button type="button" data-pe-refalign="center" class="dw-pe-refalign-btn h-8 rounded-lg border text-[11px] font-semibold">Center</button>
                          <button type="button" data-pe-refalign="right" class="dw-pe-refalign-btn h-8 rounded-lg border text-[11px] font-semibold">Right</button>
                        </div>
                      </div>

                      <div class="space-y-3 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115]">
                        <span class="block text-xs font-bold text-[#542407] dark:text-[#FB923C]">Reference shape / box</span>

                        <div class="space-y-1.5">
                          <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                            <span>Shape color</span>
                            <span id="dw-pe-val-refBgColor" class="font-mono text-[11px] text-[#8B3A0E] dark:text-[#FB923C]"></span>
                          </div>
                          <div class="grid grid-cols-8 items-center gap-1.5">
                            <button type="button" id="dw-pe-refbgcolor-auto" class="h-7 rounded-md border px-1.5 text-[10px] font-bold">Auto</button>
                            ${CARD_COLOR_SWATCHES.map(function (hex) {
                              return `<button type="button" data-pe-refbgswatch="${hex}" aria-label="Reference shape color ${hex}" style="background:${hex}" class="dw-pe-refbgswatch h-7 w-full rounded-md border border-black/15 dark:border-white/25"></button>`;
                            }).join('')}
                            <label title="Custom shape color" class="relative flex h-7 w-full cursor-pointer items-center justify-center overflow-hidden rounded-md border border-[#D9CCC2] bg-white dark:border-[#3A3F4B] dark:bg-[#16181D]">
                              ${DW.icon('palette', 'h-3.5 w-3.5 text-[#542407] dark:text-[#E5E7EB]')}
                              <input type="color" id="dw-pe-in-refBgColor" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                            </label>
                          </div>
                        </div>

                        <div class="space-y-1">
                          <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                            <span>Shape opacity / blend</span>
                            <div class="flex items-center gap-1.5">
                              <button type="button" id="dw-pe-refbgopacity-auto" class="h-5 rounded border px-1.5 text-[10px] font-bold">Auto</button>
                              <span id="dw-pe-val-refBgOpacity" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]"></span>
                            </div>
                          </div>
                          <input id="dw-pe-in-refBgOpacity" type="range" min="0" max="1" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                        </div>

                        <div class="grid grid-cols-2 gap-3">
                          <div class="space-y-1">
                            <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                              <span>Box size</span>
                              <span id="dw-pe-val-refBgPad" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                            </div>
                            <input id="dw-pe-in-refBgPad" type="range" min="0.4" max="2.2" step="0.05" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                          </div>
                          <div class="space-y-1">
                            <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                              <span>Corner shape</span>
                              <span id="dw-pe-val-refBgRadius" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                            </div>
                            <input id="dw-pe-in-refBgRadius" type="range" min="0" max="30" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                          </div>
                        </div>

                        <div class="grid grid-cols-3 gap-1.5">
                          <button type="button" data-pe-refradius="0" class="dw-pe-refradius-btn h-7 rounded-lg border text-[11px] font-semibold">Rectangle</button>
                          <button type="button" data-pe-refradius="10" class="dw-pe-refradius-btn h-7 rounded-lg border text-[11px] font-semibold">Rounded</button>
                          <button type="button" data-pe-refradius="999" class="dw-pe-refradius-btn h-7 rounded-lg border text-[11px] font-semibold">Pill</button>
                        </div>

                        <div class="space-y-1.5 border-t border-[#E7DCD4] pt-2.5 dark:border-[#262932]">
                          <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Border / outline line</span>
                          <div class="grid grid-cols-4 gap-1">
                            <button type="button" data-pe-refborder="none" class="dw-pe-refborder-btn h-7 rounded-lg border text-[11px] font-semibold">None</button>
                            <button type="button" data-pe-refborder="solid" class="dw-pe-refborder-btn h-7 rounded-lg border text-[11px] font-semibold">Solid</button>
                            <button type="button" data-pe-refborder="dashed" class="dw-pe-refborder-btn h-7 rounded-lg border text-[11px] font-semibold">Dashed</button>
                            <button type="button" data-pe-refborder="dotted" class="dw-pe-refborder-btn h-7 rounded-lg border text-[11px] font-semibold">Dotted</button>
                          </div>

                          <div id="dw-pe-refborder-details" class="hidden space-y-2 pt-1">
                            <div class="space-y-1">
                              <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                                <span>Line thickness</span>
                                <span id="dw-pe-val-refBgBorderWidth" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                              </div>
                              <input id="dw-pe-in-refBgBorderWidth" type="range" min="0.5" max="4" step="0.5" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                            </div>
                            <div class="space-y-1">
                              <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                                <span>Line color</span>
                                <span id="dw-pe-val-refBgBorderColor" class="font-mono text-[10px] text-[#8B3A0E] dark:text-[#FB923C]"></span>
                              </div>
                              <div class="grid grid-cols-8 items-center gap-1.5">
                                <button type="button" id="dw-pe-refbordercolor-auto" class="h-7 rounded-md border px-1.5 text-[10px] font-bold">Auto</button>
                                ${TEXT_COLOR_SWATCHES.map(function (hex) {
                                  return `<button type="button" data-pe-refborderswatch="${hex}" aria-label="Border color ${hex}" style="background:${hex}" class="dw-pe-refborderswatch h-7 w-full rounded-md border border-black/15 dark:border-white/25"></button>`;
                                }).join('')}
                                <label title="Custom border color" class="relative flex h-7 w-full cursor-pointer items-center justify-center overflow-hidden rounded-md border border-[#D9CCC2] bg-white dark:border-[#3A3F4B] dark:bg-[#16181D]">
                                  ${DW.icon('palette', 'h-3.5 w-3.5 text-[#542407] dark:text-[#E5E7EB]')}
                                  <input type="color" id="dw-pe-in-refBgBorderColor" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                                </label>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <!-- Sub-section 3: Caption Badge -->
                    <div id="dw-pe-textsec-badge" class="hidden space-y-3">
                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between gap-2">
                          <label for="dw-pe-in-posterLabel" class="text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Caption badge text</label>
                          <span id="dw-pe-val-labelCase" class="text-[10px] font-semibold text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <input
                          id="dw-pe-in-posterLabel"
                          type="text"
                          maxlength="48"
                          placeholder="Type uppercase, lowercase, or leave blank"
                          class="h-8 w-full rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280]"
                        />
                        <div class="flex items-center justify-between gap-1.5">
                          <span class="text-[10px] text-[#756358] dark:text-[#9CA3AF]">Preserves capital &amp; small letters as typed:</span>
                          <div class="inline-flex items-center gap-1">
                            <button type="button" data-pe-labelcase="lower" title="Convert to lowercase" class="h-6 rounded-md border border-[#E7DCD4] bg-white px-2 text-[10px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">aa</button>
                            <button type="button" data-pe-labelcase="title" title="Convert to Title Case" class="h-6 rounded-md border border-[#E7DCD4] bg-white px-2 text-[10px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Aa</button>
                            <button type="button" data-pe-labelcase="upper" title="Convert to UPPERCASE" class="h-6 rounded-md border border-[#E7DCD4] bg-white px-2 text-[10px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">AA</button>
                          </div>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Badge size</span>
                          <span id="dw-pe-val-labelScale" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <div class="flex items-center gap-2">
                          <button type="button" id="dw-pe-label-smaller" title="Reduce badge size" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-sm font-bold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">-</button>
                          <input id="dw-pe-in-labelScale" type="range" min="0.7" max="1.65" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                          <button type="button" id="dw-pe-label-larger" title="Increase badge size" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7DCD4] bg-white text-sm font-bold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">+</button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Badge color</span>
                          <span id="dw-pe-val-labelColor" class="font-mono text-[11px] text-[#8B3A0E] dark:text-[#FB923C]"></span>
                        </div>
                        <div class="grid grid-cols-8 items-center gap-1.5">
                          <button type="button" id="dw-pe-labelcolor-auto" class="h-7 rounded-md border px-1.5 text-[10px] font-bold">Auto</button>
                          ${TEXT_COLOR_SWATCHES.map(function (hex) {
                            return `<button type="button" data-pe-labelswatch="${hex}" aria-label="Badge color ${hex}" style="background:${hex}" class="dw-pe-labelswatch h-7 w-full rounded-md border border-black/15 dark:border-white/25"></button>`;
                          }).join('')}
                          <label title="Custom badge color" class="relative flex h-7 w-full cursor-pointer items-center justify-center overflow-hidden rounded-md border border-[#D9CCC2] bg-white dark:border-[#3A3F4B] dark:bg-[#16181D]">
                            ${DW.icon('palette', 'h-3.5 w-3.5 text-[#542407] dark:text-[#E5E7EB]')}
                            <input type="color" id="dw-pe-in-labelColor" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                          </label>
                        </div>
                      </div>

                      <div class="grid grid-cols-[1fr_auto] gap-2">
                        <label class="space-y-1">
                          <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Font weight</span>
                          <select id="dw-pe-in-labelWeight" class="h-8 w-full rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">
                            <option value="400">Regular (400)</option>
                            <option value="500">Medium (500)</option>
                            <option value="600">SemiBold (600)</option>
                            <option value="700">Bold (700)</option>
                            <option value="800">ExtraBold (800)</option>
                          </select>
                        </label>
                        <div class="space-y-1">
                          <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Style</span>
                          <button type="button" id="dw-pe-in-labelItalic" class="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold italic">
                            <span>Italics</span>
                          </button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Badge font style</span>
                        <div class="grid grid-cols-4 gap-1">
                          <button type="button" data-pe-labelfont="inherit" class="dw-pe-labelfont-btn h-8 rounded-lg border text-[11px] font-semibold">Match</button>
                          <button type="button" data-pe-labelfont="ranade" class="dw-pe-labelfont-btn h-8 rounded-lg border text-[11px] font-semibold">Ranade</button>
                          <button type="button" data-pe-labelfont="serif" class="dw-pe-labelfont-btn h-8 rounded-lg border font-serif text-[11px] font-semibold">Serif</button>
                          <button type="button" data-pe-labelfont="sans" class="dw-pe-labelfont-btn h-8 rounded-lg border font-sans text-[11px] font-semibold">Sans</button>
                        </div>
                      </div>

                      <div class="space-y-1.5">
                        <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Badge alignment</span>
                        <div class="grid grid-cols-4 gap-1">
                          <button type="button" data-pe-labelalign="inherit" class="dw-pe-labelalign-btn h-8 rounded-lg border text-[11px] font-semibold">Match</button>
                          <button type="button" data-pe-labelalign="left" class="dw-pe-labelalign-btn h-8 rounded-lg border text-[11px] font-semibold">Left</button>
                          <button type="button" data-pe-labelalign="center" class="dw-pe-labelalign-btn h-8 rounded-lg border text-[11px] font-semibold">Center</button>
                          <button type="button" data-pe-labelalign="right" class="dw-pe-labelalign-btn h-8 rounded-lg border text-[11px] font-semibold">Right</button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Backdrop Panel -->
                  <div id="dw-pe-panel-backdrop" class="hidden space-y-3.5">
                    <div class="space-y-1.5">
                      <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Backdrop theme (Dark / Light)</span>
                      <div class="grid grid-cols-5 gap-1">
                        <button type="button" data-pe-theme="auto" class="dw-pe-theme-btn h-8 rounded-lg border text-[11px] font-semibold">Auto</button>
                        <button type="button" data-pe-theme="dark" class="dw-pe-theme-btn h-8 rounded-lg border text-[11px] font-semibold">Dark</button>
                        <button type="button" data-pe-theme="light" class="dw-pe-theme-btn h-8 rounded-lg border text-[11px] font-semibold">Light</button>
                        <button type="button" data-pe-theme="custom" class="dw-pe-theme-btn h-8 rounded-lg border text-[11px] font-semibold">Custom</button>
                        <button type="button" data-pe-theme="none" class="dw-pe-theme-btn h-8 rounded-lg border text-[11px] font-semibold">None</button>
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        <span>Backdrop color</span>
                        <span id="dw-pe-val-cardColor" class="font-mono text-[11px] text-[#8B3A0E] dark:text-[#FB923C]"></span>
                      </div>
                      <div class="grid grid-cols-7 items-center gap-1.5">
                        ${CARD_COLOR_SWATCHES.map(function (hex) {
                          return `<button type="button" data-pe-cardswatch="${hex}" aria-label="Backdrop color ${hex}" style="background:${hex}" class="dw-pe-cardswatch h-7 w-full rounded-md border border-black/15 dark:border-white/25"></button>`;
                        }).join('')}
                        <label title="Custom backdrop color" class="relative flex h-7 w-full cursor-pointer items-center justify-center overflow-hidden rounded-md border border-[#D9CCC2] bg-white dark:border-[#3A3F4B] dark:bg-[#16181D]">
                          ${DW.icon('palette', 'h-3.5 w-3.5 text-[#542407] dark:text-[#E5E7EB]')}
                          <input type="color" id="dw-pe-in-cardColor" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                        </label>
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        <span>Backdrop opacity</span>
                        <span id="dw-pe-val-cardOpacity" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]"></span>
                      </div>
                      <input id="dw-pe-in-cardOpacity" type="range" min="0" max="1" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                    </div>

                    <div class="grid grid-cols-2 gap-3">
                      <div class="space-y-1">
                        <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Width</span>
                          <span id="dw-pe-val-cardWidth" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                        </div>
                        <input id="dw-pe-in-cardWidth" type="range" min="56" max="94" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                      </div>
                      <div class="space-y-1">
                        <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Corner radius</span>
                          <span id="dw-pe-val-cardRadius" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                        </div>
                        <input id="dw-pe-in-cardRadius" type="range" min="0" max="36" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Backdrop alignment &amp; position (or drag directly)</span>
                      <div class="grid grid-cols-3 gap-1.5">
                        <button type="button" data-pe-card-h="left" class="dw-pe-card-h h-7 rounded-lg border border-[#E7DCD4] bg-white text-[11px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Snap Left</button>
                        <button type="button" data-pe-card-h="center" class="dw-pe-card-h h-7 rounded-lg border border-[#E7DCD4] bg-white text-[11px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Center X</button>
                        <button type="button" data-pe-card-h="right" class="dw-pe-card-h h-7 rounded-lg border border-[#E7DCD4] bg-white text-[11px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Snap Right</button>
                      </div>
                      <div class="grid grid-cols-3 gap-1.5">
                        <button type="button" data-pe-text-preset="top" class="dw-pe-preset h-7 rounded-lg border border-[#E7DCD4] bg-white text-[11px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Top</button>
                        <button type="button" data-pe-text-preset="middle" class="dw-pe-preset h-7 rounded-lg border border-[#E7DCD4] bg-white text-[11px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Middle</button>
                        <button type="button" data-pe-text-preset="bottom" class="dw-pe-preset h-7 rounded-lg border border-[#E7DCD4] bg-white text-[11px] font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Bottom</button>
                      </div>
                    </div>

                    <div class="grid grid-cols-2 gap-3">
                      <div class="space-y-1">
                        <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Horizontal X</span>
                          <span id="dw-pe-val-textX" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                        </div>
                        <input id="dw-pe-in-textX" type="range" min="15" max="85" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                      </div>
                      <div class="space-y-1">
                        <div class="flex items-center justify-between text-[11px] font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          <span>Vertical Y</span>
                          <span id="dw-pe-val-textY" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                        </div>
                        <input id="dw-pe-in-textY" type="range" min="16" max="86" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                      </div>
                    </div>
                  </div>

                  <!-- Logo Panel -->
                  <div id="dw-pe-panel-logo" class="hidden space-y-4">
                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        <span>Logo size</span>
                        <span id="dw-pe-val-logoScale" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]"></span>
                      </div>
                      <input id="dw-pe-in-logoScale" type="range" min="0.65" max="1.6" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                    </div>

                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        <span>Horizontal placement</span>
                        <span id="dw-pe-val-logoX" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                      </div>
                      <input id="dw-pe-in-logoX" type="range" min="10" max="90" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                    </div>

                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        <span>Vertical placement</span>
                        <span id="dw-pe-val-logoY" class="tabular-nums text-[#756358] dark:text-[#9CA3AF]"></span>
                      </div>
                      <input id="dw-pe-in-logoY" type="range" min="5" max="92" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                    </div>

                    <div class="space-y-1.5">
                      <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Quick position</span>
                      <div class="grid grid-cols-3 gap-1.5">
                        <button type="button" data-pe-logo-preset="top" class="dw-pe-logo-preset h-8 rounded-lg border border-[#E7DCD4] bg-white text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Top center</button>
                        <button type="button" data-pe-logo-preset="top-left" class="dw-pe-logo-preset h-8 rounded-lg border border-[#E7DCD4] bg-white text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Top left</button>
                        <button type="button" data-pe-logo-preset="bottom" class="dw-pe-logo-preset h-8 rounded-lg border border-[#E7DCD4] bg-white text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">Bottom</button>
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <span class="block text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">Logo color</span>
                      <div class="grid grid-cols-3 gap-1.5">
                        <button type="button" data-pe-tone="auto" class="dw-pe-tone-btn h-8 rounded-lg border text-xs font-semibold">Auto contrast</button>
                        <button type="button" data-pe-tone="light" class="dw-pe-tone-btn h-8 rounded-lg border text-xs font-semibold">White</button>
                        <button type="button" data-pe-tone="dark" class="dw-pe-tone-btn h-8 rounded-lg border text-xs font-semibold">Dark</button>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1E7DF] pt-3 dark:border-[#23262F]">
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      id="dw-pe-reset"
                      class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#756358] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]"
                    >
                      ${DW.icon('rotate-ccw', 'h-3.5 w-3.5')}
                      <span id="dw-pe-reset-label">Reset mode</span>
                    </button>
                    <button
                      type="button"
                      id="dw-pe-copy-mode"
                      title="Copy these settings to the other appearance mode"
                      class="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#FB923C]"
                    >
                      <span id="dw-pe-copy-label">Copy to Light</span>
                    </button>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      id="dw-pe-cancel"
                      class="inline-flex h-9 items-center rounded-xl border border-[#E7DCD4] bg-white px-4 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      id="dw-pe-apply"
                      class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                    >
                      ${DW.icon('check', 'h-3.5 w-3.5')}
                      <span>Apply poster</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;

        modalRoot.innerHTML = '';
        modalRoot.appendChild(overlay);
        DW.renderIcons();

        const stageShell = overlay.querySelector('#dw-pe-stage-shell');
        const stage = overlay.querySelector('#dw-pe-stage');
        const bgImg = overlay.querySelector('#dw-pe-bg-img');
        const bgTint = overlay.querySelector('#dw-pe-bg-tint');
        const logoWrap = overlay.querySelector('#dw-pe-logo');
        const logoImg = overlay.querySelector('#dw-pe-logo-img');
        const textWrap = overlay.querySelector('#dw-pe-text');
        const quoteEl = overlay.querySelector('#dw-pe-quote');
        const refEl = overlay.querySelector('#dw-pe-ref');
        const labelEl = overlay.querySelector('#dw-pe-label');
        const emptyEl = overlay.querySelector('#dw-pe-empty');

        function currentModalBgSrc() {
          const m = activeDraft();
          if (draftBgType === 'svg' && m.scene) {
            const parts = dateParts();
            const dayNum = Number(m.dayNumber || (parts.planDetails && parts.planDetails.dayNumber) || 0);
            return getSvgSceneDataUrl(m.scene, 480, 600, dayNum, parts.currentMonth);
          }
          if (draftBgType === 'image') {
            return m.previewUrl || m.imageUrl || '';
          }
          return '';
        }

        function renderModalSvgGrid() {
          const grid = overlay.querySelector('#dw-pe-svg-grid');
          const monthSel = overlay.querySelector('#dw-pe-svg-month');
          if (!grid) return;
          const filterMonth = monthSel ? Number(monthSel.value || 0) : 0;
          const catalog = getYearSvgCatalog();
          const items = filterMonth > 0
            ? catalog.filter(function (item) { return item.month === filterMonth; })
            : catalog;
          const curDraftMode = activeDraft();
          grid.innerHTML = items.map(function (entry) {
            const thumb = getSvgSceneDataUrl(entry.scene, 120, 150, entry.day, entry.month);
            const selected = Boolean(
              curDraftMode.scene === entry.scene &&
              (curDraftMode.dayNumber > 0 ? curDraftMode.dayNumber === entry.day : true)
            );
            const titleText = `${entry.ref} · ${getSceneLabel(entry.scene)}`;
            return `
              <button
                type="button"
                data-pe-scene="${DW.escapeHtml(entry.scene)}"
                data-pe-day="${entry.day}"
                data-pe-ref="${DW.escapeHtml(entry.ref)}"
                data-pe-datelabel="${DW.escapeHtml(entry.dateLabel)}"
                title="${DW.escapeHtml(`${titleText} (${entry.dateLabel})`)}"
                class="dw-pe-svg-opt group relative overflow-hidden rounded-lg border text-left transition-all ${
                  selected
                    ? 'border-[#8B3A0E] bg-[#FDF0E8] text-[#8B3A0E] ring-2 ring-[#8B3A0E]/40 dark:border-[#FB923C] dark:bg-[#EA6A2C]/20 dark:text-[#FB923C] dark:ring-[#FB923C]/50'
                    : 'border-[#E7DCD4] bg-white text-[#23150E] hover:border-[#C8B8AC] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#E5E7EB]'
                }"
              >
                <img src="${thumb}" alt="${DW.escapeHtml(titleText)}" loading="lazy" class="aspect-[4/5] w-full object-cover" />
                <div class="px-1.5 py-1">
                  <span class="block truncate text-[10px] font-bold">${DW.escapeHtml(titleText)}</span>
                  <span class="block truncate text-[9px] font-medium opacity-75">${DW.escapeHtml(entry.dateLabel)}</span>
                </div>
              </button>
            `;
          }).join('');
        }

        renderModalSvgGrid();

        function syncEditorUi() {
          saveDraftVarsToMode();
          const curDraftMode = activeDraft();
          applyPosterStageStyles(
            {
              stage: stage,
              bgImg: bgImg,
              bgTint: bgTint,
              empty: emptyEl,
              logoWrap: logoWrap,
              logoImg: logoImg,
              textWrap: textWrap,
              quote: quoteEl,
              ref: refEl,
              label: labelEl,
              baseQuotePx: 14,
              baseRefPx: 10.5,
              baseLabelPx: 9,
            },
            draft,
            currentModalBgSrc(),
            draftBgType,
            draftBgColor,
            draftAppearance
          );

          if (stageShell) {
            stageShell.style.backgroundColor = draftAppearance === 'dark' ? '#101115' : '#FAF6F3';
          }
          const subEl = overlay.querySelector('#dw-pe-mode-subtitle');
          if (subEl) {
            subEl.textContent = draftAppearance === 'dark'
              ? 'Editing Dark mode poster — changes here apply to the Dark mode Bible verse picture.'
              : 'Editing Light mode poster — changes here apply to the Light mode Bible verse picture.';
          }
          const resetLbl = overlay.querySelector('#dw-pe-reset-label');
          if (resetLbl) {
            resetLbl.textContent = draftAppearance === 'dark' ? 'Reset Dark' : 'Reset Light';
          }
          const copyLbl = overlay.querySelector('#dw-pe-copy-label');
          if (copyLbl) {
            copyLbl.textContent = draftAppearance === 'dark' ? 'Copy to Light' : 'Copy to Dark';
          }

          if (logoWrap) {
            logoWrap.classList.toggle('ring-2', activeTab === 'logo');
            logoWrap.classList.toggle('ring-[#FB923C]', activeTab === 'logo');
            logoWrap.classList.toggle('bg-black/25', activeTab === 'logo');
          }
          if (textWrap) {
            const textHighlight = activeTab === 'text' || activeTab === 'backdrop';
            textWrap.classList.toggle('ring-2', textHighlight);
            textWrap.classList.toggle('ring-[#FB923C]', textHighlight);
          }

          overlay.querySelectorAll('.dw-pe-mode-btn').forEach(function (btn) {
            const active = btn.getAttribute('data-pe-mode') === draftAppearance;
            btn.className = `dw-pe-mode-btn inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
              active
                ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
            }`;
          });

          overlay.querySelectorAll('.dw-pe-tab').forEach(function (btn) {
            const tab = btn.getAttribute('data-pe-tab');
            const isAct = tab === activeTab;
            btn.className = `dw-pe-tab h-8 rounded-lg text-[11px] font-semibold transition-colors ${
              isAct
                ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
            }`;
          });

          ['bg', 'text', 'backdrop', 'logo'].forEach(function (t) {
            const panel = overlay.querySelector(`#dw-pe-panel-${t}`);
            if (panel) panel.classList.toggle('hidden', t !== activeTab);
          });

          const setVal = function (id, value, suffix) {
            const input = overlay.querySelector(`#dw-pe-in-${id}`);
            const label = overlay.querySelector(`#dw-pe-val-${id}`);
            if (input && document.activeElement !== input) input.value = String(value);
            if (label) label.textContent = suffix;
          };

          setVal('bgScale', draft.bgScale, `${Math.round(draft.bgScale * 100)}%`);
          setVal('bgX', draft.bgX, `${Math.round(draft.bgX)}%`);
          setVal('bgY', draft.bgY, `${Math.round(draft.bgY)}%`);
          setVal('bgTintOpacity', draft.bgTintOpacity, `${Math.round(draft.bgTintOpacity * 100)}%`);
          setVal('textScale', draft.textScale, `${Math.round(draft.textScale * 100)}%`);
          setVal('textLineHeight', draft.textLineHeight, draft.textLineHeight.toFixed(2));
          setVal('refScale', draft.refScale, `${Math.round(draft.refScale * 100)}%`);
          setVal('refBgPad', draft.refBgPad, `${Math.round(draft.refBgPad * 100)}%`);
          setVal('refBgRadius', draft.refBgRadius >= 30 ? 30 : draft.refBgRadius, draft.refBgRadius >= 30 ? 'Pill' : `${Math.round(draft.refBgRadius)}px`);
          setVal('refBgOpacity', draft.refBgOpacity >= 0 ? draft.refBgOpacity : 0.14, draft.refBgOpacity >= 0 ? `${Math.round(draft.refBgOpacity * 100)}%` : 'Auto');
          setVal('refBgBorderWidth', draft.refBgBorderWidth, `${draft.refBgBorderWidth}px`);
          setVal('labelScale', draft.labelScale, `${Math.round(draft.labelScale * 100)}%`);
          setVal('textX', draft.textX, `${Math.round(draft.textX)}%`);
          setVal('textY', draft.textY, `${Math.round(draft.textY)}%`);

          overlay.querySelectorAll('.dw-pe-textsec-btn').forEach(function (btn) {
            const active = btn.getAttribute('data-pe-textsec') === activeTextSection;
            btn.className = `dw-pe-textsec-btn h-7 rounded-lg text-[11px] font-semibold transition-colors ${
              active
                ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
            }`;
          });
          ['quote', 'reference', 'badge'].forEach(function (sec) {
            const secEl = overlay.querySelector(`#dw-pe-textsec-${sec}`);
            if (secEl) secEl.classList.toggle('hidden', sec !== activeTextSection);
          });
          setVal('cardOpacity', draft.cardOpacity, `${Math.round(draft.cardOpacity * 100)}%`);
          setVal('cardWidth', draft.cardWidth, `${Math.round(draft.cardWidth)}%`);
          setVal('cardRadius', draft.cardRadius, `${Math.round(draft.cardRadius)}px`);
          setVal('logoScale', draft.logoScale, `${Math.round(draft.logoScale * 100)}%`);
          setVal('logoX', draft.logoX, `${Math.round(draft.logoX)}%`);
          setVal('logoY', draft.logoY, `${Math.round(draft.logoY)}%`);

          const bgColorTitle = overlay.querySelector('#dw-pe-bgcolor-title');
          if (bgColorTitle) {
            bgColorTitle.textContent = draftBgType === 'color' ? 'Solid background color' : 'Background tint color';
          }
          const tintRow = overlay.querySelector('#dw-pe-tint-row');
          if (tintRow) tintRow.classList.toggle('hidden', draftBgType === 'color');
          const cropControls = overlay.querySelector('#dw-pe-crop-controls');
          if (cropControls) cropControls.classList.toggle('hidden', draftBgType === 'color');

          const bgColorIn = overlay.querySelector('#dw-pe-in-bgColor');
          const bgColorVal = overlay.querySelector('#dw-pe-val-bgColor');
          if (bgColorIn) bgColorIn.value = draftBgColor;
          if (bgColorVal) bgColorVal.textContent = draftBgColor.toUpperCase();

          const svgPicker = overlay.querySelector('#dw-pe-svg-picker');
          if (svgPicker) svgPicker.classList.toggle('hidden', draftBgType !== 'svg');
          const sceneValEl = overlay.querySelector('#dw-pe-val-scene');
          if (sceneValEl) {
            if (curDraftMode.scene) {
              const entry = getCatalogEntryForDay(curDraftMode.dayNumber);
              sceneValEl.textContent = entry
                ? `${entry.ref} · ${getSceneLabel(curDraftMode.scene)} (${entry.dateLabel})`
                : getSceneLabel(curDraftMode.scene);
            } else {
              sceneValEl.textContent = 'None selected';
            }
          }
          overlay.querySelectorAll('.dw-pe-svg-opt').forEach(function (btn) {
            const sc = btn.getAttribute('data-pe-scene');
            const optDay = Number(btn.getAttribute('data-pe-day') || 0);
            const curDay = Number(curDraftMode.dayNumber || 0);
            const selected = Boolean(sc && sc === curDraftMode.scene && (curDay > 0 ? optDay === curDay : true));
            btn.className = `dw-pe-svg-opt group relative overflow-hidden rounded-lg border text-left transition-all ${
              selected
                ? 'border-[#8B3A0E] bg-[#FDF0E8] text-[#8B3A0E] ring-2 ring-[#8B3A0E]/40 dark:border-[#FB923C] dark:bg-[#EA6A2C]/20 dark:text-[#FB923C] dark:ring-[#FB923C]/50'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:border-[#C8B8AC] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#E5E7EB]'
            }`;
          });

          overlay.querySelectorAll('.dw-pe-bgtype-btn').forEach(function (btn) {
            const active = btn.getAttribute('data-pe-bgtype') === draftBgType;
            btn.className = `dw-pe-bgtype-btn h-8 rounded-lg border text-xs font-semibold ${
              active
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          });

          overlay.querySelectorAll('.dw-pe-bgswatch').forEach(function (btn) {
            const selected = normalizeHexColor(btn.getAttribute('data-pe-bgswatch'), '') === draftBgColor;
            btn.className = `dw-pe-bgswatch h-6 w-full rounded-md border transition-transform hover:scale-105 ${
              selected
                ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/50 dark:border-[#FB923C] dark:ring-[#FB923C]/60'
                : 'border-black/15 dark:border-white/20'
            }`;
          });

          const textColorAuto = overlay.querySelector('#dw-pe-textcolor-auto');
          const textColorIn = overlay.querySelector('#dw-pe-in-textColor');
          const textColorVal = overlay.querySelector('#dw-pe-val-textColor');
          if (textColorAuto) {
            const isAuto = draft.textColor === 'auto';
            textColorAuto.className = `h-7 rounded-md border px-1.5 text-[10px] font-bold ${
              isAuto
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          }
          if (textColorIn) textColorIn.value = draft.textColor === 'auto' ? '#fffaf4' : draft.textColor;
          if (textColorVal) textColorVal.textContent = draft.textColor === 'auto' ? 'Auto contrast' : draft.textColor.toUpperCase();

          overlay.querySelectorAll('.dw-pe-textswatch').forEach(function (btn) {
            const selected = normalizeHexColor(btn.getAttribute('data-pe-textswatch'), '') === draft.textColor;
            btn.className = `dw-pe-textswatch h-7 w-full rounded-md border transition-transform hover:scale-105 ${
              selected
                ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/50 dark:border-[#FB923C] dark:ring-[#FB923C]/60'
                : 'border-black/15 dark:border-white/25'
            }`;
          });

          const weightSel = overlay.querySelector('#dw-pe-in-textWeight');
          if (weightSel) weightSel.value = draft.textWeight;

          const italicBtn = overlay.querySelector('#dw-pe-in-textItalic');
          if (italicBtn) {
            italicBtn.setAttribute('aria-pressed', draft.textItalic ? 'true' : 'false');
            italicBtn.className = `inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold italic ${
              draft.textItalic
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          }

          overlay.querySelectorAll('.dw-pe-font-btn').forEach(function (btn) {
            const active = btn.getAttribute('data-pe-font') === draft.textFont;
            const fontExtra = btn.getAttribute('data-pe-font') === 'serif' ? 'font-serif ' : btn.getAttribute('data-pe-font') === 'sans' ? 'font-sans ' : '';
            btn.className = `dw-pe-font-btn ${fontExtra}h-8 rounded-lg border text-xs font-semibold ${
              active
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          });

          const shadowBtn = overlay.querySelector('#dw-pe-in-textShadow');
          if (shadowBtn) {
            shadowBtn.textContent = draft.textShadow ? 'Shadow: On' : 'Shadow: Off';
            shadowBtn.className = `h-8 w-full rounded-lg border text-xs font-semibold ${
              draft.textShadow
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          }

          const labelIn = overlay.querySelector('#dw-pe-in-posterLabel');
          if (labelIn && document.activeElement !== labelIn) labelIn.value = draft.posterLabel;
          const labelCaseEl = overlay.querySelector('#dw-pe-val-labelCase');
          if (labelCaseEl) labelCaseEl.textContent = detectTextCaseMode(draft.posterLabel);

          overlay.querySelectorAll('.dw-pe-align-btn').forEach(function (btn) {
            const active = btn.getAttribute('data-pe-align') === draft.textAlign;
            btn.className = `dw-pe-align-btn h-8 rounded-lg border text-xs font-semibold ${
              active
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          });

          const syncSubElementStyleControls = function (prefix, colorKey, weightKey, italicKey, fontKey, alignKey, fallbackColor) {
            const autoBtn = overlay.querySelector(`#dw-pe-${prefix}color-auto`);
            const colorIn = overlay.querySelector(`#dw-pe-in-${colorKey}`);
            const colorVal = overlay.querySelector(`#dw-pe-val-${colorKey}`);
            const col = draft[colorKey];
            if (autoBtn) {
              const isAuto = col === 'auto';
              autoBtn.className = `h-7 rounded-md border px-1.5 text-[10px] font-bold ${
                isAuto
                  ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                  : 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
              }`;
            }
            if (colorIn) colorIn.value = col === 'auto' ? fallbackColor : col;
            if (colorVal) colorVal.textContent = col === 'auto' ? 'Auto contrast' : col.toUpperCase();

            overlay.querySelectorAll(`.dw-pe-${prefix}swatch`).forEach(function (btn) {
              const sw = normalizeHexColor(btn.getAttribute(`data-pe-${prefix}swatch`), '');
              const sel = sw === col;
              btn.className = `dw-pe-${prefix}swatch h-7 w-full rounded-md border transition-transform hover:scale-105 ${
                sel
                  ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/50 dark:border-[#FB923C] dark:ring-[#FB923C]/60'
                  : 'border-black/15 dark:border-white/25'
              }`;
            });

            const wSel = overlay.querySelector(`#dw-pe-in-${weightKey}`);
            if (wSel) wSel.value = draft[weightKey];

            const itBtn = overlay.querySelector(`#dw-pe-in-${italicKey}`);
            if (itBtn) {
              itBtn.setAttribute('aria-pressed', draft[italicKey] ? 'true' : 'false');
              itBtn.className = `inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold italic ${
                draft[italicKey]
                  ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                  : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
              }`;
            }

            overlay.querySelectorAll(`.dw-pe-${prefix}font-btn`).forEach(function (btn) {
              const f = btn.getAttribute(`data-pe-${prefix}font`);
              const active = f === draft[fontKey];
              const fontExtra = f === 'serif' ? 'font-serif ' : f === 'sans' ? 'font-sans ' : '';
              btn.className = `dw-pe-${prefix}font-btn ${fontExtra}h-8 rounded-lg border text-[11px] font-semibold ${
                active
                  ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                  : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
              }`;
            });

            overlay.querySelectorAll(`.dw-pe-${prefix}align-btn`).forEach(function (btn) {
              const active = btn.getAttribute(`data-pe-${prefix}align`) === draft[alignKey];
              btn.className = `dw-pe-${prefix}align-btn h-8 rounded-lg border text-[11px] font-semibold ${
                active
                  ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                  : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
              }`;
            });
          };

          syncSubElementStyleControls('ref', 'refColor', 'refWeight', 'refItalic', 'refFont', 'refAlign', '#f6e8d8');
          syncSubElementStyleControls('label', 'labelColor', 'labelWeight', 'labelItalic', 'labelFont', 'labelAlign', '#fffaf4');

          const refBgAutoBtn = overlay.querySelector('#dw-pe-refbgcolor-auto');
          const refBgColorIn = overlay.querySelector('#dw-pe-in-refBgColor');
          const refBgColorVal = overlay.querySelector('#dw-pe-val-refBgColor');
          if (refBgAutoBtn) {
            const isAuto = draft.refBgColor === 'auto';
            refBgAutoBtn.className = `h-7 rounded-md border px-1.5 text-[10px] font-bold ${
              isAuto
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          }
          if (refBgColorIn) refBgColorIn.value = draft.refBgColor === 'auto' ? '#ffffff' : draft.refBgColor;
          if (refBgColorVal) refBgColorVal.textContent = draft.refBgColor === 'auto' ? 'Auto contrast' : draft.refBgColor.toUpperCase();

          overlay.querySelectorAll('.dw-pe-refbgswatch').forEach(function (btn) {
            const sw = normalizeHexColor(btn.getAttribute('data-pe-refbgswatch'), '');
            const sel = sw === draft.refBgColor;
            btn.className = `dw-pe-refbgswatch h-7 w-full rounded-md border transition-transform hover:scale-105 ${
              sel
                ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/50 dark:border-[#FB923C] dark:ring-[#FB923C]/60'
                : 'border-black/15 dark:border-white/25'
            }`;
          });

          const refBgOpacityAuto = overlay.querySelector('#dw-pe-refbgopacity-auto');
          if (refBgOpacityAuto) {
            const isAutoOp = draft.refBgOpacity < 0;
            refBgOpacityAuto.className = `h-5 rounded border px-1.5 text-[10px] font-bold ${
              isAutoOp
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          }

          overlay.querySelectorAll('.dw-pe-refradius-btn').forEach(function (btn) {
            const targetR = Number(btn.getAttribute('data-pe-refradius'));
            const active = targetR >= 30 ? draft.refBgRadius >= 30 : draft.refBgRadius === targetR;
            btn.className = `dw-pe-refradius-btn h-7 rounded-lg border text-[11px] font-semibold ${
              active
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          });

          overlay.querySelectorAll('.dw-pe-refborder-btn').forEach(function (btn) {
            const active = btn.getAttribute('data-pe-refborder') === draft.refBgBorderStyle;
            btn.className = `dw-pe-refborder-btn h-7 rounded-lg border text-[11px] font-semibold ${
              active
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          });

          const refBorderDetails = overlay.querySelector('#dw-pe-refborder-details');
          if (refBorderDetails) refBorderDetails.classList.toggle('hidden', draft.refBgBorderStyle === 'none');

          const refBorderAutoBtn = overlay.querySelector('#dw-pe-refbordercolor-auto');
          const refBorderColorIn = overlay.querySelector('#dw-pe-in-refBgBorderColor');
          const refBorderColorVal = overlay.querySelector('#dw-pe-val-refBgBorderColor');
          if (refBorderAutoBtn) {
            const isAuto = draft.refBgBorderColor === 'auto';
            refBorderAutoBtn.className = `h-7 rounded-md border px-1.5 text-[10px] font-bold ${
              isAuto
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          }
          if (refBorderColorIn) refBorderColorIn.value = draft.refBgBorderColor === 'auto' ? '#fffaf4' : draft.refBgBorderColor;
          if (refBorderColorVal) refBorderColorVal.textContent = draft.refBgBorderColor === 'auto' ? 'Match text' : draft.refBgBorderColor.toUpperCase();

          overlay.querySelectorAll('.dw-pe-refborderswatch').forEach(function (btn) {
            const sw = normalizeHexColor(btn.getAttribute('data-pe-refborderswatch'), '');
            const sel = sw === draft.refBgBorderColor;
            btn.className = `dw-pe-refborderswatch h-7 w-full rounded-md border transition-transform hover:scale-105 ${
              sel
                ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/50 dark:border-[#FB923C] dark:ring-[#FB923C]/60'
                : 'border-black/15 dark:border-white/25'
            }`;
          });

          overlay.querySelectorAll('.dw-pe-theme-btn').forEach(function (btn) {
            const active = btn.getAttribute('data-pe-theme') === draft.textTheme;
            btn.className = `dw-pe-theme-btn h-8 rounded-lg border text-[11px] font-semibold ${
              active
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          });

          const cardColorIn = overlay.querySelector('#dw-pe-in-cardColor');
          const cardColorVal = overlay.querySelector('#dw-pe-val-cardColor');
          if (cardColorIn) cardColorIn.value = draft.cardColor;
          if (cardColorVal) cardColorVal.textContent = draft.cardColor.toUpperCase();

          overlay.querySelectorAll('.dw-pe-cardswatch').forEach(function (btn) {
            const selected = normalizeHexColor(btn.getAttribute('data-pe-cardswatch'), '') === draft.cardColor;
            btn.className = `dw-pe-cardswatch h-7 w-full rounded-md border transition-transform hover:scale-105 ${
              selected
                ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/50 dark:border-[#FB923C] dark:ring-[#FB923C]/60'
                : 'border-black/15 dark:border-white/25'
            }`;
          });

          overlay.querySelectorAll('.dw-pe-tone-btn').forEach(function (btn) {
            const active = btn.getAttribute('data-pe-tone') === draft.logoTone;
            btn.className = `dw-pe-tone-btn h-8 rounded-lg border text-xs font-semibold ${
              active
                ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]'
            }`;
          });
        }

        function setTab(nextTab) {
          activeTab = nextTab;
          syncEditorUi();
        }

        const peFile = overlay.querySelector('#dw-pe-file');

        overlay.querySelectorAll('.dw-pe-mode-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const nextMode = btn.getAttribute('data-pe-mode') === 'light' ? 'light' : 'dark';
            if (nextMode === draftAppearance) return;
            saveDraftVarsToMode();
            draftAppearance = nextMode;
            loadDraftVarsFromMode();
            if (peFile) peFile.value = '';
            syncEditorUi();
          });
        });

        overlay.querySelectorAll('.dw-pe-tab').forEach(function (btn) {
          btn.addEventListener('click', function () {
            setTab(btn.getAttribute('data-pe-tab') || 'bg');
          });
        });

        [
          'bgScale',
          'bgX',
          'bgY',
          'bgTintOpacity',
          'textScale',
          'textLineHeight',
          'refScale',
          'refBgOpacity',
          'refBgPad',
          'refBgRadius',
          'refBgBorderWidth',
          'labelScale',
          'textX',
          'textY',
          'cardOpacity',
          'cardWidth',
          'cardRadius',
          'logoScale',
          'logoX',
          'logoY',
        ].forEach(function (key) {
          const input = overlay.querySelector(`#dw-pe-in-${key}`);
          if (input) {
            input.addEventListener('input', function (e) {
              const rawNum = Number(e.target.value);
              draft[key] = key === 'refBgRadius' && rawNum >= 30 ? 999 : rawNum;
              draft = normalizePosterLayout(draft);
              syncEditorUi();
            });
          }
        });

        overlay.querySelectorAll('.dw-pe-bgtype-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const nextType = btn.getAttribute('data-pe-bgtype');
            if (nextType) {
              draftBgType = nextType;
              activeDraft().type = nextType;
              if (nextType === 'svg' && !activeDraft().scene) {
                const { planDetails } = dateParts();
                const match = getCatalogEntryForDay(planDetails && planDetails.dayNumber);
                const scenes = getAvailableSvgScenes();
                if (match) {
                  activeDraft().scene = match.scene;
                  activeDraft().dayNumber = match.day;
                } else if (scenes.length > 0) {
                  activeDraft().scene = scenes[0];
                }
              }
              if (nextType === 'color') activeDraft().cleared = false;
            }
            syncEditorUi();
          });
        });

        const peSvgMonthSel = overlay.querySelector('#dw-pe-svg-month');
        if (peSvgMonthSel) {
          peSvgMonthSel.addEventListener('change', function () {
            renderModalSvgGrid();
          });
        }
        const peSvgMatchBtn = overlay.querySelector('#dw-pe-svg-match-day');
        if (peSvgMatchBtn) {
          peSvgMatchBtn.addEventListener('click', function () {
            const { planDetails, currentMonth } = dateParts();
            const entry = getCatalogEntryForDay(planDetails && planDetails.dayNumber);
            if (!entry) return;
            if (peSvgMonthSel) {
              peSvgMonthSel.value = String(currentMonth);
              renderModalSvgGrid();
            }
            const cur = activeDraft();
            cur.type = 'svg';
            cur.scene = entry.scene;
            cur.dayNumber = entry.day;
            cur.cleared = false;
            cur.status = `Matched ${entry.ref} · ${getSceneLabel(entry.scene)} (${entry.dateLabel})`;
            draftBgType = 'svg';
            seedOtherModeBackgroundIfEmpty(draftAppearance, draftModes);
            syncEditorUi();
          });
        }
        const peSvgGrid = overlay.querySelector('#dw-pe-svg-grid');
        if (peSvgGrid) {
          peSvgGrid.addEventListener('click', function (e) {
            const btn = e.target && e.target.closest ? e.target.closest('.dw-pe-svg-opt') : null;
            if (!btn) return;
            const sc = btn.getAttribute('data-pe-scene');
            if (!sc) return;
            const dayNum = Number(btn.getAttribute('data-pe-day') || 0);
            const ref = btn.getAttribute('data-pe-ref') || '';
            const dateLbl = btn.getAttribute('data-pe-datelabel') || '';
            const cur = activeDraft();
            cur.type = 'svg';
            cur.scene = sc;
            cur.dayNumber = dayNum;
            cur.cleared = false;
            cur.status = ref && dateLbl
              ? `Selected SVG: ${ref} · ${getSceneLabel(sc)} (${dateLbl})`
              : `Selected SVG scene: ${getSceneLabel(sc)}`;
            draftBgType = 'svg';
            seedOtherModeBackgroundIfEmpty(draftAppearance, draftModes);
            syncEditorUi();
          });
        }

        const bgColorIn = overlay.querySelector('#dw-pe-in-bgColor');
        if (bgColorIn) {
          bgColorIn.addEventListener('input', function (e) {
            draftBgColor = normalizeHexColor(e.target.value, '#542407');
            if (draftBgType !== 'color' && draft.bgTintOpacity <= 0) {
              draft.bgTintOpacity = 0.25;
            }
            draft = normalizePosterLayout(Object.assign({}, draft, { bgColor: draftBgColor }));
            syncEditorUi();
          });
        }
        overlay.querySelectorAll('.dw-pe-bgswatch').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draftBgColor = normalizeHexColor(btn.getAttribute('data-pe-bgswatch'), '#542407');
            if (draftBgType !== 'color' && draft.bgTintOpacity <= 0) {
              draft.bgTintOpacity = 0.25;
            }
            draft = normalizePosterLayout(Object.assign({}, draft, { bgColor: draftBgColor }));
            syncEditorUi();
          });
        });

        const zoomOutBtn = overlay.querySelector('#dw-pe-zoom-out');
        const zoomInBtn = overlay.querySelector('#dw-pe-zoom-in');
        const centerBgBtn = overlay.querySelector('#dw-pe-bg-center');
        if (zoomOutBtn) {
          zoomOutBtn.addEventListener('click', function () {
            draft.bgScale = clampNum(draft.bgScale - 0.1, 1, 2.5, 1);
            syncEditorUi();
          });
        }
        if (zoomInBtn) {
          zoomInBtn.addEventListener('click', function () {
            draft.bgScale = clampNum(draft.bgScale + 0.1, 1, 2.5, 1);
            syncEditorUi();
          });
        }
        if (centerBgBtn) {
          centerBgBtn.addEventListener('click', function () {
            draft.bgScale = 1;
            draft.bgX = 50;
            draft.bgY = 50;
            draft.bgTintOpacity = 0;
            syncEditorUi();
          });
        }

        if (peFile) {
          peFile.addEventListener('change', function (e) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            if (VERSE_BG_MIME_TYPES.indexOf(file.type) === -1 || file.size > VERSE_BG_MAX_BYTES) {
              ctx.onNotice('Choose a JPG, PNG or WEBP image no larger than 8 MB.', true);
              e.target.value = '';
              return;
            }
            const cur = activeDraft();
            cur.previewUrl = createTrackedPreviewUrl(file);
            cur.file = file;
            cur.type = 'image';
            draftBgType = 'image';
            cur.cleared = false;
            cur.status = `Selected image "${file.name}". Save draft or publish to apply it.`;
            seedOtherModeBackgroundIfEmpty(draftAppearance, draftModes);
            cleanupUnusedBlobUrls();
            syncEditorUi();
          });
        }

        overlay.querySelectorAll('.dw-pe-textsec-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            activeTextSection = btn.getAttribute('data-pe-textsec') || 'quote';
            syncEditorUi();
          });
        });

        const textSmallerBtn = overlay.querySelector('#dw-pe-text-smaller');
        const textLargerBtn = overlay.querySelector('#dw-pe-text-larger');
        if (textSmallerBtn) {
          textSmallerBtn.addEventListener('click', function () {
            draft.textScale = clampNum(draft.textScale - 0.05, 0.65, 1.65, 1);
            syncEditorUi();
          });
        }
        if (textLargerBtn) {
          textLargerBtn.addEventListener('click', function () {
            draft.textScale = clampNum(draft.textScale + 0.05, 0.65, 1.65, 1);
            syncEditorUi();
          });
        }

        const textColorAutoBtn = overlay.querySelector('#dw-pe-textcolor-auto');
        if (textColorAutoBtn) {
          textColorAutoBtn.addEventListener('click', function () {
            draft.textColor = 'auto';
            syncEditorUi();
          });
        }
        const textColorIn = overlay.querySelector('#dw-pe-in-textColor');
        if (textColorIn) {
          textColorIn.addEventListener('input', function (e) {
            draft.textColor = normalizeHexColor(e.target.value, '#fffaf4');
            syncEditorUi();
          });
        }
        overlay.querySelectorAll('.dw-pe-textswatch').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft.textColor = normalizeHexColor(btn.getAttribute('data-pe-textswatch'), '#fffaf4');
            syncEditorUi();
          });
        });

        const weightSel = overlay.querySelector('#dw-pe-in-textWeight');
        if (weightSel) {
          weightSel.addEventListener('change', function (e) {
            draft.textWeight = String(e.target.value);
            draft = normalizePosterLayout(draft);
            syncEditorUi();
          });
        }

        const italicBtn = overlay.querySelector('#dw-pe-in-textItalic');
        if (italicBtn) {
          italicBtn.addEventListener('click', function () {
            draft.textItalic = !draft.textItalic;
            syncEditorUi();
          });
        }

        overlay.querySelectorAll('.dw-pe-font-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft.textFont = btn.getAttribute('data-pe-font') || 'ranade';
            syncEditorUi();
          });
        });

        const shadowBtn = overlay.querySelector('#dw-pe-in-textShadow');
        if (shadowBtn) {
          shadowBtn.addEventListener('click', function () {
            draft.textShadow = !draft.textShadow;
            syncEditorUi();
          });
        }

        overlay.querySelectorAll('.dw-pe-align-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft.textAlign = btn.getAttribute('data-pe-align') || 'center';
            syncEditorUi();
          });
        });

        function wireSubElementControls(prefix, scaleKey, colorKey, weightKey, italicKey, fontKey, alignKey, defaultColor) {
          const smaller = overlay.querySelector(`#dw-pe-${prefix}-smaller`);
          const larger = overlay.querySelector(`#dw-pe-${prefix}-larger`);
          if (smaller) {
            smaller.addEventListener('click', function () {
              draft[scaleKey] = clampNum(draft[scaleKey] - 0.05, 0.7, 1.65, 1);
              syncEditorUi();
            });
          }
          if (larger) {
            larger.addEventListener('click', function () {
              draft[scaleKey] = clampNum(draft[scaleKey] + 0.05, 0.7, 1.65, 1);
              syncEditorUi();
            });
          }
          const autoBtn = overlay.querySelector(`#dw-pe-${prefix}color-auto`);
          if (autoBtn) {
            autoBtn.addEventListener('click', function () {
              draft[colorKey] = 'auto';
              syncEditorUi();
            });
          }
          const colorIn = overlay.querySelector(`#dw-pe-in-${colorKey}`);
          if (colorIn) {
            colorIn.addEventListener('input', function (e) {
              draft[colorKey] = normalizeHexColor(e.target.value, defaultColor);
              syncEditorUi();
            });
          }
          overlay.querySelectorAll(`.dw-pe-${prefix}swatch`).forEach(function (btn) {
            btn.addEventListener('click', function () {
              draft[colorKey] = normalizeHexColor(btn.getAttribute(`data-pe-${prefix}swatch`), defaultColor);
              syncEditorUi();
            });
          });
          const wSel = overlay.querySelector(`#dw-pe-in-${weightKey}`);
          if (wSel) {
            wSel.addEventListener('change', function (e) {
              draft[weightKey] = String(e.target.value);
              draft = normalizePosterLayout(draft);
              syncEditorUi();
            });
          }
          const itBtn = overlay.querySelector(`#dw-pe-in-${italicKey}`);
          if (itBtn) {
            itBtn.addEventListener('click', function () {
              draft[italicKey] = !draft[italicKey];
              syncEditorUi();
            });
          }
          overlay.querySelectorAll(`.dw-pe-${prefix}font-btn`).forEach(function (btn) {
            btn.addEventListener('click', function () {
              draft[fontKey] = btn.getAttribute(`data-pe-${prefix}font`) || 'inherit';
              syncEditorUi();
            });
          });
          overlay.querySelectorAll(`.dw-pe-${prefix}align-btn`).forEach(function (btn) {
            btn.addEventListener('click', function () {
              draft[alignKey] = btn.getAttribute(`data-pe-${prefix}align`) || 'inherit';
              syncEditorUi();
            });
          });
        }

        wireSubElementControls('ref', 'refScale', 'refColor', 'refWeight', 'refItalic', 'refFont', 'refAlign', '#f6e8d8');
        wireSubElementControls('label', 'labelScale', 'labelColor', 'labelWeight', 'labelItalic', 'labelFont', 'labelAlign', '#fffaf4');

        const refBgAutoBtn = overlay.querySelector('#dw-pe-refbgcolor-auto');
        if (refBgAutoBtn) {
          refBgAutoBtn.addEventListener('click', function () {
            draft.refBgColor = 'auto';
            syncEditorUi();
          });
        }
        const refBgColorIn = overlay.querySelector('#dw-pe-in-refBgColor');
        if (refBgColorIn) {
          refBgColorIn.addEventListener('input', function (e) {
            draft.refBgColor = normalizeHexColor(e.target.value, '#ffffff');
            if (draft.refBgOpacity < 0) draft.refBgOpacity = 0.35;
            syncEditorUi();
          });
        }
        overlay.querySelectorAll('.dw-pe-refbgswatch').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft.refBgColor = normalizeHexColor(btn.getAttribute('data-pe-refbgswatch'), '#ffffff');
            if (draft.refBgOpacity < 0) draft.refBgOpacity = 0.35;
            syncEditorUi();
          });
        });

        const refBgOpacityAuto = overlay.querySelector('#dw-pe-refbgopacity-auto');
        if (refBgOpacityAuto) {
          refBgOpacityAuto.addEventListener('click', function () {
            draft.refBgOpacity = -1;
            syncEditorUi();
          });
        }

        overlay.querySelectorAll('.dw-pe-refradius-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const val = Number(btn.getAttribute('data-pe-refradius'));
            draft.refBgRadius = val >= 30 ? 999 : clampNum(val, 0, 28, 999);
            syncEditorUi();
          });
        });

        overlay.querySelectorAll('.dw-pe-refborder-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft.refBgBorderStyle = btn.getAttribute('data-pe-refborder') || 'none';
            syncEditorUi();
          });
        });

        const refBorderAutoBtn = overlay.querySelector('#dw-pe-refbordercolor-auto');
        if (refBorderAutoBtn) {
          refBorderAutoBtn.addEventListener('click', function () {
            draft.refBgBorderColor = 'auto';
            syncEditorUi();
          });
        }
        const refBorderColorIn = overlay.querySelector('#dw-pe-in-refBgBorderColor');
        if (refBorderColorIn) {
          refBorderColorIn.addEventListener('input', function (e) {
            draft.refBgBorderColor = normalizeHexColor(e.target.value, '#fffaf4');
            if (draft.refBgBorderStyle === 'none') draft.refBgBorderStyle = 'solid';
            syncEditorUi();
          });
        }
        overlay.querySelectorAll('.dw-pe-refborderswatch').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft.refBgBorderColor = normalizeHexColor(btn.getAttribute('data-pe-refborderswatch'), '#fffaf4');
            if (draft.refBgBorderStyle === 'none') draft.refBgBorderStyle = 'solid';
            syncEditorUi();
          });
        });

        const labelIn = overlay.querySelector('#dw-pe-in-posterLabel');
        if (labelIn) {
          labelIn.addEventListener('input', function (e) {
            draft.posterLabel = String(e.target.value).slice(0, 48);
            syncEditorUi();
          });
        }
        overlay.querySelectorAll('[data-pe-labelcase]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const modeCase = btn.getAttribute('data-pe-labelcase');
            const cur = String(draft.posterLabel || '');
            if (modeCase === 'lower') draft.posterLabel = cur.toLowerCase();
            else if (modeCase === 'upper') draft.posterLabel = cur.toUpperCase();
            else if (modeCase === 'title') draft.posterLabel = toTitleCaseText(cur);
            if (labelIn) labelIn.value = draft.posterLabel;
            syncEditorUi();
          });
        });

        overlay.querySelectorAll('.dw-pe-theme-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const t = btn.getAttribute('data-pe-theme') || 'auto';
            draft.textTheme = t;
            if (t === 'dark') {
              draft.cardColor = '#120d0a';
              if (draft.cardOpacity < 0.2) draft.cardOpacity = 0.58;
            } else if (t === 'light') {
              draft.cardColor = '#fff9ef';
              if (draft.cardOpacity < 0.2) draft.cardOpacity = 0.88;
            } else if (t === 'custom' && draft.cardOpacity < 0.2) {
              draft.cardOpacity = 0.72;
            }
            syncEditorUi();
          });
        });

        const cardColorIn = overlay.querySelector('#dw-pe-in-cardColor');
        if (cardColorIn) {
          cardColorIn.addEventListener('input', function (e) {
            draft.cardColor = normalizeHexColor(e.target.value, '#120d0a');
            draft.textTheme = 'custom';
            if (draft.cardOpacity < 0.15) draft.cardOpacity = 0.72;
            syncEditorUi();
          });
        }
        overlay.querySelectorAll('.dw-pe-cardswatch').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft.cardColor = normalizeHexColor(btn.getAttribute('data-pe-cardswatch'), '#120d0a');
            draft.textTheme = 'custom';
            if (draft.cardOpacity < 0.15) draft.cardOpacity = 0.72;
            syncEditorUi();
          });
        });

        overlay.querySelectorAll('.dw-pe-card-h').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const h = btn.getAttribute('data-pe-card-h');
            if (h === 'left') draft.textX = 28;
            else if (h === 'right') draft.textX = 72;
            else draft.textX = 50;
            syncEditorUi();
          });
        });

        overlay.querySelectorAll('.dw-pe-preset').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const preset = btn.getAttribute('data-pe-text-preset');
            draft.textX = 50;
            if (preset === 'top') draft.textY = 28;
            else if (preset === 'bottom') draft.textY = 74;
            else draft.textY = 54;
            syncEditorUi();
          });
        });

        overlay.querySelectorAll('.dw-pe-logo-preset').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const preset = btn.getAttribute('data-pe-logo-preset');
            if (preset === 'top-left') {
              draft.logoX = 22;
              draft.logoY = 10;
            } else if (preset === 'bottom') {
              draft.logoX = 50;
              draft.logoY = 89;
            } else {
              draft.logoX = 50;
              draft.logoY = 10;
            }
            syncEditorUi();
          });
        });

        overlay.querySelectorAll('.dw-pe-tone-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft.logoTone = btn.getAttribute('data-pe-tone') || 'auto';
            syncEditorUi();
          });
        });

        /* Direct drag & touch manipulation on stage (Logo, Backdrop/Text, and Background crop). */
        let dragState = null;

        function startDrag(kind, e) {
          if (!stage) return;
          e.preventDefault();
          e.stopPropagation();
          if (kind === 'text') {
            if (activeTab !== 'text' && activeTab !== 'backdrop') setTab('backdrop');
          } else {
            setTab(kind);
          }
          const rect = stage.getBoundingClientRect();
          const imgW = (bgImg && bgImg.naturalWidth) || rect.width;
          const imgH = (bgImg && bgImg.naturalHeight) || rect.height;
          const baseScale = Math.max(rect.width / imgW, rect.height / imgH);
          const drawW = imgW * baseScale * draft.bgScale;
          const drawH = imgH * baseScale * draft.bgScale;
          dragState = {
            kind: kind,
            startX: e.clientX,
            startY: e.clientY,
            width: rect.width,
            height: rect.height,
            slackX: Math.max(0, drawW - rect.width),
            slackY: Math.max(0, drawH - rect.height),
            origin: Object.assign({}, draft),
          };
        }

        function onPointerMove(e) {
          if (!dragState) return;
          const dx = e.clientX - dragState.startX;
          const dy = e.clientY - dragState.startY;
          if (dragState.kind === 'logo') {
            draft.logoX = clampNum(dragState.origin.logoX + (dx / dragState.width) * 100, 10, 90, 50);
            draft.logoY = clampNum(dragState.origin.logoY + (dy / dragState.height) * 100, 5, 92, 10);
          } else if (dragState.kind === 'text') {
            draft.textX = clampNum(dragState.origin.textX + (dx / dragState.width) * 100, 15, 85, 50);
            draft.textY = clampNum(dragState.origin.textY + (dy / dragState.height) * 100, 16, 86, 54);
          } else if (dragState.kind === 'bg' && draftBgType !== 'color') {
            if (dragState.slackX > 1) {
              draft.bgX = clampNum(dragState.origin.bgX - (dx / dragState.slackX) * 100, 0, 100, 50);
            }
            if (dragState.slackY > 1) {
              draft.bgY = clampNum(dragState.origin.bgY - (dy / dragState.slackY) * 100, 0, 100, 50);
            }
          }
          syncEditorUi();
        }

        function onPointerUp() {
          dragState = null;
        }

        if (logoWrap) logoWrap.addEventListener('pointerdown', function (e) { startDrag('logo', e); });
        if (textWrap) textWrap.addEventListener('pointerdown', function (e) { startDrag('text', e); });
        if (stage) {
          stage.addEventListener('pointerdown', function (e) { startDrag('bg', e); });
          stage.addEventListener('wheel', function (e) {
            if (draftBgType === 'color') return;
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.08 : -0.08;
            draft.bgScale = clampNum(draft.bgScale + delta, 1, 2.5, 1);
            setTab('bg');
          }, { passive: false });
        }

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);

        function cleanupModal() {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('keydown', onKeyDown);
          activeDraftModesRef = null;
          cleanupUnusedBlobUrls();
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
          if (closePosterEditorFn === cleanupModal) closePosterEditorFn = null;
        }

        function onKeyDown(e) {
          if (e.key === 'Escape') cleanupModal();
        }

        window.addEventListener('keydown', onKeyDown);
        closePosterEditorFn = cleanupModal;

        overlay.addEventListener('click', function (e) {
          if (e.target === overlay) cleanupModal();
        });
        const closeBtn = overlay.querySelector('#dw-pe-close');
        const cancelBtn = overlay.querySelector('#dw-pe-cancel');
        const resetBtn = overlay.querySelector('#dw-pe-reset');
        const copyModeBtn = overlay.querySelector('#dw-pe-copy-mode');
        const applyBtn = overlay.querySelector('#dw-pe-apply');

        if (closeBtn) closeBtn.addEventListener('click', cleanupModal);
        if (cancelBtn) cancelBtn.addEventListener('click', cleanupModal);
        if (resetBtn) {
          resetBtn.addEventListener('click', function () {
            draftBgColor = DEFAULT_POSTER_LAYOUT.bgColor;
            draft = cloneDefaultPosterLayout();
            syncEditorUi();
          });
        }
        if (copyModeBtn) {
          copyModeBtn.addEventListener('click', function () {
            saveDraftVarsToMode();
            const targetKey = draftAppearance === 'dark' ? 'light' : 'dark';
            draftModes[targetKey] = cloneBgModeState(activeDraft());
            ctx.onNotice(
              `Copied ${draftAppearance === 'dark' ? 'Dark' : 'Light'} mode poster settings to ${targetKey === 'dark' ? 'Dark' : 'Light'} mode.`
            );
          });
        }
        if (applyBtn) {
          applyBtn.addEventListener('click', function () {
            saveDraftVarsToMode();
            ['dark', 'light'].forEach(function (k) {
              const committed = cloneBgModeState(draftModes[k]);
              if (committed.type === 'color') {
                committed.cleared = false;
                committed.status = `Solid background color (${committed.color.toUpperCase()}) ready to save/publish.`;
              } else if (committed.type === 'svg' && committed.scene) {
                committed.cleared = false;
              } else if (committed.type === 'image' && (committed.previewUrl || committed.imageUrl)) {
                committed.cleared = false;
              }
              state.bgModes[k] = committed;
            });
            state.previewAppearance = draftAppearance;
            cleanupModal();
            if (STUDY_STEPS[state.activeStepIndex].id === 'keyVerse') {
              renderActiveStepCard(false);
            }
            updateVerseBgPreviewDom();
            updateStepperIndicators();
          });
        }

        syncEditorUi();
      }

      function dateParts() {
        const m = selectedDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
        const currentMonth = Number(m[2]) || 1;
        const currentDay = Number(m[3]) || 1;
        const daysCount = DW.daysInPlanMonth(currentMonth);
        const planDetails = DW.studyPlanForDate(selectedDate);
        const assignedChapter = (planDetails && planDetails.chapter) || 'Genesis 1';
        return { currentMonth, currentDay, daysCount, planDetails, assignedChapter };
      }

      function keyReference() {
        return `${state.keyBook} ${state.keyChapter}:${state.keyVerse}`;
      }

      function cleanedKeyVerseText() {
        if (
          state.keyVerseText.startsWith('Loading selected chapter') ||
          state.keyVerseText.startsWith('Unable to load this verse:')
        ) {
          return '';
        }
        return state.keyVerseText.trim();
      }

      function isStepComplete(stepId) {
        switch (stepId) {
          case 'introduction':
            return Boolean(state.introduction.trim());
          case 'background':
            return Boolean(state.background.trim());
          case 'keyVerse':
            return Boolean(keyReference().trim() && cleanedKeyVerseText() && hasSelectedBackground());
          case 'studyReflection':
            return Boolean(state.studyReflection.trim());
          case 'questions':
            return state.questions.split('\n').some(function (x) { return x.trim().length > 0; });
          case 'application':
            return Boolean(state.application.trim());
          case 'prayer':
            return Boolean(state.prayer.trim());
        }
        return false;
      }

      function updateStepperIndicators() {
        if (!alive) return;
        const safeIdx = Math.min(state.activeStepIndex, STUDY_STEPS.length - 1);
        const completedCount = STUDY_STEPS.filter(function (s) {
          return isStepComplete(s.id);
        }).length;

        const completedEl = document.getElementById('dw-se-completed-count');
        if (completedEl) {
          completedEl.textContent = `${completedCount} of ${STUDY_STEPS.length} completed`;
        }

        STUDY_STEPS.forEach(function (step, idx) {
          const btn = document.getElementById(`dw-se-step-btn-${idx}`);
          if (!btn) return;
          const active = idx === safeIdx;
          const complete = isStepComplete(step.id);
          btn.className = `flex h-9 items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors ${
            active
              ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
              : complete
                ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                : 'border border-[#E7DCD4] bg-white text-[#756358] hover:text-[#23150E] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
          }`;
        });
      }

      function renderStatusLabel() {
        const el = document.getElementById('dw-se-status-badge');
        if (!el) return;
        el.className = `inline-flex items-center gap-1.5 text-xs font-semibold ${
          state.published
            ? 'text-[#15803D] dark:text-[#6EE7B7]'
            : 'text-[#8B3A0E] dark:text-[#FB923C]'
        }`;
        el.innerHTML = `${DW.icon('book-open', 'h-3.5 w-3.5')}<span>${DW.escapeHtml(state.statusLabel)}</span>`;
        DW.renderIcons();
      }

      function renderMonthProgress() {
        const box = document.getElementById('dw-se-month-progress');
        if (!box) return;
        const { currentMonth } = dateParts();
        if (state.monthProgressError) {
          box.innerHTML = `<p class="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">${DW.escapeHtml(state.monthProgressError)}</p>`;
        } else if (state.monthStats) {
          box.innerHTML = `
            <p class="text-xs text-[#756358] tabular-nums dark:text-[#9CA3AF]">
              <strong class="font-semibold text-[#23150E] dark:text-[#F4F5F7]">${state.monthStats.published} published</strong>
              · ${state.monthStats.drafts} drafts · ${state.monthStats.empty} not prepared ·
              ${state.monthStats.total} days in ${DW.escapeHtml(DW.MONTHS[currentMonth - 1])} (${state.monthStats.percent}% prepared)
            </p>
            <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E7DCD4] dark:bg-[#262932] sm:mt-2.5">
              <div class="h-full rounded-full bg-[#8B3A0E] transition-all duration-300 dark:bg-[#EA6A2C]" style="width: ${state.monthStats.percent}%"></div>
            </div>
          `;
        } else {
          box.innerHTML = `<p class="text-xs text-[#756358] dark:text-[#9CA3AF]">Loading ${DW.escapeHtml(DW.MONTHS[currentMonth - 1])} progress…</p>`;
        }
      }

      function renderActionsBar() {
        const pubCheck = document.getElementById('dw-se-publish-check');
        const draftBtn = document.getElementById('dw-se-save-draft');
        const pubBtn = document.getElementById('dw-se-publish-btn');
        if (pubCheck) pubCheck.checked = state.published;
        if (draftBtn) {
          draftBtn.disabled = state.savingMode !== null;
          draftBtn.innerHTML = `${DW.icon('save', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}<span>${state.savingMode === 'draft' ? 'Saving…' : 'Save draft'}</span>`;
        }
        if (pubBtn) {
          pubBtn.disabled = state.savingMode !== null;
          pubBtn.innerHTML = `${DW.icon('send', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}<span>${state.savingMode === 'publish' ? 'Publishing…' : 'Publish'}</span>`;
        }
        DW.renderIcons();
      }

      function insertMarkup(key, open, close) {
        const el = document.getElementById(`study-field-${key}`);
        if (!el) return;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? start;
        if (start === end) return;
        const value = state[key];
        const selected = value.slice(start, end);
        if (!selected) return;
        const updated = value.slice(0, start) + open + selected + close + value.slice(end);
        state[key] = updated;
        el.value = updated;
        updateStepperIndicators();
        requestAnimationFrame(function () {
          el.focus();
          el.setSelectionRange(start + open.length, start + open.length + selected.length);
        });
      }

      function isListDefaultField(key) {
        return key === 'questions' || key === 'application' || key === 'prayer';
      }

      function stripLineStructurePrefix(line) {
        return String(line || '')
          .replace(/^#{1,4}\s+/, '')
          .replace(/^::\s*/, '')
          .replace(/^\d+[.)]\s+/, '')
          .replace(/^[-•]\s+/, '')
          .trimStart();
      }

      function getSelectedLineRange(value, selStart, selEnd) {
        const lines = String(value || '').split('\n');
        const effectiveEnd = selEnd > selStart && value[selEnd - 1] === '\n' ? selEnd - 1 : selEnd;
        let offset = 0;
        let startLine = 0;
        let endLine = lines.length - 1;
        let foundStart = false;
        for (let i = 0; i < lines.length; i++) {
          const lineStart = offset;
          const lineEnd = offset + lines[i].length;
          if (!foundStart && selStart <= lineEnd) {
            startLine = i;
            foundStart = true;
          }
          if (effectiveEnd <= lineEnd) {
            endLine = i;
            break;
          }
          offset = lineEnd + 1;
        }
        return { lines, startLine, endLine: Math.max(startLine, endLine) };
      }

      function applyStructureEdit(key, mode, startNum) {
        const el = document.getElementById(`study-field-${key}`);
        if (!el) return;
        const value = String(el.value || '');
        const selStart = el.selectionStart ?? 0;
        const selEnd = el.selectionEnd ?? selStart;
        const hasSelection = selEnd > selStart;
        const { lines, startLine, endLine } = getSelectedLineRange(value, selStart, selEnd);

        const nextLines = lines.slice();

        if (mode === 'heading') {
          let anyNonHeading = false;
          for (let i = startLine; i <= endLine; i++) {
            const trimmed = nextLines[i].trim();
            if (trimmed && !/^#{1,4}\s+/.test(trimmed)) {
              anyNonHeading = true;
              break;
            }
          }
          for (let i = startLine; i <= endLine; i++) {
            const trimmed = nextLines[i].trim();
            if (!trimmed) continue;
            const body = stripLineStructurePrefix(trimmed);
            if (!body) continue;
            nextLines[i] = anyNonHeading ? `## ${body}` : body;
          }
        } else if (mode === 'autoNumber') {
          const fromIdx = hasSelection ? startLine : 0;
          const toIdx = hasSelection ? endLine : nextLines.length - 1;
          let counter = 1;
          for (let i = fromIdx; i <= toIdx; i++) {
            const trimmed = nextLines[i].trim();
            if (!trimmed) continue;
            if (/^#{1,4}\s+/.test(trimmed) || /^::\s*/.test(trimmed)) continue;
            const body = stripLineStructurePrefix(trimmed);
            if (!body) continue;
            nextLines[i] = `${counter}. ${body}`;
            counter++;
          }
        } else if (mode === 'pickNumber') {
          let counter = Math.max(1, Number(startNum) || 1);
          for (let i = startLine; i <= endLine; i++) {
            const trimmed = nextLines[i].trim();
            if (!trimmed) continue;
            const body = stripLineStructurePrefix(trimmed);
            if (!body) continue;
            nextLines[i] = `${counter}. ${body}`;
            counter++;
          }
        } else if (mode === 'unnumber') {
          const targetIndices = [];
          for (let i = startLine; i <= endLine; i++) {
            const trimmed = nextLines[i].trim();
            if (!trimmed) continue;
            const body = stripLineStructurePrefix(trimmed);
            nextLines[i] = body;
            targetIndices.push(i);
          }
          if (isListDefaultField(key) && targetIndices.length > 0) {
            const stillHasExplicitMarkers = nextLines.some(function (line) {
              const s = line.trim();
              return /^#{1,4}\s+/.test(s) || /^\d+[.)]\s+/.test(s);
            });
            if (!stillHasExplicitMarkers) {
              targetIndices.forEach(function (idx) {
                const body = nextLines[idx].trim();
                if (body && !/^::\s*/.test(body)) {
                  nextLines[idx] = `:: ${body}`;
                }
              });
            }
          }
        }

        const updated = nextLines.join('\n');
        state[key] = updated;
        el.value = updated;
        updateStepperIndicators();
        requestAnimationFrame(function () {
          el.focus();
        });
      }

      function renderFormattedTextareaHtml(key, label, rows, placeholder, helperText) {
        return `
          <div class="space-y-2.5 sm:space-y-3">
            <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div>
                <label for="study-field-${key}" class="text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                  ${DW.escapeHtml(label)}
                </label>
                ${
                  helperText
                    ? `<p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(helperText)}</p>`
                    : ''
                }
              </div>
              <div class="flex flex-wrap items-center gap-1 self-start rounded-lg border border-[#E7DCD4] bg-white p-1 dark:border-[#2F333E] dark:bg-[#16181D] sm:self-auto" aria-label="Formatting tools for ${DW.escapeHtml(label)}">
                <button type="button" id="dw-fmt-bold-${key}" title="Bold selected text" class="flex h-7 w-7 items-center justify-center rounded-md text-[#542407] transition-colors hover:bg-[#FAF6F3] dark:text-[#E2E4E9] dark:hover:bg-[#22252D]">
                  ${DW.icon('bold', 'h-3.5 w-3.5')}
                </button>
                <button type="button" id="dw-fmt-italic-${key}" title="Italicise selected text" class="flex h-7 w-7 items-center justify-center rounded-md text-[#542407] transition-colors hover:bg-[#FAF6F3] dark:text-[#E2E4E9] dark:hover:bg-[#22252D]">
                  ${DW.icon('italic', 'h-3.5 w-3.5')}
                </button>
                <label title="Apply text colour to selected text" class="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#542407] transition-colors hover:bg-[#FAF6F3] dark:text-[#E2E4E9] dark:hover:bg-[#22252D]">
                  ${DW.icon('palette', 'h-3.5 w-3.5')}
                  <input type="color" id="dw-fmt-color-${key}" value="#78370f" aria-label="Choose text colour for ${DW.escapeHtml(label)}" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                </label>
                <span class="mx-0.5 h-4 w-px bg-[#E7DCD4] dark:bg-[#2F333E]" aria-hidden="true"></span>
                <button type="button" id="dw-fmt-heading-${key}" title="Toggle selected line as Heading" class="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-bold text-[#542407] transition-colors hover:bg-[#FAF6F3] dark:text-[#E2E4E9] dark:hover:bg-[#22252D]">
                  <span>H</span>
                  <span class="hidden sm:inline font-semibold">Heading</span>
                </button>
                <button type="button" id="dw-fmt-autonum-${key}" title="Auto-number lines sequentially (1, 2, 3...)" class="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-[#542407] transition-colors hover:bg-[#FAF6F3] dark:text-[#E2E4E9] dark:hover:bg-[#22252D]">
                  ${DW.icon('list-ordered', 'h-3.5 w-3.5')}
                  <span>Auto #</span>
                </button>
                <select id="dw-fmt-picknum-${key}" title="Pick starting number for selected line(s)" aria-label="Pick a number for selected line" class="h-7 rounded-md border border-[#E7DCD4] bg-[#FAF6F3] px-1.5 text-[11px] font-semibold text-[#542407] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#E2E4E9]">
                  <option value="">Pick №</option>
                  ${Array.from({ length: 20 }, function (_, i) {
                    return `<option value="${i + 1}">${i + 1}.</option>`;
                  }).join('')}
                </select>
                <button type="button" id="dw-fmt-unnum-${key}" title="Remove numbering or heading from selected line(s)" class="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-[#756358] transition-colors hover:bg-[#FAF6F3] hover:text-[#B91C1C] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#FCA5A5]">
                  <span>Unnumber</span>
                </button>
              </div>
            </div>
            <textarea
              id="study-field-${key}"
              rows="${rows}"
              placeholder="${DW.escapeHtml(placeholder)}"
              class="min-h-[185px] w-full resize-y rounded-xl border border-[#E7DCD4] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:min-h-[260px] sm:px-4 sm:py-3 sm:text-[15px]"
            >${DW.escapeHtml(state[key])}</textarea>
          </div>
        `;
      }

      function renderActiveStepCard(animate) {
        if (!alive) return;
        const safeIdx = Math.min(state.activeStepIndex, STUDY_STEPS.length - 1);
        const activeStep = STUDY_STEPS[safeIdx];

        const labelEl = document.getElementById('dw-se-step-title');
        const bottomLabelEl = document.getElementById('dw-se-bottom-step');
        const prevStepBtn = document.getElementById('dw-se-step-prev');
        const nextStepBtn = document.getElementById('dw-se-step-next');
        const cardWrap = document.getElementById('dw-se-step-card-wrap');

        if (labelEl) labelEl.textContent = `Step ${safeIdx + 1} of ${STUDY_STEPS.length} · ${activeStep.label}`;
        if (bottomLabelEl) bottomLabelEl.textContent = `Step ${safeIdx + 1} / ${STUDY_STEPS.length}`;
        if (prevStepBtn) prevStepBtn.disabled = safeIdx === 0;
        if (nextStepBtn) nextStepBtn.disabled = safeIdx >= STUDY_STEPS.length - 1;
        updateStepperIndicators();

        if (!cardWrap) return;

        let innerHtml = '';
        if (activeStep.id === 'introduction') {
          innerHtml = renderFormattedTextareaHtml(
            'introduction',
            'Introduction',
            11,
            "Write the introduction that will appear under Today's chapter...",
            "Opens Today's chapter with context and sets the tone for the reading."
          );
        } else if (activeStep.id === 'background') {
          innerHtml = renderFormattedTextareaHtml(
            'background',
            'Biblical background',
            11,
            'Add any historical or biblical background you want members to understand...',
            'Share setting, author, audience, or historical context for the passage.'
          );
        } else if (activeStep.id === 'keyVerse') {
          const foundBook = DW.BIBLE_BOOKS.find(function (b) { return b[0] === state.keyBook; });
          const maxChapters = (foundBook && foundBook[1]) || 1;
          const { currentMonth, currentDay } = dateParts();
          const yearCatalog = getYearSvgCatalog();
          const galleryMonth = Number.isInteger(state.svgGalleryMonth) ? state.svgGalleryMonth : currentMonth;
          const visibleCatalog = galleryMonth > 0
            ? yearCatalog.filter(function (item) { return item.month === galleryMonth; })
            : yearCatalog;
          const curBg = activeBgState();
          const modeLabel = activeBgModeKey() === 'light' ? 'Light' : 'Dark';
          const previewSrc = modeBgPreviewSrc(curBg);
          const cleanText = cleanedKeyVerseText();
          const L = normalizePosterLayout(curBg.layout);
          innerHtml = `
            <div class="space-y-4">
              <div>
                <h3 class="text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">Key verse (Verse of the Day)</h3>
                <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">
                  Choose book, chapter, verse, translation, and customize the Dark mode and Light mode posters independently. Once published, readers see the Dark mode design in dark mode and the Light mode design in light mode.
                </p>
              </div>
              <div class="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                <label class="min-w-0 space-y-1">
                  <span class="block text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Book</span>
                  <select id="dw-kv-book" class="h-10 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-white pl-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:text-sm">
                    ${DW.BIBLE_BOOKS.map(function (b) {
                      return `<option value="${DW.escapeHtml(b[0])}" ${b[0] === state.keyBook ? 'selected' : ''}>${DW.escapeHtml(b[0])}</option>`;
                    }).join('')}
                  </select>
                </label>
                <label class="min-w-0 space-y-1">
                  <span class="block text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Chapter</span>
                  <select id="dw-kv-chapter" class="h-10 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-white pl-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:text-sm">
                    ${Array.from({ length: maxChapters }, function (_, i) {
                      return `<option value="${i + 1}" ${i + 1 === state.keyChapter ? 'selected' : ''}>${i + 1}</option>`;
                    }).join('')}
                  </select>
                </label>
                <label class="min-w-0 space-y-1">
                  <span class="block text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Verse</span>
                  <select id="dw-kv-verse" ${state.loadingVerses || state.availableVerses.length === 0 ? 'disabled' : ''} class="h-10 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-white pl-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none disabled:opacity-60 dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:text-sm">
                    ${
                      state.availableVerses.length === 0
                        ? '<option value="">Unavailable</option>'
                        : state.availableVerses
                            .map(function (v) {
                              return `<option value="${v.number}" ${v.number === state.keyVerse ? 'selected' : ''}>Verse ${v.number}</option>`;
                            })
                            .join('')
                    }
                  </select>
                </label>
                <label class="min-w-0 space-y-1">
                  <span class="block text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">Translation</span>
                  <select id="dw-kv-version" class="h-10 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-white pl-3 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:text-sm">
                    ${(DW.BIBLE_LANGUAGES || ['English', 'Yoruba', 'Igbo', 'Hausa', 'Nigerian Pidgin'])
                      .map(function (lang) {
                        const entries = Object.entries(DW.BIBLE_TRANSLATIONS).filter(function (entry) {
                          return (entry[1].language || 'English') === lang;
                        });
                        if (!entries.length) return '';
                        return `<optgroup label="${DW.escapeHtml(lang)}">${entries
                          .map(function (entry) {
                            const k = entry[0];
                            const meta = entry[1];
                            return `<option value="${DW.escapeHtml(k)}" ${k === state.keyVersion ? 'selected' : ''}>${DW.escapeHtml(k)} — ${DW.escapeHtml(meta.name)}</option>`;
                          })
                          .join('')}</optgroup>`;
                      })
                      .join('')}
                  </select>
                </label>
              </div>
              <label class="block space-y-1.5">
                <span id="dw-kv-text-label" class="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                  Key verse text (${DW.escapeHtml(keyReference())} · ${DW.escapeHtml(state.keyVersion)})
                </span>
                <textarea
                  id="dw-kv-text"
                  rows="4"
                  readonly
                  placeholder="The selected Bible verse will appear here automatically."
                  class="min-h-[115px] w-full rounded-xl border border-[#E7DCD4] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#23150E] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] sm:min-h-[130px] sm:px-4 sm:py-3 sm:text-[15px]"
                >${DW.escapeHtml(state.keyVerseText)}</textarea>
              </label>

              <div class="rounded-xl border border-[#E7DCD4] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-4">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1E7DF] pb-3 dark:border-[#23262F]">
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <h4 class="text-xs font-bold text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">Verse of the Day poster &amp; background</h4>
                      <span id="dw-kv-editing-mode-pill" class="rounded-md bg-[#FAF6F3] px-2 py-0.5 text-[10px] font-bold text-[#8B3A0E] dark:bg-[#101115] dark:text-[#FB923C]">Editing ${modeLabel} mode</span>
                    </div>
                    <p id="dw-kv-bg-status" class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">${DW.escapeHtml(`${modeLabel} mode: ${curBg.status}`)}</p>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      id="dw-kv-bg-mode-svg"
                      class="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                        curBg.type === 'svg'
                          ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                          : 'border border-[#E7DCD4] bg-[#FAF6F3] text-[#756358] hover:text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                      }"
                    >
                      ${DW.icon('palette', 'h-3.5 w-3.5')}
                      <span>SVG scene</span>
                    </button>
                    <button
                      type="button"
                      id="dw-kv-bg-mode-image"
                      class="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                        curBg.type === 'image'
                          ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                          : 'border border-[#E7DCD4] bg-[#FAF6F3] text-[#756358] hover:text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                      }"
                    >
                      ${DW.icon('image', 'h-3.5 w-3.5')}
                      <span>Upload image</span>
                    </button>
                    <button
                      type="button"
                      id="dw-kv-bg-mode-color"
                      class="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                        curBg.type === 'color'
                          ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                          : 'border border-[#E7DCD4] bg-[#FAF6F3] text-[#756358] hover:text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                      }"
                    >
                      ${DW.icon('palette', 'h-3.5 w-3.5')}
                      <span>Solid color</span>
                    </button>
                    <button
                      type="button"
                      id="dw-kv-open-editor"
                      class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#8B3A0E]/35 bg-[#FAF6F3] px-3 text-xs font-semibold text-[#8B3A0E] transition-colors hover:bg-[#F3ECE7] dark:border-[#FB923C]/40 dark:bg-[#101115] dark:text-[#FB923C] dark:hover:bg-[#22252D]"
                    >
                      ${DW.icon('sliders-horizontal', 'h-3.5 w-3.5')}
                      <span>Customize poster</span>
                    </button>
                    <button
                      type="button"
                      id="dw-kv-bg-clear"
                      class="${modeHasBackground(curBg) ? '' : 'hidden '}inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#756358] transition-colors hover:bg-[#FAF6F3] hover:text-[#B91C1C] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#9CA3AF] dark:hover:text-[#FCA5A5]"
                    >
                      ${DW.icon('x', 'h-3.5 w-3.5')}
                      <span>Clear</span>
                    </button>
                  </div>
                </div>

                <div class="mt-4 grid gap-4 lg:grid-cols-[240px_1fr] lg:items-start">
                  <div class="mx-auto w-full max-w-[240px] space-y-1.5 lg:mx-0">
                    <div class="flex items-center justify-between gap-2">
                      <span class="block text-[11px] font-semibold uppercase tracking-wide text-[#756358] dark:text-[#9CA3AF]">Preview</span>
                      <div class="inline-flex items-center rounded-lg border border-[#E7DCD4] bg-[#FAF6F3] p-0.5 dark:border-[#2F333E] dark:bg-[#101115]" role="group" aria-label="Edit poster in light or dark mode">
                        <button type="button" data-preview-mode="light" class="dw-kv-preview-mode-btn h-6 rounded-md px-2 text-[10px] font-semibold">Light</button>
                        <button type="button" data-preview-mode="dark" class="dw-kv-preview-mode-btn h-6 rounded-md px-2 text-[10px] font-semibold">Dark</button>
                      </div>
                    </div>
                    <button
                      type="button"
                      id="dw-kv-bg-preview"
                      aria-label="Open poster editor to customize background, text, backdrop and logo"
                      style="background-image: ${VERSE_BG_FALLBACK_GRADIENT};"
                      class="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-2xl border border-[#E7DCD4] text-center text-white shadow-md transition-transform hover:scale-[1.01] dark:border-[#2F333E]"
                    >
                      <img
                        id="dw-kv-bg-preview-img"
                        src="${DW.escapeHtml(previewSrc)}"
                        alt=""
                        style="object-position: ${L.bgX}% ${L.bgY}%; transform: scale(${L.bgScale}); transform-origin: ${L.bgX}% ${L.bgY}%;"
                        class="${previewSrc && curBg.type !== 'color' ? '' : 'hidden '}pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div id="dw-kv-bg-preview-tint" class="pointer-events-none absolute inset-0"></div>
                      <div class="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/25"></div>
                      <div
                        id="dw-kv-bg-preview-logo-wrap"
                        style="left: ${L.logoX}% ; top: ${L.logoY}%; transform: translate(-50%, -50%) scale(${L.logoScale});"
                        class="pointer-events-none absolute z-10"
                      >
                        <img id="dw-kv-bg-preview-logo" src="assets/logo1.png" alt="Daily Word" class="h-6 w-auto object-contain drop-shadow" />
                      </div>
                      <div
                        id="dw-kv-bg-preview-text-wrap"
                        style="left: ${L.textX}%; top: ${L.textY}%; transform: translate(-50%, -50%);"
                        class="pointer-events-none absolute z-10 flex w-[84%] flex-col items-center gap-1 rounded-xl border px-3 py-2.5"
                      >
                        <p id="dw-kv-bg-preview-quote" class="line-clamp-5 leading-snug">
                          ${DW.escapeHtml(cleanText ? `“${cleanText}”` : '“Select a Bible verse above to preview it on the poster.”')}
                        </p>
                        <p id="dw-kv-bg-preview-ref" class="font-bold">
                          ${DW.escapeHtml(`${keyReference()} (${state.keyVersion || 'NKJV'})`)}
                        </p>
                        <p id="dw-kv-bg-preview-label" class="font-bold tracking-[0.14em] opacity-95">
                          ${DW.escapeHtml(L.posterLabel || '')}
                        </p>
                      </div>
                      <p id="dw-kv-bg-preview-empty" class="${previewSrc || curBg.type === 'color' ? 'hidden ' : ''}pointer-events-none absolute bottom-2.5 left-0 right-0 z-10 text-[10px] font-medium text-[#fffaf4]/85">
                        No background chosen yet
                      </p>
                    </button>
                  </div>

                  <div class="min-w-0">
                    <div id="dw-kv-bg-svg-panel" class="${curBg.type === 'svg' ? '' : 'hidden '}space-y-2.5">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <p id="dw-kv-svg-count" class="text-xs text-[#756358] dark:text-[#9CA3AF]">
                          Pick an illustrated SVG background scene (${visibleCatalog.length} of ${yearCatalog.length} Bible day scenes).
                        </p>
                        <div class="flex flex-wrap items-center gap-1.5">
                          <select id="dw-kv-svg-month" aria-label="Filter SVG backgrounds by month" class="h-8 rounded-lg border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">
                            <option value="0" ${galleryMonth === 0 ? 'selected' : ''}>All 365 days (Jan–Dec)</option>
                            ${DW.MONTHS.map(function (m, idx) {
                              return `<option value="${idx + 1}" ${galleryMonth === idx + 1 ? 'selected' : ''}>${DW.escapeHtml(m)}</option>`;
                            }).join('')}
                          </select>
                          <button type="button" id="dw-kv-svg-match-day" class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#FB923C] dark:hover:bg-[#22252D]">
                            ${DW.icon('sparkles', 'h-3 w-3')}
                            <span>Match ${DW.escapeHtml(`${DW.MONTHS[currentMonth - 1]} ${currentDay}`)}</span>
                          </button>
                        </div>
                      </div>
                      <div id="dw-kv-bg-svg-grid" class="grid max-h-[340px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                        ${visibleCatalog.map(function (entry) {
                          const thumb = getSvgSceneDataUrl(entry.scene, 140, 175, entry.day, entry.month);
                          const selected =
                            curBg.type === 'svg' &&
                            curBg.scene === entry.scene &&
                            (curBg.dayNumber > 0 ? curBg.dayNumber === entry.day : true);
                          const titleLabel = `${entry.ref} · ${getSceneLabel(entry.scene)}`;
                          return `
                            <button
                              type="button"
                              data-scene="${DW.escapeHtml(entry.scene)}"
                              data-day="${entry.day}"
                              data-ref="${DW.escapeHtml(entry.ref)}"
                              data-datelabel="${DW.escapeHtml(entry.dateLabel)}"
                              aria-pressed="${selected ? 'true' : 'false'}"
                              title="${DW.escapeHtml(`${titleLabel} (${entry.dateLabel})`)}"
                              class="dw-kv-svg-opt group overflow-hidden rounded-xl border text-left transition-all ${
                                selected
                                  ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/35 dark:border-[#FB923C] dark:ring-[#FB923C]/40'
                                  : 'border-[#E7DCD4] hover:border-[#C5A894] dark:border-[#2F333E] dark:hover:border-[#4B5563]'
                              }"
                            >
                              <div class="aspect-[4/5] w-full overflow-hidden bg-[#1D120C]">
                                ${thumb ? `<img src="${thumb}" alt="${DW.escapeHtml(`${titleLabel} — ${entry.dateLabel}`)}" loading="lazy" class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105" />` : ''}
                              </div>
                              <div class="bg-[#FAF6F3] px-2 py-1.5 dark:bg-[#101115]">
                                <span class="block truncate text-[10px] font-bold text-[#23150E] dark:text-[#F4F5F7]">
                                  ${DW.escapeHtml(titleLabel)}
                                </span>
                                <span class="block truncate text-[10px] font-medium text-[#756358] dark:text-[#9CA3AF]">
                                  ${DW.escapeHtml(entry.dateLabel)}
                                </span>
                              </div>
                            </button>
                          `;
                        }).join('')}
                      </div>
                    </div>

                    <div id="dw-kv-bg-image-panel" class="${curBg.type === 'image' ? '' : 'hidden '}space-y-3">
                      <label class="block space-y-1.5">
                        <span class="flex items-center gap-1.5 text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                          ${DW.icon('upload', 'h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]')}
                          <span>Choose background image from your device (JPG, PNG or WEBP, up to 8 MB)</span>
                        </span>
                        <input
                          type="file"
                          id="dw-kv-bg-file"
                          accept="image/jpeg,image/png,image/webp"
                          class="block w-full cursor-pointer rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 py-2 text-xs text-[#23150E] file:mr-3 file:rounded-lg file:border-0 file:bg-[#8B3A0E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#702D09] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:file:bg-[#EA6A2C]"
                        />
                      </label>
                      <div class="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          id="dw-kv-open-editor-upload"
                          class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                        >
                          ${DW.icon('sliders-horizontal', 'h-3.5 w-3.5')}
                          <span>Resize background &amp; style text / backdrop</span>
                        </button>
                      </div>
                      <p class="text-xs leading-relaxed text-[#756358] dark:text-[#9CA3AF]">
                        The image is uploaded to Daily Word storage when you save draft or publish this study, and becomes the Verse of the Day poster background for ${DW.escapeHtml(selectedDate)}.
                      </p>
                    </div>

                    <div id="dw-kv-bg-color-panel" class="${curBg.type === 'color' ? '' : 'hidden '}space-y-3">
                      <div class="flex items-center justify-between">
                        <span class="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">Choose solid background color</span>
                        <span id="dw-kv-bg-color-hex" class="font-mono text-xs font-bold text-[#8B3A0E] dark:text-[#FB923C]">${DW.escapeHtml(normalizeHexColor(curBg.color, '#542407').toUpperCase())}</span>
                      </div>
                      <div class="grid grid-cols-4 gap-2 sm:grid-cols-8">
                        ${BG_COLOR_SWATCHES.map(function (hex) {
                          return `<button type="button" data-color="${hex}" aria-label="Color ${hex}" style="background:${hex}" class="dw-kv-color-swatch h-9 w-full rounded-xl border border-black/15 dark:border-white/25"></button>`;
                        }).join('')}
                      </div>
                      <div class="flex flex-wrap items-center gap-2.5 pt-1">
                        <label class="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7]">
                          <input type="color" id="dw-kv-bg-color-input" value="${DW.escapeHtml(normalizeHexColor(curBg.color, '#542407'))}" class="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0" />
                          <span>Custom picker</span>
                        </label>
                        <button
                          type="button"
                          id="dw-kv-open-editor-color"
                          class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                        >
                          ${DW.icon('sliders-horizontal', 'h-3.5 w-3.5')}
                          <span>Edit text, backdrop &amp; logo</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          `;
        } else if (activeStep.id === 'studyReflection') {
          innerHtml = renderFormattedTextareaHtml(
            'studyReflection',
            'Study reflection',
            12,
            'Write your study reflection for this chapter...',
            'Main teaching and spiritual insights drawn from the passage.'
          );
        } else if (activeStep.id === 'questions') {
          innerHtml = renderFormattedTextareaHtml(
            'questions',
            'Questions for reflection',
            10,
            'Select lines and use Auto #, Pick №, H Heading, or Unnumber in the toolbar.',
            'Select lines to make them Headings, Auto-number, Pick a number, or Unnumber.'
          );
        } else if (activeStep.id === 'application') {
          innerHtml = renderFormattedTextareaHtml(
            'application',
            'Practical application',
            10,
            'Select text or lines to add Headings (H), pick numbers (1., 2.), or Unnumber notes.',
            'Use Heading (H), Auto #, Pick №, or Unnumber so headings and plain points stay unnumbered.'
          );
        } else if (activeStep.id === 'prayer') {
          innerHtml = renderFormattedTextareaHtml(
            'prayer',
            'Prayer point',
            10,
            'Write a prayer point based on this chapter...',
            'Use Heading (H), Auto #, Pick №, or Unnumber to organize prayer points clearly.'
          );
        }

        const animClass = animate ? (state.slideDirection > 0 ? 'dw-anim-slide-next' : 'dw-anim-slide-prev') : '';
        cardWrap.innerHTML = `
          <fieldset class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115] sm:p-6 ${animClass}">
            <legend class="px-2 font-display text-xs font-bold tracking-wide text-[#8B3A0E] uppercase dark:text-[#FB923C]">
              Step ${safeIdx + 1} of ${STUDY_STEPS.length} · ${DW.escapeHtml(activeStep.label)}
            </legend>
            <div class="mt-2">${innerHtml}</div>
          </fieldset>
        `;
        DW.renderIcons();

        if (activeStep.id === 'keyVerse') {
          const bookSel = document.getElementById('dw-kv-book');
          const chSel = document.getElementById('dw-kv-chapter');
          const vSel = document.getElementById('dw-kv-verse');
          const verSel = document.getElementById('dw-kv-version');

          if (bookSel) {
            bookSel.addEventListener('change', function (e) {
              state.keyBook = e.target.value;
              state.keyChapter = 1;
              state.keyVerse = 1;
              renderActiveStepCard(false);
              fetchKeyVerseChapter(state.keyVersion, state.keyBook, 1, 1, false);
            });
          }
          if (chSel) {
            chSel.addEventListener('change', function (e) {
              state.keyChapter = Number(e.target.value);
              state.keyVerse = 1;
              renderActiveStepCard(false);
              fetchKeyVerseChapter(state.keyVersion, state.keyBook, state.keyChapter, 1, false);
            });
          }
          if (vSel) {
            vSel.addEventListener('change', function (e) {
              const nextV = Number(e.target.value);
              state.keyVerse = nextV;
              const found = state.availableVerses.find(function (v) { return v.number === nextV; });
              if (found) state.keyVerseText = found.text;
              const lbl = document.getElementById('dw-kv-text-label');
              const ta = document.getElementById('dw-kv-text');
              if (lbl) lbl.textContent = `Key verse text (${keyReference()} · ${state.keyVersion})`;
              if (ta) ta.value = state.keyVerseText;
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          if (verSel) {
            verSel.addEventListener('change', function (e) {
              state.keyVersion = e.target.value;
              fetchKeyVerseChapter(state.keyVersion, state.keyBook, state.keyChapter, state.keyVerse, false);
            });
          }

          const modeSvgBtn = document.getElementById('dw-kv-bg-mode-svg');
          const modeImgBtn = document.getElementById('dw-kv-bg-mode-image');
          const modeColorBtn = document.getElementById('dw-kv-bg-mode-color');
          const clearBgBtn = document.getElementById('dw-kv-bg-clear');
          const bgFileInput = document.getElementById('dw-kv-bg-file');
          const bgColorInput = document.getElementById('dw-kv-bg-color-input');

          if (modeSvgBtn) {
            modeSvgBtn.addEventListener('click', function () {
              const cur = activeBgState();
              if (cur.type === 'svg') return;
              cur.type = 'svg';
              cur.status = cur.scene
                ? `Selected SVG scene: ${getSceneLabel(cur.scene)}`
                : 'Choose one of the SVG scenes below.';
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          if (modeImgBtn) {
            modeImgBtn.addEventListener('click', function () {
              const cur = activeBgState();
              if (cur.type === 'image') return;
              cur.type = 'image';
              cur.status = cur.file
                ? `Selected image ready to upload: ${cur.file.name}`
                : cur.imageUrl
                  ? 'Current uploaded background image for this date.'
                  : 'Choose a JPG, PNG or WEBP image from your device.';
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          if (modeColorBtn) {
            modeColorBtn.addEventListener('click', function () {
              const cur = activeBgState();
              if (cur.type === 'color') return;
              cur.type = 'color';
              cur.color = normalizeHexColor(cur.color || cur.layout.bgColor, '#542407');
              cur.layout.bgColor = cur.color;
              cur.cleared = false;
              cur.status = `Solid background color (${cur.color.toUpperCase()})`;
              seedOtherModeBackgroundIfEmpty(activeBgModeKey());
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          if (clearBgBtn) {
            clearBgBtn.addEventListener('click', function () {
              const cur = activeBgState();
              cur.previewUrl = '';
              cur.file = null;
              cur.imageUrl = '';
              cur.scene = '';
              cur.type = 'svg';
              cur.cleared = true;
              cur.status = 'Background cleared. Choose an SVG scene, upload an image, or pick a solid color.';
              cleanupUnusedBlobUrls();
              if (bgFileInput) bgFileInput.value = '';
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          const svgMonthSel = document.getElementById('dw-kv-svg-month');
          const svgMatchBtn = document.getElementById('dw-kv-svg-match-day');
          const svgGridEl = document.getElementById('dw-kv-bg-svg-grid');

          function rebuildInlineSvgGrid() {
            if (!svgGridEl) return;
            const catalog = getYearSvgCatalog();
            const filterM = Number(state.svgGalleryMonth || 0);
            const list = filterM > 0
              ? catalog.filter(function (item) { return item.month === filterM; })
              : catalog;
            const curBg = activeBgState();
            const countEl = document.getElementById('dw-kv-svg-count');
            if (countEl) {
              countEl.textContent = `Pick an illustrated SVG background scene (${list.length} of ${catalog.length} Bible day scenes).`;
            }
            svgGridEl.innerHTML = list.map(function (entry) {
              const thumb = getSvgSceneDataUrl(entry.scene, 140, 175, entry.day, entry.month);
              const selected =
                curBg.type === 'svg' &&
                curBg.scene === entry.scene &&
                (curBg.dayNumber > 0 ? curBg.dayNumber === entry.day : true);
              const titleLabel = `${entry.ref} · ${getSceneLabel(entry.scene)}`;
              return `
                <button
                  type="button"
                  data-scene="${DW.escapeHtml(entry.scene)}"
                  data-day="${entry.day}"
                  data-ref="${DW.escapeHtml(entry.ref)}"
                  data-datelabel="${DW.escapeHtml(entry.dateLabel)}"
                  aria-pressed="${selected ? 'true' : 'false'}"
                  title="${DW.escapeHtml(`${titleLabel} (${entry.dateLabel})`)}"
                  class="dw-kv-svg-opt group overflow-hidden rounded-xl border text-left transition-all ${
                    selected
                      ? 'border-[#8B3A0E] ring-2 ring-[#8B3A0E]/35 dark:border-[#FB923C] dark:ring-[#FB923C]/40'
                      : 'border-[#E7DCD4] hover:border-[#C5A894] dark:border-[#2F333E] dark:hover:border-[#4B5563]'
                  }"
                >
                  <div class="aspect-[4/5] w-full overflow-hidden bg-[#1D120C]">
                    ${thumb ? `<img src="${thumb}" alt="${DW.escapeHtml(`${titleLabel} — ${entry.dateLabel}`)}" loading="lazy" class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105" />` : ''}
                  </div>
                  <div class="bg-[#FAF6F3] px-2 py-1.5 dark:bg-[#101115]">
                    <span class="block truncate text-[10px] font-bold text-[#23150E] dark:text-[#F4F5F7]">
                      ${DW.escapeHtml(titleLabel)}
                    </span>
                    <span class="block truncate text-[10px] font-medium text-[#756358] dark:text-[#9CA3AF]">
                      ${DW.escapeHtml(entry.dateLabel)}
                    </span>
                  </div>
                </button>
              `;
            }).join('');
          }

          if (svgMonthSel) {
            svgMonthSel.addEventListener('change', function (e) {
              state.svgGalleryMonth = Number(e.target.value || 0);
              rebuildInlineSvgGrid();
            });
          }
          if (svgMatchBtn) {
            svgMatchBtn.addEventListener('click', function () {
              const { planDetails, currentMonth } = dateParts();
              const entry = getCatalogEntryForDay(planDetails && planDetails.dayNumber);
              if (!entry) return;
              state.svgGalleryMonth = currentMonth;
              if (svgMonthSel) svgMonthSel.value = String(currentMonth);
              const cur = activeBgState();
              cur.type = 'svg';
              cur.scene = entry.scene;
              cur.dayNumber = entry.day;
              cur.cleared = false;
              cur.status = `Matched ${entry.ref} · ${getSceneLabel(entry.scene)} (${entry.dateLabel})`;
              seedOtherModeBackgroundIfEmpty(activeBgModeKey());
              rebuildInlineSvgGrid();
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          if (svgGridEl) {
            svgGridEl.addEventListener('click', function (e) {
              const btn = e.target && e.target.closest ? e.target.closest('.dw-kv-svg-opt') : null;
              if (!btn) return;
              const scene = btn.getAttribute('data-scene');
              if (!scene) return;
              const dayNum = Number(btn.getAttribute('data-day') || 0);
              const ref = btn.getAttribute('data-ref') || '';
              const dateLbl = btn.getAttribute('data-datelabel') || '';
              const cur = activeBgState();
              cur.type = 'svg';
              cur.scene = scene;
              cur.dayNumber = dayNum;
              cur.cleared = false;
              cur.status = ref && dateLbl
                ? `Selected SVG: ${ref} · ${getSceneLabel(scene)} (${dateLbl})`
                : `Selected SVG scene: ${getSceneLabel(scene)}`;
              seedOtherModeBackgroundIfEmpty(activeBgModeKey());
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          document.querySelectorAll('.dw-kv-color-swatch').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const hex = normalizeHexColor(btn.getAttribute('data-color'), '#542407');
              const cur = activeBgState();
              cur.type = 'color';
              cur.color = hex;
              cur.layout.bgColor = hex;
              cur.cleared = false;
              cur.status = `Solid background color (${hex.toUpperCase()})`;
              seedOtherModeBackgroundIfEmpty(activeBgModeKey());
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          });
          if (bgColorInput) {
            bgColorInput.addEventListener('input', function (e) {
              const hex = normalizeHexColor(e.target.value, '#542407');
              const cur = activeBgState();
              cur.type = 'color';
              cur.color = hex;
              cur.layout.bgColor = hex;
              cur.cleared = false;
              cur.status = `Solid background color (${hex.toUpperCase()})`;
              seedOtherModeBackgroundIfEmpty(activeBgModeKey());
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          document.querySelectorAll('.dw-kv-preview-mode-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
              state.previewAppearance = btn.getAttribute('data-preview-mode') === 'light' ? 'light' : 'dark';
              if (bgFileInput) bgFileInput.value = '';
              updateVerseBgPreviewDom();
            });
          });

          const openEditorBtn = document.getElementById('dw-kv-open-editor');
          const openEditorUploadBtn = document.getElementById('dw-kv-open-editor-upload');
          const openEditorColorBtn = document.getElementById('dw-kv-open-editor-color');
          const previewCardBtn = document.getElementById('dw-kv-bg-preview');
          if (openEditorBtn) {
            openEditorBtn.addEventListener('click', function () { openPosterEditorModal('bg'); });
          }
          if (openEditorUploadBtn) {
            openEditorUploadBtn.addEventListener('click', function () { openPosterEditorModal('bg'); });
          }
          if (openEditorColorBtn) {
            openEditorColorBtn.addEventListener('click', function () { openPosterEditorModal('text'); });
          }
          if (previewCardBtn) {
            previewCardBtn.addEventListener('click', function () { openPosterEditorModal('bg'); });
          }

          if (bgFileInput) {
            bgFileInput.addEventListener('change', function (e) {
              const file = e.target.files && e.target.files[0];
              if (!file) return;
              const cur = activeBgState();
              if (VERSE_BG_MIME_TYPES.indexOf(file.type) === -1 || file.size > VERSE_BG_MAX_BYTES) {
                cur.status = 'Choose a JPG, PNG or WEBP image no larger than 8 MB.';
                e.target.value = '';
                updateVerseBgPreviewDom();
                return;
              }
              cur.previewUrl = createTrackedPreviewUrl(file);
              cur.file = file;
              cur.type = 'image';
              cur.cleared = false;
              cur.status = `Selected "${file.name}". Customize poster or save/publish.`;
              seedOtherModeBackgroundIfEmpty(activeBgModeKey());
              cleanupUnusedBlobUrls();
              updateVerseBgPreviewDom();
              updateStepperIndicators();
            });
          }
          updateVerseBgPreviewDom();
        } else {
          const key = activeStep.id;
          const ta = document.getElementById(`study-field-${key}`);
          const boldBtn = document.getElementById(`dw-fmt-bold-${key}`);
          const italicBtn = document.getElementById(`dw-fmt-italic-${key}`);
          const colorInput = document.getElementById(`dw-fmt-color-${key}`);
          const headingBtn = document.getElementById(`dw-fmt-heading-${key}`);
          const autoNumBtn = document.getElementById(`dw-fmt-autonum-${key}`);
          const pickNumSel = document.getElementById(`dw-fmt-picknum-${key}`);
          const unnumBtn = document.getElementById(`dw-fmt-unnum-${key}`);

          if (boldBtn) {
            boldBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
            boldBtn.addEventListener('click', function () { insertMarkup(key, '**', '**'); });
          }
          if (italicBtn) {
            italicBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
            italicBtn.addEventListener('click', function () { insertMarkup(key, '*', '*'); });
          }
          if (colorInput) {
            colorInput.addEventListener('change', function (e) {
              insertMarkup(key, `[[color:${e.target.value}]]`, '[[/color]]');
            });
          }
          if (headingBtn) {
            headingBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
            headingBtn.addEventListener('click', function () { applyStructureEdit(key, 'heading'); });
          }
          if (autoNumBtn) {
            autoNumBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
            autoNumBtn.addEventListener('click', function () { applyStructureEdit(key, 'autoNumber'); });
          }
          if (pickNumSel) {
            pickNumSel.addEventListener('change', function (e) {
              const numVal = Number(e.target.value);
              if (numVal > 0) applyStructureEdit(key, 'pickNumber', numVal);
              e.target.value = '';
            });
          }
          if (unnumBtn) {
            unnumBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
            unnumBtn.addEventListener('click', function () { applyStructureEdit(key, 'unnumber'); });
          }
          if (ta) {
            ta.addEventListener('input', function (e) {
              state[key] = e.target.value;
              updateStepperIndicators();
            });
            ta.addEventListener('keydown', function (e) {
              if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
              const k = e.key.toLowerCase();
              if (k !== 'b' && k !== 'i') return;
              if ((ta.selectionStart ?? 0) === (ta.selectionEnd ?? 0)) return;
              e.preventDefault();
              if (k === 'b') insertMarkup(key, '**', '**');
              if (k === 'i') insertMarkup(key, '*', '*');
            });
          }
        }
      }

      function goToStep(nextIndex) {
        const clamped = Math.max(0, Math.min(STUDY_STEPS.length - 1, nextIndex));
        if (clamped === state.activeStepIndex) return;
        state.slideDirection = clamped > state.activeStepIndex ? 1 : -1;
        state.activeStepIndex = clamped;
        renderActiveStepCard(true);
      }

      async function getAdminBibleBooks(version) {
        if (!bibleCache.books[version]) {
          const result = await DW.bibleRequest({
            action: 'books',
            bibleId: DW.BIBLE_TRANSLATIONS[version].id,
          });
          bibleCache.books[version] = DW.responseArray(result);
        }
        return bibleCache.books[version];
      }

      async function getAdminBibleChapters(version, bookId) {
        const key = `${version}|${bookId}`;
        if (!bibleCache.chapters[key]) {
          const result = await DW.bibleRequest({
            action: 'chapters',
            bibleId: DW.BIBLE_TRANSLATIONS[version].id,
            bookId: bookId,
          });
          bibleCache.chapters[key] = DW.responseArray(result).filter(function (x) {
            const num = String(x.number || x.id || '').toLowerCase();
            return num !== 'intro' && num.split('.').pop() !== '0';
          });
        }
        return bibleCache.chapters[key];
      }

      function adminChapterNumber(chapter) {
        if (chapter && chapter.number) return String(chapter.number);
        const m = String((chapter && chapter.id) || '').match(/\.(\d+)$/);
        return m ? m[1] : '';
      }

      async function fetchKeyVerseChapter(version, bookName, chapterNo, wantedVerse, silent) {
        const reqId = ++verseRequestSeq;
        state.loadingVerses = true;
        if (!silent) state.keyVerseText = 'Loading selected chapter…';
        if (STUDY_STEPS[state.activeStepIndex].id === 'keyVerse') renderActiveStepCard(false);

        try {
          const books = await getAdminBibleBooks(version);
          if (reqId !== verseRequestSeq || !alive) return;

          const normAdminBookName = function (name) {
            let clean = String(name || '')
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
          };
          const normTarget = normAdminBookName(bookName);
          const targetBook = books.find(function (x) {
            return normAdminBookName(x.name) === normTarget;
          });
          if (!targetBook) throw new Error('This book is not available in the selected translation.');

          const chapters = await getAdminBibleChapters(version, targetBook.id);
          if (reqId !== verseRequestSeq || !alive) return;

          const targetChapter = chapters.find(function (x) {
            return Number(adminChapterNumber(x)) === chapterNo;
          });
          if (!targetChapter) throw new Error('The selected chapter could not be found.');

          const cacheKey = `${version}|${targetChapter.id}`;
          let data = bibleCache.chapterContent[cacheKey];
          if (!data) {
            const result = await DW.bibleRequest({
              action: 'chapter',
              bibleId: DW.BIBLE_TRANSLATIONS[version].id,
              chapterId: targetChapter.id,
            });
            data = DW.responseObject(result);
            bibleCache.chapterContent[cacheKey] = data;
          }
          if (reqId !== verseRequestSeq || !alive) return;

          const doc = new DOMParser().parseFromString(String(data.content || ''), 'text/html');
          const markers = Array.from(doc.querySelectorAll('span.v,span.verse-number,sup.verse-number'));

          const verses = markers
            .map(function (marker, index) {
              let value = '';
              try {
                const parent = marker.parentElement;
                if (parent) {
                  const range = doc.createRange();
                  range.setStartAfter(marker);
                  const nextInParent = markers
                    .slice(index + 1)
                    .find(function (item) { return item.parentElement === parent; });
                  if (nextInParent) range.setEndBefore(nextInParent);
                  else range.setEnd(parent, parent.childNodes.length);
                  value = range.toString().replace(/\s+/g, ' ').trim();
                }
              } catch {
                // ignore DOM range errors
              }
              return {
                number: Number((marker.getAttribute('data-number') || marker.textContent || '').trim()),
                text: value,
              };
            })
            .filter(function (x) {
              return Number.isInteger(x.number) && x.number > 0 && x.text;
            });

          if (!verses.length) throw new Error('Verse numbers could not be read from this chapter.');

          state.availableVerses = verses;
          const picked = verses.find(function (v) { return v.number === wantedVerse; }) || verses[0];
          state.keyVerse = picked.number;
          if (!silent) {
            state.keyVerseText = picked.text || 'The selected verse text is unavailable.';
          }
        } catch (err) {
          if (reqId !== verseRequestSeq || !alive) return;
          const msg = err instanceof Error ? err.message : 'Unable to load verse.';
          state.availableVerses = [];
          if (!silent) state.keyVerseText = `Unable to load this verse: ${msg}`;
          ctx.onNotice(`Key verse could not load: ${msg}`, true);
        } finally {
          if (reqId === verseRequestSeq && alive) {
            state.loadingVerses = false;
            if (STUDY_STEPS[state.activeStepIndex].id === 'keyVerse') renderActiveStepCard(false);
            updateStepperIndicators();
            if (!dirtyGuardReady) markCleanSnapshot();
          }
        }
      }

      async function loadMonthProgress(monthNum) {
        state.monthProgressError = '';
        state.monthStats = null;
        renderMonthProgress();
        const start = `${DW.PLAN_YEAR}-${String(monthNum).padStart(2, '0')}-01`;
        const total = DW.daysInPlanMonth(monthNum);
        const end = `${DW.PLAN_YEAR}-${String(monthNum).padStart(2, '0')}-${String(total).padStart(2, '0')}`;
        try {
          const { data, error } = await DW.sb
            .from('daily_studies')
            .select('study_date,published')
            .gte('study_date', start)
            .lte('study_date', end);
          if (error) throw error;
          if (!alive) return;
          const rows = data || [];
          const publishedCount = rows.filter(function (x) { return x.published; }).length;
          const draftsCount = rows.filter(function (x) { return !x.published; }).length;
          const emptyCount = Math.max(0, total - rows.length);
          const percent = Math.round((rows.length / total) * 100);
          state.monthStats = {
            published: publishedCount,
            drafts: draftsCount,
            empty: emptyCount,
            total: total,
            percent: percent,
          };
          renderMonthProgress();
        } catch (err) {
          if (!alive) return;
          state.monthProgressError = `Month progress could not load: ${err instanceof Error ? err.message : 'Unknown error'}`;
          renderMonthProgress();
        }
      }

      function syncPlannerControls() {
        const { currentMonth, currentDay, daysCount, assignedChapter } = dateParts();
        const mSel = document.getElementById('dw-se-month');
        const dSel = document.getElementById('dw-se-day');
        const cSel = document.getElementById('dw-se-chapter');
        const prevBtn = document.getElementById('dw-se-date-prev');
        const nextBtn = document.getElementById('dw-se-date-next');

        if (mSel) mSel.value = String(currentMonth);
        if (dSel) {
          dSel.innerHTML = Array.from({ length: daysCount }, function (_, i) {
            return `<option value="${i + 1}" ${i + 1 === currentDay ? 'selected' : ''}>Day ${i + 1}</option>`;
          }).join('');
        }
        if (cSel) {
          cSel.innerHTML = `<option value="${DW.escapeHtml(assignedChapter)}">${DW.escapeHtml(assignedChapter)}</option>`;
        }
        if (prevBtn) prevBtn.disabled = selectedDate === `${DW.PLAN_YEAR}-01-01`;
        if (nextBtn) nextBtn.disabled = selectedDate === `${DW.PLAN_YEAR}-12-31`;
      }

      async function loadStudyForDate(date) {
        const reqId = ++loadRequestSeq;
        dirtyGuardReady = false;
        const plan = DW.studyPlanForDate(date);
        try {
          const [studyRes, bgRes] = await Promise.all([
            DW.sb
              .from('daily_studies')
              .select('*')
              .eq('study_date', date)
              .maybeSingle(),
            DW.sb
              .from('daily_word_site_settings')
              .select('setting_value')
              .eq('setting_key', verseBgSettingKey(date))
              .maybeSingle(),
          ]);
          if (reqId !== loadRequestSeq || !alive) return;
          if (studyRes.error) throw studyRes.error;

          const data = studyRes.data;
          const savedBg = !bgRes.error ? parseVerseBackgroundSetting(bgRes.data && bgRes.data.setting_value) : null;

          function hydrateModeFromSaved(savedNode) {
            const mode = createEmptyBgModeState();
            const fallbackEntry = plan && plan.dayNumber ? getCatalogEntryForDay(plan.dayNumber) : null;
            if (!savedNode) {
              if (fallbackEntry) {
                mode.type = 'svg';
                mode.scene = fallbackEntry.scene;
                mode.dayNumber = fallbackEntry.day;
                mode.status = `Auto-matched: ${fallbackEntry.ref} · ${getSceneLabel(fallbackEntry.scene)} (${fallbackEntry.dateLabel})`;
              }
              return mode;
            }
            mode.layout = savedNode.layout ? normalizePosterLayout(savedNode.layout) : cloneDefaultPosterLayout();
            if (savedNode.type === 'svg' && savedNode.scene) {
              mode.type = 'svg';
              mode.scene = savedNode.scene;
              mode.dayNumber = Number(savedNode.dayNumber || (fallbackEntry && fallbackEntry.day) || 0);
              const matchedEntry = getCatalogEntryForDay(mode.dayNumber);
              mode.color = mode.layout.bgColor || '#542407';
              mode.status = matchedEntry
                ? `Saved SVG: ${matchedEntry.ref} · ${getSceneLabel(savedNode.scene)} (${matchedEntry.dateLabel})`
                : `Saved SVG scene: ${getSceneLabel(savedNode.scene)}`;
            } else if (savedNode.type === 'image' && savedNode.url) {
              mode.type = 'image';
              mode.imageUrl = savedNode.url;
              mode.color = mode.layout.bgColor || '#542407';
              mode.status = 'Current uploaded background image for this date.';
            } else if (savedNode.type === 'color' && savedNode.color) {
              mode.type = 'color';
              mode.color = normalizeHexColor(savedNode.color, '#542407');
              mode.layout.bgColor = mode.color;
              mode.status = `Saved solid color (${mode.color.toUpperCase()}) for this date.`;
            }
            return mode;
          }

          revokeAllBlobUrls();
          state.svgGalleryMonth = plan ? plan.mi + 1 : dateParts().currentMonth;
          state.bgModes.dark = hydrateModeFromSaved(savedBg && savedBg.modes && savedBg.modes.dark);
          state.bgModes.light = hydrateModeFromSaved(savedBg && savedBg.modes && savedBg.modes.light);

          state.fullPasteText = '';
          state.pasteStatus = 'Your existing fields will be replaced when you auto-fill.';
          const pasteArea = document.getElementById('dw-se-paste-area');
          const pasteStatusEl = document.getElementById('dw-se-paste-status');
          if (pasteArea) pasteArea.value = '';
          if (pasteStatusEl) pasteStatusEl.textContent = state.pasteStatus;

          state.slideDirection = 1;
          state.activeStepIndex = 0;

          if (!data) {
            state.introduction = '';
            state.background = '';
            state.studyReflection = '';
            state.questions = '';
            state.application = '';
            state.prayer = '';
            state.published = false;
            state.statusLabel = 'Not published';
            const parsed = DW.parseChapterReference(plan && plan.chapter) || {
              book: 'Genesis',
              chapter: 1,
              verse: 1,
            };
            state.keyBook = parsed.book;
            state.keyChapter = parsed.chapter;
            state.keyVerse = 1;
            state.keyVersion = 'NKJV';
            state.keyVerseText = '';
            renderStatusLabel();
            renderActionsBar();
            renderActiveStepCard(false);
            fetchKeyVerseChapter('NKJV', parsed.book, parsed.chapter, 1, false);
            return;
          }

          state.introduction = data.introduction || '';
          state.background = data.background || '';
          state.studyReflection = data.study_reflection || '';
          state.questions = Array.isArray(data.reflection_questions)
            ? data.reflection_questions.join('\n')
            : '';
          state.application = data.application || '';
          state.prayer = data.prayer_point || '';
          state.published = Boolean(data.published);
          state.statusLabel = data.published
            ? `Published · scheduled for ${date}`
            : 'Draft · private';

          const parsed = DW.parseChapterReference(data.key_verse_reference) || {
            book: 'Genesis',
            chapter: 1,
            verse: 1,
          };
          const version = typeof DW.normalizeBibleVersionKey === 'function'
            ? DW.normalizeBibleVersionKey(data.key_verse_version)
            : (DW.BIBLE_TRANSLATIONS[data.key_verse_version]
                ? data.key_verse_version
                : 'NKJV');
          state.keyBook = parsed.book;
          state.keyChapter = parsed.chapter;
          state.keyVerse = parsed.verse;
          state.keyVersion = version;
          state.keyVerseText = data.key_verse_text || '';
          renderStatusLabel();
          renderActionsBar();
          renderActiveStepCard(false);
          fetchKeyVerseChapter(version, parsed.book, parsed.chapter, parsed.verse, true);
        } catch (err) {
          if (reqId === loadRequestSeq && alive) {
            ctx.onNotice(
              `Could not load this daily study: ${err instanceof Error ? err.message : 'Error'}`,
              true
            );
          }
        }
      }

      function selectDate(nextDate, forceSwitch) {
        if (!nextDate || nextDate === selectedDate) {
          syncPlannerControls();
          return;
        }
        if (!forceSwitch) {
          const ok = guardDiscardChanges(function () {
            selectDate(nextDate, true);
          });
          if (!ok) {
            syncPlannerControls();
            return;
          }
        }
        const prevMonth = dateParts().currentMonth;
        selectedDate = nextDate;
        ctx.onSelectDate(nextDate);
        syncPlannerControls();
        loadStudyForDate(nextDate);
        const nextMonth = dateParts().currentMonth;
        if (nextMonth !== prevMonth) loadMonthProgress(nextMonth);
      }

      async function handleAutoFill() {
        const raw = state.fullPasteText.trim();
        const pasteStatusEl = document.getElementById('dw-se-paste-status');
        function setStatus(msg) {
          state.pasteStatus = msg;
          if (pasteStatusEl) pasteStatusEl.textContent = msg;
        }
        if (!raw) {
          setStatus('Paste your complete study first.');
          return;
        }
        const parts = DW.parsePastedStudy(raw);
        let filledCount = 0;
        if (parts.introduction) { state.introduction = parts.introduction; filledCount++; }
        if (parts.background) { state.background = parts.background; filledCount++; }
        if (parts.reflection) { state.studyReflection = parts.reflection; filledCount++; }
        if (parts.questions) { state.questions = DW.cleanPastedList(parts.questions); filledCount++; }
        if (parts.application) { state.application = DW.cleanPastedList(parts.application); filledCount++; }
        if (parts.prayer) { state.prayer = DW.cleanPastedList(parts.prayer); filledCount++; }

        if (!filledCount && !parts.keyVerse) {
          setStatus('No recognised section headings found. Use the headings shown in the placeholder.');
          return;
        }

        if (parts.keyVerse) {
          const refMatch = parts.keyVerse.match(/([1-3]?\s*[A-Za-z]+(?:\s+[A-Za-z]+){0,3})\s+(\d+)[:.](\d+)/);
          if (refMatch) {
            const parsedBook = refMatch[1].trim();
            const parsedChapter = Number(refMatch[2]);
            const parsedVerse = Number(refMatch[3]);
            const foundBook = DW.BIBLE_BOOKS.find(function (b) {
              return b[0].toLowerCase() === parsedBook.toLowerCase();
            });
            const matchedBook = (foundBook && foundBook[0]) || parsedBook;
            state.keyBook = matchedBook;
            state.keyChapter = parsedChapter;
            state.keyVerse = parsedVerse;
            state.keyVersion = 'NKJV';
            renderActiveStepCard(false);
            await fetchKeyVerseChapter('NKJV', matchedBook, parsedChapter, parsedVerse, false);
          } else {
            renderActiveStepCard(false);
            setStatus('Other sections were filled. Add a Bible reference such as Genesis 2:3 under KEY VERSE to select it automatically.');
            return;
          }
        } else {
          renderActiveStepCard(false);
        }

        setStatus(
          `Auto-filled ${filledCount}${
            parts.keyVerse
              ? ' sections, including the key verse.'
              : ' sections. Review the fields before saving.'
          }`
        );
      }

      async function saveStudy(publishNow) {
        const { planDetails, assignedChapter, currentMonth } = dateParts();
        if (!planDetails || !planDetails.chapter || !assignedChapter) {
          ctx.onNotice('Choose a valid date and assigned Bible chapter.', true);
          return;
        }

        const questionList = state.questions
          .split('\n')
          .map(function (x) { return x.trim(); })
          .filter(Boolean);

        const missingStepIds = [
          !state.introduction.trim() ? 'introduction' : null,
          !state.background.trim() ? 'background' : null,
          !keyReference().trim() || !cleanedKeyVerseText() || !hasSelectedBackground() ? 'keyVerse' : null,
          !state.studyReflection.trim() ? 'studyReflection' : null,
          !questionList.length ? 'questions' : null,
        ].filter(Boolean);

        if (publishNow && missingStepIds.length > 0) {
          const firstMissingIdx = STUDY_STEPS.findIndex(function (s) {
            return s.id === missingStepIds[0];
          });
          if (firstMissingIdx >= 0) goToStep(firstMissingIdx);
          ctx.onNotice(
            'Before publishing, complete the introduction, background, key verse and its background, study reflection and at least one reflection question.',
            true
          );
          return;
        }

        state.savingMode = publishNow ? 'publish' : 'draft';
        renderActionsBar();
        try {
          const uploadedByFile = new Map();
          for (const modeKey of ['dark', 'light']) {
            const m = state.bgModes[modeKey];
            if (m.type === 'image' && m.file) {
              let publicUrl = uploadedByFile.get(m.file);
              if (!publicUrl) {
                const safeName = m.file.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
                const path = `verse-backgrounds/${selectedDate}-${modeKey}-${Date.now()}-${safeName}`;
                const { error: uploadError } = await DW.sb.storage
                  .from('daily-word-site-assets')
                  .upload(path, m.file, {
                    cacheControl: '3600',
                    contentType: m.file.type,
                    upsert: false,
                  });
                if (uploadError) throw uploadError;

                const { data: pubData } = DW.sb.storage.from('daily-word-site-assets').getPublicUrl(path);
                publicUrl = pubData.publicUrl;
                uploadedByFile.set(m.file, publicUrl);
              }
              m.imageUrl = publicUrl;
              m.file = null;
              m.previewUrl = '';
              m.status = 'Uploaded background image saved for this date.';
            }
          }
          cleanupUnusedBlobUrls();

          const row = {
            study_date: selectedDate,
            chapter_reference: planDetails.chapter,
            introduction: state.introduction.trim(),
            background: state.background.trim(),
            key_verse_reference: keyReference().trim(),
            key_verse_text: cleanedKeyVerseText(),
            key_verse_version: state.keyVersion || 'NKJV',
            study_reflection: state.studyReflection.trim(),
            reflection_questions: questionList,
            application: state.application.trim(),
            prayer_point: state.prayer.trim(),
            published: publishNow,
            updated_by: ctx.adminUserId,
            updated_at: new Date().toISOString(),
          };

          const { error } = await DW.sb
            .from('daily_studies')
            .upsert(row, { onConflict: 'study_date' });
          if (error) throw error;

          function buildModePayload(m) {
            if (!m || !modeHasBackground(m)) return null;
            const normalizedLayout = normalizePosterLayout(Object.assign({}, m.layout, { bgColor: m.color }));
            if (m.type === 'svg' && m.scene) {
              return {
                type: 'svg',
                scene: m.scene,
                dayNumber: Number(m.dayNumber || (planDetails && planDetails.dayNumber) || 0) || 0,
                layout: normalizedLayout,
              };
            }
            if (m.type === 'image' && m.imageUrl) {
              return { type: 'image', url: m.imageUrl, layout: normalizedLayout };
            }
            if (m.type === 'color' && m.color) {
              return { type: 'color', color: normalizeHexColor(m.color, '#542407'), layout: normalizedLayout };
            }
            return null;
          }

          const darkPayload = buildModePayload(state.bgModes.dark);
          const lightPayload = buildModePayload(state.bgModes.light);
          const primaryPayload = darkPayload || lightPayload;
          const bgPayload = primaryPayload
            ? Object.assign({}, primaryPayload, {
                modes: {
                  dark: darkPayload || lightPayload,
                  light: lightPayload || darkPayload,
                },
              })
            : null;

          if (bgPayload) {
            const { error: bgError } = await DW.sb
              .from('daily_word_site_settings')
              .upsert(
                {
                  setting_key: verseBgSettingKey(selectedDate),
                  setting_value: JSON.stringify(bgPayload),
                  updated_by: ctx.adminUserId,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'setting_key' }
              );
            if (bgError) throw bgError;
            state.bgModes.dark.cleared = false;
            state.bgModes.light.cleared = false;
          } else if (state.bgModes.dark.cleared || state.bgModes.light.cleared) {
            const { error: delError } = await DW.sb
              .from('daily_word_site_settings')
              .delete()
              .eq('setting_key', verseBgSettingKey(selectedDate));
            if (delError) throw delError;
            state.bgModes.dark.cleared = false;
            state.bgModes.light.cleared = false;
          }

          if (STUDY_STEPS[state.activeStepIndex].id === 'keyVerse') {
            updateVerseBgPreviewDom();
          }
          updateStepperIndicators();

          state.published = publishNow;
          state.statusLabel = publishNow
            ? `Published · scheduled for ${selectedDate}`
            : 'Draft · private';
          markCleanSnapshot();
          renderStatusLabel();
          ctx.onNotice(
            publishNow
              ? `Study published and scheduled for ${selectedDate}. Members will only see it on that date (Africa/Lagos time).`
              : 'Study saved as a private draft.'
          );
          await loadMonthProgress(currentMonth);
          ctx.onStudiesChanged();
        } catch (err) {
          ctx.onNotice(
            `Daily study could not be saved: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        } finally {
          state.savingMode = null;
          if (alive) renderActionsBar();
        }
      }

      function handleOpenPreview() {
        const { assignedChapter } = dateParts();
        const formattedDate = new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString('en-NG', {
          timeZone: 'UTC',
          day: 'numeric',
          month: 'long',
        });

        function buildLivePreviewMode(m) {
          if (!m || !modeHasBackground(m)) return null;
          const { planDetails } = dateParts();
          const layout = normalizePosterLayout(Object.assign({}, m.layout, { bgColor: m.color }));
          return {
            type: m.type === 'image' ? 'image' : m.type === 'color' ? 'color' : 'svg',
            scene: m.scene || '',
            dayNumber: Number(m.dayNumber || (planDetails && planDetails.dayNumber) || 0) || 0,
            color: m.color || '#542407',
            imageUrl: m.previewUrl || m.imageUrl || '',
            layout: layout,
          };
        }
        const darkModePreview = buildLivePreviewMode(state.bgModes.dark);
        const lightModePreview = buildLivePreviewMode(state.bgModes.light);
        const primaryModePreview = darkModePreview || lightModePreview;
        const livePosterSetting = primaryModePreview
          ? Object.assign({}, primaryModePreview, {
              modes: {
                dark: darkModePreview || lightModePreview,
                light: lightModePreview || darkModePreview,
              },
            })
          : null;

        ctx.onOpenPreview(
          {
            study_date: selectedDate,
            introduction: state.introduction,
            background: state.background,
            key_verse_text: state.keyVerseText,
            key_verse_reference: keyReference(),
            key_verse_version: state.keyVersion,
            study_reflection: state.studyReflection,
            reflection_questions: state.questions
              .split('\n')
              .map(function (x) { return x.trim(); })
              .filter(Boolean),
            application: state.application,
            prayer_point: state.prayer,
          },
          `${formattedDate} · ${assignedChapter}`,
          { posterSetting: livePosterSetting }
        );
      }

      const { currentMonth, currentDay, daysCount, assignedChapter } = dateParts();
      const pastePlaceholder =
        'INTRODUCTION\n...\n\nBIBLICAL BACKGROUND\n...\n\nKEY VERSE\nGenesis 2:...\n\nSTUDY REFLECTION\n...\n\nQUESTIONS FOR REFLECTION\n1. ...\n2. ...\n\nPRACTICAL APPLICATION\n1. ...\n\nPRAYER POINT\n1. ...';

      container.innerHTML = `
        <div class="space-y-4 sm:space-y-5">
          <section class="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5 lg:p-6">
            <div class="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:gap-4 sm:pb-5">
              <div>
                <h2 class="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
                  Prepare a daily Bible study
                </h2>
                <p class="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
                  Choose a date and prepare its chapter-specific lesson. Published lessons remain scheduled for their assigned Africa/Lagos date.
                </p>
              </div>
              <span id="dw-se-status-badge" class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B3A0E] dark:text-[#FB923C]">
                ${DW.icon('book-open', 'h-3.5 w-3.5')}
                <span>${DW.escapeHtml(state.statusLabel)}</span>
              </span>
            </div>

            <div class="mt-4 grid grid-cols-[1.25fr_0.9fr_1.15fr] gap-2 sm:mt-5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Choose month</span>
                <select id="dw-se-month" class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:pl-3 sm:text-sm">
                  ${DW.MONTHS.map(function (m, idx) {
                    return `<option value="${idx + 1}" ${idx + 1 === currentMonth ? 'selected' : ''}>${DW.escapeHtml(m)}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Choose day</span>
                <select id="dw-se-day" class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-2 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:pl-3 sm:text-sm">
                  ${Array.from({ length: daysCount }, function (_, i) {
                    return `<option value="${i + 1}" ${i + 1 === currentDay ? 'selected' : ''}>Day ${i + 1}</option>`;
                  }).join('')}
                </select>
              </label>

              <label class="flex min-w-0 flex-col justify-end space-y-1">
                <span class="block truncate text-[10px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">Assigned chapter</span>
                <select id="dw-se-chapter" disabled class="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-[#F3ECE7] px-2.5 text-xs font-semibold text-[#542407] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] sm:h-10 sm:px-3 sm:text-sm">
                  <option value="${DW.escapeHtml(assignedChapter)}">${DW.escapeHtml(assignedChapter)}</option>
                </select>
              </label>

              <div class="col-span-3 flex items-center justify-between gap-2 pt-0.5 sm:col-span-1 sm:items-end sm:pt-0">
                <button type="button" id="dw-se-date-prev" class="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:flex-1 sm:gap-1.5 sm:px-3">
                  ${DW.icon('chevron-left', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                  <span class="sm:hidden">Prev</span>
                  <span class="hidden sm:inline">Previous</span>
                </button>
                <button type="button" id="dw-se-date-next" class="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:flex-1 sm:gap-1.5 sm:px-3">
                  <span>Next</span>
                  ${DW.icon('chevron-right', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                </button>
              </div>
            </div>

            <div id="dw-se-month-progress" class="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 leading-relaxed dark:border-[#262932] dark:bg-[#101115] sm:mt-5 sm:p-4"></div>

            <div class="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115] sm:mt-5 sm:p-5">
              <div>
                <h3 class="text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">Paste full study</h3>
                <p class="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">
                  Paste your complete study with its section headings. Content will be sorted into the fields below.
                </p>
              </div>
              <textarea
                id="dw-se-paste-area"
                rows="4"
                placeholder="${DW.escapeHtml(pastePlaceholder)}"
                class="mt-2.5 h-28 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 py-2 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:mt-3 sm:h-40 sm:px-3.5 sm:py-2.5 sm:text-sm"
              ></textarea>
              <div class="mt-3 flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <button type="button" id="dw-se-autofill-btn" class="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:w-auto">
                  ${DW.icon('wand-2', 'h-3.5 w-3.5')}
                  <span>Auto-fill study fields</span>
                </button>
                <span id="dw-se-paste-status" class="text-xs text-[#756358] dark:text-[#9CA3AF]" aria-live="polite">
                  ${DW.escapeHtml(state.pasteStatus)}
                </span>
              </div>
            </div>

            <form id="dw-se-form" class="mt-4 space-y-4 sm:mt-6 sm:space-y-6">
              <div class="space-y-3.5 sm:space-y-4">
                <div class="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115] sm:p-3.5">
                  <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                    <span id="dw-se-step-title" class="font-display text-xs font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7]"></span>
                    <span id="dw-se-completed-count" class="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]"></span>
                  </div>
                  <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                    ${STUDY_STEPS.map(function (step, idx) {
                      const spanClass = idx === STUDY_STEPS.length - 1 ? 'col-span-2 sm:col-span-1' : '';
                      return `
                        <button
                          type="button"
                          id="dw-se-step-btn-${idx}"
                          data-step-idx="${idx}"
                          aria-label="Go to step ${idx + 1}: ${DW.escapeHtml(step.label)}"
                          class="dw-se-step-btn ${spanClass} flex h-9 items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors"
                        >
                          <span class="truncate">${idx + 1}. ${DW.escapeHtml(step.shortLabel)}</span>
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>

                <div id="dw-se-step-card-wrap" class="overflow-hidden"></div>

                <div class="flex items-center justify-between gap-2 sm:gap-3">
                  <button type="button" id="dw-se-step-prev" class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:px-4">
                    ${DW.icon('chevron-left', 'h-4 w-4')}
                    <span>Previous</span>
                  </button>
                  <span id="dw-se-bottom-step" class="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]"></span>
                  <button type="button" id="dw-se-step-next" class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-45 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10 sm:px-4">
                    <span>Next</span>
                    ${DW.icon('chevron-right', 'h-4 w-4')}
                  </button>
                </div>
              </div>

              <div class="flex flex-col items-stretch justify-between gap-3.5 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F] sm:flex-row sm:items-center sm:gap-4 sm:pt-5">
                <label class="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                  <input type="checkbox" id="dw-se-publish-check" class="h-4 w-4 rounded border-[#D4C5BA] accent-[#8B3A0E] dark:accent-[#EA6A2C]" />
                  <span>Publish this study for everyone</span>
                </label>

                <div class="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
                  <button type="button" id="dw-se-preview-btn" class="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E7DCD4] bg-white px-2 text-[11px] font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm">
                    ${DW.icon('eye', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                    <span>Preview</span>
                  </button>
                  <button type="button" id="dw-se-save-draft" class="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2 text-[11px] font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm">
                    ${DW.icon('save', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                    <span>Save draft</span>
                  </button>
                  <button type="submit" id="dw-se-publish-btn" class="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#8B3A0E] px-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10 sm:gap-2 sm:px-5 sm:text-sm">
                    ${DW.icon('send', 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                    <span>Publish</span>
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>
      `;
      DW.renderIcons();

      document.getElementById('dw-se-month').addEventListener('change', function (e) {
        const newMonth = Number(e.target.value);
        const { currentDay: curDay } = dateParts();
        const clampedDay = Math.min(DW.daysInPlanMonth(newMonth), Math.max(1, curDay));
        selectDate(`${DW.PLAN_YEAR}-${String(newMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`);
      });

      document.getElementById('dw-se-day').addEventListener('change', function (e) {
        const newDay = Number(e.target.value);
        const { currentMonth: curMonth } = dateParts();
        selectDate(`${DW.PLAN_YEAR}-${String(curMonth).padStart(2, '0')}-${String(newDay).padStart(2, '0')}`);
      });

      function stepDay(delta) {
        const d = new Date(`${selectedDate}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + delta);
        if (d.getUTCFullYear() === DW.PLAN_YEAR) {
          selectDate(d.toISOString().slice(0, 10));
        }
      }

      document.getElementById('dw-se-date-prev').addEventListener('click', function () { stepDay(-1); });
      document.getElementById('dw-se-date-next').addEventListener('click', function () { stepDay(1); });

      document.getElementById('dw-se-paste-area').addEventListener('input', function (e) {
        state.fullPasteText = e.target.value;
      });
      document.getElementById('dw-se-autofill-btn').addEventListener('click', handleAutoFill);

      container.querySelectorAll('.dw-se-step-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          goToStep(Number(btn.getAttribute('data-step-idx')));
        });
      });

      document.getElementById('dw-se-step-prev').addEventListener('click', function () {
        goToStep(state.activeStepIndex - 1);
      });
      document.getElementById('dw-se-step-next').addEventListener('click', function () {
        goToStep(state.activeStepIndex + 1);
      });

      document.getElementById('dw-se-publish-check').addEventListener('change', function (e) {
        state.published = e.target.checked;
      });
      document.getElementById('dw-se-preview-btn').addEventListener('click', handleOpenPreview);
      document.getElementById('dw-se-save-draft').addEventListener('click', function () {
        ctx.onAskConfirm({
          title: 'Save this Bible study draft?',
          message:
            'Are you sure you want to save this study as a draft? Choose Yes to save it or No to discard this action.',
          cancelLabel: 'No',
          acceptLabel: 'Yes',
          onConfirm: function () {
            return saveStudy(false);
          },
        });
      });
      document.getElementById('dw-se-form').addEventListener('submit', function (e) {
        e.preventDefault();
        saveStudy(true);
      });

      syncPlannerControls();
      renderActiveStepCard(false);
      loadStudyForDate(selectedDate);
      loadMonthProgress(currentMonth);

      return {
        canLeave: function (proceedFn) {
          return guardDiscardChanges(proceedFn);
        },
        unmount: function () {
          alive = false;
          window.removeEventListener('beforeunload', handleBeforeUnload);
          if (typeof closePosterEditorFn === 'function') closePosterEditorFn();
          revokeAllBlobUrls();
        },
      };
    },
  };
})(window);
