const DEFAULT_DAILY_POSTER_LAYOUT = Object.freeze({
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
  logoTone: 'auto'
});

function clampPosterNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

function normalizePosterHex(value, fallback) {
  const raw = String(value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const r = raw[1], g = raw[2], b = raw[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function posterRgbaFromHex(hex, alpha) {
  const clean = normalizePosterHex(hex, '#120d0a').slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = clampPosterNumber(alpha, 0, 1, 0.58);
  return `rgba(${r},${g},${b},${a})`;
}

function isPosterHexLight(hex) {
  const clean = normalizePosterHex(hex, '#120d0a').slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum >= 0.58;
}

function resolvePosterFontCss(fontKey) {
  if (fontKey === 'serif') return "Georgia, 'Times New Roman', serif";
  if (fontKey === 'sans') return "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  return "'Ranade', sans-serif";
}

function normalizeDailyPosterLayout(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const align = ['left', 'center', 'right'].includes(src.textAlign) ? src.textAlign : 'center';
  const refAlign = ['inherit', 'left', 'center', 'right'].includes(src.refAlign) ? src.refAlign : 'inherit';
  const labelAlign = ['inherit', 'left', 'center', 'right'].includes(src.labelAlign) ? src.labelAlign : 'inherit';
  const textTheme = ['auto', 'dark', 'light', 'custom', 'none'].includes(src.textTheme) ? src.textTheme : 'auto';
  const logoTone = ['auto', 'light', 'dark'].includes(src.logoTone) ? src.logoTone : 'auto';
  const allowedWeights = ['400', '500', '600', '700', '800'];
  const textWeight = allowedWeights.includes(String(src.textWeight))
    ? String(src.textWeight)
    : DEFAULT_DAILY_POSTER_LAYOUT.textWeight;
  const refWeight = allowedWeights.includes(String(src.refWeight))
    ? String(src.refWeight)
    : DEFAULT_DAILY_POSTER_LAYOUT.refWeight;
  const labelWeight = allowedWeights.includes(String(src.labelWeight))
    ? String(src.labelWeight)
    : DEFAULT_DAILY_POSTER_LAYOUT.labelWeight;
  const textFont = ['ranade', 'serif', 'sans'].includes(src.textFont)
    ? src.textFont
    : DEFAULT_DAILY_POSTER_LAYOUT.textFont;
  const refFont = ['inherit', 'ranade', 'serif', 'sans'].includes(src.refFont)
    ? src.refFont
    : DEFAULT_DAILY_POSTER_LAYOUT.refFont;
  const labelFont = ['inherit', 'ranade', 'serif', 'sans'].includes(src.labelFont)
    ? src.labelFont
    : DEFAULT_DAILY_POSTER_LAYOUT.labelFont;

  const normAutoColor = (val) => {
    const s = String(val || 'auto').trim().toLowerCase();
    return s === 'auto' ? 'auto' : normalizePosterHex(s, 'auto');
  };
  const textColor = normAutoColor(src.textColor);
  const refColor = normAutoColor(src.refColor);
  const refBgColor = normAutoColor(src.refBgColor);
  const refBgBorderColor = normAutoColor(src.refBgBorderColor);
  const rawRefBgOpacity = Number(src.refBgOpacity);
  const refBgOpacity = Number.isFinite(rawRefBgOpacity) && rawRefBgOpacity >= 0
    ? clampPosterNumber(rawRefBgOpacity, 0, 1, 0.14)
    : -1;
  const refBgPad = clampPosterNumber(src.refBgPad, 0.4, 2.2, DEFAULT_DAILY_POSTER_LAYOUT.refBgPad);
  const rawRefBgRadius = Number(src.refBgRadius);
  const refBgRadius = Number.isFinite(rawRefBgRadius) && rawRefBgRadius >= 30
    ? 999
    : clampPosterNumber(rawRefBgRadius, 0, 28, DEFAULT_DAILY_POSTER_LAYOUT.refBgRadius);
  const refBgBorderStyle = ['none', 'solid', 'dashed', 'dotted'].includes(src.refBgBorderStyle)
    ? src.refBgBorderStyle
    : DEFAULT_DAILY_POSTER_LAYOUT.refBgBorderStyle;
  const refBgBorderWidth = clampPosterNumber(src.refBgBorderWidth, 0.5, 4, DEFAULT_DAILY_POSTER_LAYOUT.refBgBorderWidth);
  const labelColor = normAutoColor(src.labelColor);
  const cardColor = normalizePosterHex(src.cardColor, DEFAULT_DAILY_POSTER_LAYOUT.cardColor);
  const bgColor = normalizePosterHex(src.bgColor, DEFAULT_DAILY_POSTER_LAYOUT.bgColor);
  const rawLabel = src.posterLabel === undefined ? DEFAULT_DAILY_POSTER_LAYOUT.posterLabel : String(src.posterLabel);

  return {
    bgScale: clampPosterNumber(src.bgScale, 1, 2.5, DEFAULT_DAILY_POSTER_LAYOUT.bgScale),
    bgX: clampPosterNumber(src.bgX, 0, 100, DEFAULT_DAILY_POSTER_LAYOUT.bgX),
    bgY: clampPosterNumber(src.bgY, 0, 100, DEFAULT_DAILY_POSTER_LAYOUT.bgY),
    bgColor,
    bgTintOpacity: clampPosterNumber(src.bgTintOpacity, 0, 0.85, DEFAULT_DAILY_POSTER_LAYOUT.bgTintOpacity),
    textX: clampPosterNumber(src.textX, 15, 85, DEFAULT_DAILY_POSTER_LAYOUT.textX),
    textY: clampPosterNumber(src.textY, 16, 86, DEFAULT_DAILY_POSTER_LAYOUT.textY),
    textScale: clampPosterNumber(src.textScale, 0.65, 1.65, DEFAULT_DAILY_POSTER_LAYOUT.textScale),
    textAlign: align,
    textColor,
    textWeight,
    textItalic: Boolean(src.textItalic),
    textFont,
    textLineHeight: clampPosterNumber(src.textLineHeight, 1.2, 1.9, DEFAULT_DAILY_POSTER_LAYOUT.textLineHeight),
    textShadow: src.textShadow !== undefined ? Boolean(src.textShadow) : DEFAULT_DAILY_POSTER_LAYOUT.textShadow,
    refColor,
    refScale: clampPosterNumber(src.refScale, 0.7, 1.65, DEFAULT_DAILY_POSTER_LAYOUT.refScale),
    refFont,
    refWeight,
    refItalic: Boolean(src.refItalic),
    refAlign,
    refBgColor,
    refBgOpacity,
    refBgPad,
    refBgRadius,
    refBgBorderStyle,
    refBgBorderWidth,
    refBgBorderColor,
    posterLabel: rawLabel.slice(0, 48),
    labelColor,
    labelScale: clampPosterNumber(src.labelScale, 0.7, 1.65, DEFAULT_DAILY_POSTER_LAYOUT.labelScale),
    labelFont,
    labelWeight,
    labelItalic: Boolean(src.labelItalic),
    labelAlign,
    textTheme,
    cardColor,
    cardOpacity: clampPosterNumber(src.cardOpacity, 0, 1, DEFAULT_DAILY_POSTER_LAYOUT.cardOpacity),
    cardWidth: clampPosterNumber(src.cardWidth, 56, 94, DEFAULT_DAILY_POSTER_LAYOUT.cardWidth),
    cardRadius: clampPosterNumber(src.cardRadius, 0, 36, DEFAULT_DAILY_POSTER_LAYOUT.cardRadius),
    logoX: clampPosterNumber(src.logoX, 10, 90, DEFAULT_DAILY_POSTER_LAYOUT.logoX),
    logoY: clampPosterNumber(src.logoY, 5, 92, DEFAULT_DAILY_POSTER_LAYOUT.logoY),
    logoScale: clampPosterNumber(src.logoScale, 0.65, 1.6, DEFAULT_DAILY_POSTER_LAYOUT.logoScale),
    logoTone
  };
}

function hasCustomPosterPlacement(layout) {
  if (!layout || typeof layout !== 'object') return false;
  return (
    Math.abs(layout.textX - DEFAULT_DAILY_POSTER_LAYOUT.textX) > 0.5 ||
    Math.abs(layout.textY - DEFAULT_DAILY_POSTER_LAYOUT.textY) > 0.5 ||
    Math.abs(layout.textScale - DEFAULT_DAILY_POSTER_LAYOUT.textScale) > 0.02 ||
    layout.textAlign !== DEFAULT_DAILY_POSTER_LAYOUT.textAlign ||
    layout.textColor !== DEFAULT_DAILY_POSTER_LAYOUT.textColor ||
    layout.textWeight !== DEFAULT_DAILY_POSTER_LAYOUT.textWeight ||
    layout.textItalic !== DEFAULT_DAILY_POSTER_LAYOUT.textItalic ||
    layout.textFont !== DEFAULT_DAILY_POSTER_LAYOUT.textFont ||
    Math.abs(layout.textLineHeight - DEFAULT_DAILY_POSTER_LAYOUT.textLineHeight) > 0.02 ||
    layout.textShadow !== DEFAULT_DAILY_POSTER_LAYOUT.textShadow ||
    layout.refColor !== DEFAULT_DAILY_POSTER_LAYOUT.refColor ||
    Math.abs(layout.refScale - DEFAULT_DAILY_POSTER_LAYOUT.refScale) > 0.02 ||
    layout.refFont !== DEFAULT_DAILY_POSTER_LAYOUT.refFont ||
    layout.refWeight !== DEFAULT_DAILY_POSTER_LAYOUT.refWeight ||
    layout.refItalic !== DEFAULT_DAILY_POSTER_LAYOUT.refItalic ||
    layout.refAlign !== DEFAULT_DAILY_POSTER_LAYOUT.refAlign ||
    layout.refBgColor !== DEFAULT_DAILY_POSTER_LAYOUT.refBgColor ||
    layout.refBgOpacity !== DEFAULT_DAILY_POSTER_LAYOUT.refBgOpacity ||
    Math.abs(layout.refBgPad - DEFAULT_DAILY_POSTER_LAYOUT.refBgPad) > 0.02 ||
    layout.refBgRadius !== DEFAULT_DAILY_POSTER_LAYOUT.refBgRadius ||
    layout.refBgBorderStyle !== DEFAULT_DAILY_POSTER_LAYOUT.refBgBorderStyle ||
    Math.abs(layout.refBgBorderWidth - DEFAULT_DAILY_POSTER_LAYOUT.refBgBorderWidth) > 0.02 ||
    layout.refBgBorderColor !== DEFAULT_DAILY_POSTER_LAYOUT.refBgBorderColor ||
    layout.posterLabel !== DEFAULT_DAILY_POSTER_LAYOUT.posterLabel ||
    layout.labelColor !== DEFAULT_DAILY_POSTER_LAYOUT.labelColor ||
    Math.abs(layout.labelScale - DEFAULT_DAILY_POSTER_LAYOUT.labelScale) > 0.02 ||
    layout.labelFont !== DEFAULT_DAILY_POSTER_LAYOUT.labelFont ||
    layout.labelWeight !== DEFAULT_DAILY_POSTER_LAYOUT.labelWeight ||
    layout.labelItalic !== DEFAULT_DAILY_POSTER_LAYOUT.labelItalic ||
    layout.labelAlign !== DEFAULT_DAILY_POSTER_LAYOUT.labelAlign ||
    layout.textTheme !== DEFAULT_DAILY_POSTER_LAYOUT.textTheme ||
    layout.cardColor !== DEFAULT_DAILY_POSTER_LAYOUT.cardColor ||
    Math.abs(layout.cardOpacity - DEFAULT_DAILY_POSTER_LAYOUT.cardOpacity) > 0.02 ||
    Math.abs(layout.cardWidth - DEFAULT_DAILY_POSTER_LAYOUT.cardWidth) > 0.5 ||
    Math.abs(layout.cardRadius - DEFAULT_DAILY_POSTER_LAYOUT.cardRadius) > 0.5 ||
    Math.abs(layout.logoX - DEFAULT_DAILY_POSTER_LAYOUT.logoX) > 0.5 ||
    Math.abs(layout.logoY - DEFAULT_DAILY_POSTER_LAYOUT.logoY) > 0.5 ||
    Math.abs(layout.logoScale - DEFAULT_DAILY_POSTER_LAYOUT.logoScale) > 0.02 ||
    layout.logoTone !== DEFAULT_DAILY_POSTER_LAYOUT.logoTone ||
    layout.bgColor !== DEFAULT_DAILY_POSTER_LAYOUT.bgColor ||
    layout.bgTintOpacity > 0.01
  );
}

function applyPosterLayoutVars(wrapper, rawLayout, appearance = 'dark', hasBgImage = true) {
  if (!wrapper) return;
  const L = normalizeDailyPosterLayout(rawLayout);
  const mode = appearance === 'light' ? 'light' : 'dark';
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
    ? isPosterHexLight(effectiveCardColor)
    : false;
  const autoQuoteColor = isLightBackdrop ? '#382316' : '#fffaf4';
  const autoRefColor = isLightBackdrop ? '#563923' : '#f6e8d8';
  const autoLabelColor = isLightBackdrop ? 'rgba(69,40,23,0.95)' : 'rgba(255,248,239,0.96)';

  const quoteColor = L.textColor !== 'auto' ? L.textColor : autoQuoteColor;
  const refColor = L.refColor !== 'auto'
    ? L.refColor
    : L.textColor !== 'auto'
      ? L.textColor
      : autoRefColor;
  const labelColor = L.labelColor !== 'auto'
    ? L.labelColor
    : L.textColor !== 'auto'
      ? L.textColor
      : autoLabelColor;

  const resolvedRefAlign = L.refAlign === 'inherit' ? L.textAlign : L.refAlign;
  const resolvedLabelAlign = L.labelAlign === 'inherit' ? L.textAlign : L.labelAlign;
  const alignToJustify = (a) => (a === 'left' ? 'flex-start' : a === 'right' ? 'flex-end' : 'center');

  const cardBg = effectiveTheme === 'none' || effectiveCardOpacity <= 0.01
    ? 'transparent'
    : posterRgbaFromHex(effectiveCardColor, effectiveCardOpacity);
  const cardBorder = effectiveTheme === 'none' || effectiveCardOpacity <= 0.04
    ? 'transparent'
    : isLightBackdrop
      ? 'rgba(83,54,31,0.18)'
      : 'rgba(255,255,255,0.22)';
  const cardShadow = effectiveTheme === 'none' || effectiveCardOpacity <= 0.08
    ? 'none'
    : isLightBackdrop
      ? '0 12px 34px rgba(42,25,12,0.14)'
      : '0 12px 34px rgba(0,0,0,0.24)';
  const cardBlur = effectiveTheme === 'none' || effectiveCardOpacity <= 0.04 ? 'none' : 'blur(4px)';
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
    : posterRgbaFromHex(resolvedRefBgHex, resolvedRefBgOpacity);
  const refPadV = Math.round(7 * L.refBgPad * 10) / 10;
  const refPadH = Math.round(14 * L.refBgPad * 10) / 10;
  const refRadiusCss = L.refBgRadius >= 30 ? '999px' : `${L.refBgRadius}px`;
  const resolvedRefBorderColor = L.refBgBorderColor !== 'auto' ? L.refBgBorderColor : refColor;
  const refBorderCss = L.refBgBorderStyle === 'none'
    ? '0px solid transparent'
    : `${L.refBgBorderWidth}px ${L.refBgBorderStyle} ${resolvedRefBorderColor}`;
  const textShadowCss = L.textShadow
    ? (isLightBackdrop && L.textColor === 'auto'
        ? '0 1px 2px rgba(255,255,255,0.35)'
        : effectiveTheme === 'none' || effectiveCardOpacity <= 0.15
          ? '0 3px 16px rgba(0,0,0,0.72)'
          : '0 2px 10px rgba(0,0,0,0.38)')
    : 'none';

  const quoteFontCss = resolvePosterFontCss(L.textFont);
  const refFontCss = resolvePosterFontCss(L.refFont === 'inherit' ? L.textFont : L.refFont);
  const labelFontCss = resolvePosterFontCss(L.labelFont === 'inherit' ? L.textFont : L.labelFont);

  const style = wrapper.style;
  style.setProperty('--daily-poster-bg-scale', String(L.bgScale));
  style.setProperty('--daily-poster-bg-x', `${L.bgX}%`);
  style.setProperty('--daily-poster-bg-y', `${L.bgY}%`);
  style.setProperty('--daily-poster-bg-tint', hasBgImage && L.bgTintOpacity > 0 ? posterRgbaFromHex(L.bgColor, L.bgTintOpacity) : 'transparent');
  style.setProperty('--daily-poster-text-x', `${L.textX}%`);
  style.setProperty('--daily-poster-text-y', `${L.textY}%`);
  style.setProperty('--daily-poster-text-scale', String(L.textScale));
  style.setProperty('--daily-poster-text-align', L.textAlign);
  style.setProperty('--daily-poster-text-justify', alignToJustify(L.textAlign));
  style.setProperty('--daily-poster-text-font', quoteFontCss);
  style.setProperty('--daily-poster-text-weight', L.textWeight);
  style.setProperty('--daily-poster-text-style', L.textItalic ? 'italic' : 'normal');
  style.setProperty('--daily-poster-text-lh', String(L.textLineHeight));
  style.setProperty('--daily-poster-quote-color', quoteColor);
  style.setProperty('--daily-poster-ref-color', refColor);
  style.setProperty('--daily-poster-ref-bg', refBg);
  style.setProperty('--daily-poster-ref-pad', `${refPadV}px ${refPadH}px`);
  style.setProperty('--daily-poster-ref-pad-mult', String(L.refBgPad));
  style.setProperty('--daily-poster-ref-radius', refRadiusCss);
  style.setProperty('--daily-poster-ref-border', refBorderCss);
  style.setProperty('--daily-poster-ref-scale', String(L.refScale));
  style.setProperty('--daily-poster-ref-font', refFontCss);
  style.setProperty('--daily-poster-ref-weight', L.refWeight);
  style.setProperty('--daily-poster-ref-style', L.refItalic ? 'italic' : 'normal');
  style.setProperty('--daily-poster-ref-align', resolvedRefAlign);
  style.setProperty('--daily-poster-ref-justify', alignToJustify(resolvedRefAlign));
  style.setProperty('--daily-poster-label-color', labelColor);
  style.setProperty('--daily-poster-label-scale', String(L.labelScale));
  style.setProperty('--daily-poster-label-font', labelFontCss);
  style.setProperty('--daily-poster-label-weight', L.labelWeight);
  style.setProperty('--daily-poster-label-style', L.labelItalic ? 'italic' : 'normal');
  style.setProperty('--daily-poster-label-align', resolvedLabelAlign);
  style.setProperty('--daily-poster-label-justify', alignToJustify(resolvedLabelAlign));
  style.setProperty('--daily-poster-text-shadow', textShadowCss);
  style.setProperty('--daily-poster-card-width', `${L.cardWidth}%`);
  style.setProperty('--daily-poster-card-radius', `${L.cardRadius}px`);
  style.setProperty('--daily-poster-card-bg', cardBg);
  style.setProperty('--daily-poster-card-border', cardBorder);
  style.setProperty('--daily-poster-card-shadow', cardShadow);
  style.setProperty('--daily-poster-card-blur', cardBlur);
  style.setProperty('--daily-poster-logo-x', `${L.logoX}%`);
  style.setProperty('--daily-poster-logo-y', `${L.logoY}%`);
  style.setProperty('--daily-poster-logo-scale', String(L.logoScale));
}

function syncPosterBackgroundLayer(wrapper, backgroundImage, layout) {
  if (!wrapper) return;
  normalizeDailyPosterLayout(layout);
  let bgLayer = wrapper.querySelector('.daily-poster-bg-layer');
  const needsLayer = Boolean(backgroundImage);
  if (!needsLayer) {
    if (bgLayer) bgLayer.remove();
    return;
  }
  if (!bgLayer) {
    bgLayer = document.createElement('div');
    bgLayer.className = 'daily-poster-bg-layer';
    wrapper.prepend(bgLayer);
  }
  let bgImg = bgLayer.querySelector('.daily-poster-bg-img');
  if (backgroundImage) {
    if (!bgImg) {
      bgImg = document.createElement('img');
      bgImg.className = 'daily-poster-bg-img';
      bgImg.alt = '';
      bgImg.setAttribute('aria-hidden', 'true');
      bgLayer.prepend(bgImg);
    }
    if (!backgroundImage.startsWith('data:')) bgImg.crossOrigin = 'anonymous';
    else bgImg.removeAttribute('crossorigin');
    if (bgImg.getAttribute('src') !== backgroundImage) bgImg.src = backgroundImage;
  } else if (bgImg) {
    bgImg.remove();
  }
  let bgTint = bgLayer.querySelector('.daily-poster-bg-tint');
  if (!bgTint) {
    bgTint = document.createElement('div');
    bgTint.className = 'daily-poster-bg-tint';
    bgLayer.appendChild(bgTint);
  }
}

function syncPosterLabelNode(wrapper, layout) {
  if (!wrapper) return;
  const verseArea = wrapper.querySelector('.daily-poster-verse-area');
  if (!verseArea) return;
  const L = normalizeDailyPosterLayout(layout);
  const labelText = L.posterLabel.trim();
  let label = verseArea.querySelector('.daily-poster-label');
  if (labelText) {
    if (!label) {
      label = document.createElement('span');
      label.className = 'daily-poster-label';
      verseArea.appendChild(label);
    }
    label.textContent = labelText;
  } else if (label) {
    label.remove();
  }
}

/* Shared Daily Word poster markup.
 * Both the public homepage and dashboard call this same renderer so
 * structural poster changes are made once and appear in both places.
 */
function createDailyVersePoster({
  verse,
  reference,
  full = false,
  appearance = 'dark',
  background = 'linear-gradient(145deg,#101a31 0%,#315d72 48%,#e5b96f 100%)',
  backgroundImage = '',
  layout = null,
  modes = null,
  logo = 'assets/logo1.png',
  assetPrefix = ''
} = {}) {
  const mode = appearance === 'light' ? 'light' : 'dark';
  const modeEntry = modes && modes[mode] ? modes[mode] : null;
  const activeBackground = modeEntry && modeEntry.background ? modeEntry.background : background;
  const activeBackgroundImage = modeEntry && modeEntry.backgroundImage !== undefined ? modeEntry.backgroundImage : backgroundImage;
  const rawLayout = modeEntry && modeEntry.layout !== undefined ? modeEntry.layout : layout;
  const L = normalizeDailyPosterLayout(rawLayout);
  const customPlacement = rawLayout !== false;

  const wrapper = document.createElement('div');
  const classes = [
    full ? 'daily-poster-full' : 'daily-verse-preview',
    `daily-poster-${mode}`
  ];
  if (customPlacement) classes.push('daily-poster-custom-layout');
  wrapper.className = classes.join(' ');
  wrapper._posterLayout = L;
  wrapper._posterHasRawLayout = Boolean(rawLayout && hasCustomPosterPlacement(L));
  wrapper._posterModes = modes || null;
  wrapper.style.setProperty('--daily-poster-background', activeBackground);
  applyPosterLayoutVars(wrapper, L, mode, Boolean(activeBackgroundImage));
  if (assetPrefix) wrapper.dataset.posterAssetPrefix = assetPrefix;

  syncPosterBackgroundLayer(wrapper, activeBackgroundImage, L);

  const brand = document.createElement('div');
  brand.className = 'daily-poster-brand';

  const logoImage = document.createElement('img');
  logoImage.src = logo;
  logoImage.alt = 'Daily Word';
  brand.appendChild(logoImage);

  const verseArea = document.createElement('div');
  verseArea.className = 'daily-poster-verse-area';

  const quote = document.createElement('span');
  quote.className = 'daily-poster-quote';
  quote.textContent = `“${verse || ''}”`;
  quote.dataset.verseLength = String(String(verse || '').length);

  const referenceText = document.createElement('span');
  referenceText.className = 'daily-poster-reference';
  referenceText.textContent = reference || '';

  verseArea.append(quote, referenceText);
  wrapper.append(brand, verseArea);
  syncPosterLabelNode(wrapper, L);

  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (wrapper.isConnected) fitDailyVersePoster(wrapper);
    }).catch(() => {});
  }
  return wrapper;
}


/* Render an admin-selected SVG illustration scene. */
function getDailyVersePosterSvgDataUrl({ sceneName, dayNumber, month } = {}) {
  try {
    const scene = String(sceneName || '').trim();
    if (!scene || !window.VerseBG || typeof window.VerseBG.svg !== 'function') return null;
    if (Array.isArray(window.VerseBG.sceneNames) && !window.VerseBG.sceneNames.includes(scene)) {
      return null;
    }

    const svgOpts = { width: 2160, height: 2700 };
    if (Number.isFinite(Number(dayNumber)) && Number(dayNumber) >= 1) {
      svgOpts.day = Number(dayNumber);
    }
    if (Number.isFinite(Number(month)) && Number(month) >= 1) {
      svgOpts.month = Number(month);
    }
    const svg = window.VerseBG.svg(scene, svgOpts);
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  } catch (error) {
    console.warn('Daily Word SVG poster background:', error);
    return null;
  }
}

/* Shared action row used by the public homepage and signed-in dashboard. */
function createDailyVerseActions() {
  const actions = document.createElement('div');
  actions.className = 'daily-verse-social';
  const definitions = [
    ['like', 'Like this verse', '<path d="M20.8 8.6c0 5.4-8.8 11-8.8 11s-8.8-5.6-8.8-11A4.6 4.6 0 0 1 12 6.5a4.6 4.6 0 0 1 8.8 2.1Z"/>', 'Like'],
    ['comment', 'Comment on this verse', '<path d="M20.5 11.5a8.2 8.2 0 0 1-8.5 8.2 9.1 9.1 0 0 1-4-.9L3 20l1.4-4.5a8 8 0 0 1-1.4-4A8.2 8.2 0 0 1 11.5 3h.5a8.2 8.2 0 0 1 8.5 8.5Z"/>', 'Comment'],
    ['share', 'Share this verse', '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4"/>', 'Share'],
    ['more', 'More verse options', '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>', 'More']
  ];
  definitions.forEach(([key, label, path, caption]) => {
    const item = document.createElement('div');
    item.className = 'daily-verse-action' + (key === 'more' ? ' daily-verse-more' : '');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.dailyAction = key;
    button.setAttribute('aria-label', label);
    button.title = caption;
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + path + '</svg>';
    const count = document.createElement('span');
    count.className = 'daily-verse-action-count';
    count.id = 'dailyVerse' + key[0].toUpperCase() + key.slice(1) + 'Count';
    if (key === 'more') { count.setAttribute('aria-hidden', 'true'); count.innerHTML = '&nbsp;'; }
    else count.textContent = '0';
    const text = document.createElement('span');
    text.className = 'daily-verse-action-label';
    text.textContent = caption;
    item.append(button, count, text);
    if (key === 'more') {
      const menu = document.createElement('div');
      menu.className = 'daily-verse-more-menu';
      menu.id = 'dailyVerseMoreMenu';
      menu.innerHTML = '<button type="button" data-daily-more="chapter">Read full chapter</button><button type="button" data-daily-more="compare">Compare versions</button>';
      item.appendChild(menu);
    }
    actions.appendChild(item);
  });
  return actions;
}


function fitDailyVersePoster(poster) {
  if (!poster || !poster.isConnected) return;
  if (!poster.classList.contains('daily-poster-full')) {
    poster.classList.remove('daily-poster-dense');
    poster.style.removeProperty('--daily-poster-fit-cqw');
    poster.style.removeProperty('--daily-poster-fit-size');
    return;
  }
  const verseArea = poster.querySelector('.daily-poster-verse-area');
  const brand = poster.querySelector('.daily-poster-brand');
  if (!verseArea || !brand) return;
  const posterWidth = poster.clientWidth;
  const posterHeight = poster.clientHeight;
  if (!posterWidth || !posterHeight) return;

  const isCustom = poster.classList.contains('daily-poster-custom-layout');
  const minCqw = 2.75;
  let cqw = 4.5;
  const style = getComputedStyle(poster);
  const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
  const gap = parseFloat(style.rowGap || style.gap) || 0;
  const available = isCustom
    ? Math.max(80, posterHeight * 0.72)
    : Math.max(
        80,
        posterHeight - brand.getBoundingClientRect().height - padding - gap * 2 - 8
      );

  for (; cqw >= minCqw; cqw = Math.round((cqw - 0.15) * 100) / 100) {
    poster.style.setProperty('--daily-poster-fit-cqw', `${cqw}cqw`);
    poster.style.setProperty('--daily-poster-fit-size', `${Math.round((posterWidth * cqw) / 10) / 10}px`);
    if (verseArea.getBoundingClientRect().height <= available) break;
  }
  const dense = verseArea.getBoundingClientRect().height > available;
  poster.classList.toggle('daily-poster-dense', dense);
  if (dense) {
    poster.style.setProperty('--daily-poster-fit-cqw', `${minCqw}cqw`);
    poster.style.setProperty('--daily-poster-fit-size', `${Math.round((posterWidth * minCqw) / 10) / 10}px`);
  }
}

function applyDailyVersePosterAppearance(appearance, poster) {
  const selected = appearance === 'light' ? 'light' : 'dark';
  if (!poster) return;
  poster.classList.toggle('daily-poster-light', selected === 'light');
  poster.classList.toggle('daily-poster-dark', selected === 'dark');

  const modeEntry = poster._posterModes && poster._posterModes[selected]
    ? poster._posterModes[selected]
    : null;
  if (modeEntry) {
    const L = normalizeDailyPosterLayout(modeEntry.layout);
    const hasCustom = modeEntry.layout !== false;
    poster._posterLayout = L;
    poster._posterHasRawLayout = Boolean(modeEntry.layout);
    poster.classList.toggle('daily-poster-custom-layout', hasCustom);
    if (modeEntry.background) {
      poster.style.setProperty('--daily-poster-background', modeEntry.background);
    }
    syncPosterBackgroundLayer(poster, modeEntry.backgroundImage || '', L);
    syncPosterLabelNode(poster, L);
    applyPosterLayoutVars(poster, L, selected, Boolean(modeEntry.backgroundImage));
  } else if (poster._posterLayout) {
    applyPosterLayoutVars(poster, poster._posterLayout, selected, Boolean(poster.querySelector('.daily-poster-bg-img')));
  }

  const logo = poster.querySelector('.daily-poster-brand img');
  if (logo) {
    const prefix = poster.closest('[data-poster-asset-prefix]')?.dataset.posterAssetPrefix || '';
    const tone = poster._posterLayout?.logoTone;
    if (tone === 'light') {
      logo.src = prefix + 'assets/logo1.png';
    } else if (tone === 'dark') {
      logo.src = prefix + 'assets/logo2.png';
    } else if (modeEntry && modeEntry.type === 'color' && (modeEntry.color || poster._posterLayout?.bgColor)) {
      logo.src = prefix + (isPosterHexLight(modeEntry.color || poster._posterLayout.bgColor) ? 'assets/logo2.png' : 'assets/logo1.png');
    } else {
      logo.src = prefix + (selected === 'light' ? 'assets/logo2.png' : 'assets/logo1.png');
    }
  }
  requestAnimationFrame(() => fitDailyVersePoster(poster));
}

window.DEFAULT_DAILY_POSTER_LAYOUT = DEFAULT_DAILY_POSTER_LAYOUT;
window.normalizeDailyPosterLayout = normalizeDailyPosterLayout;
window.posterRgbaFromHex = posterRgbaFromHex;
window.isPosterHexLight = isPosterHexLight;
window.createDailyVersePoster = createDailyVersePoster;
window.fitDailyVersePoster = fitDailyVersePoster;
window.applyDailyVersePosterAppearance = applyDailyVersePosterAppearance;
window.createDailyVerseActions = createDailyVerseActions;
