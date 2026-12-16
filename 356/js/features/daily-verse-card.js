/* =========================================================
   DAILY WORD — SHARED "BIBLE VERSE OF THE DAY" CARD
   File: js/features/daily-verse-card.js

   ONE implementation used by BOTH the public homepage
   (index.html) and the member dashboard (pages/dashboard.html).

   It owns everything about the card:
   - the poster (artwork, text fitting, light/dark appearance)
   - like / comment / share / more buttons and their counts
   - full-size poster preview with share, download and theme toggle
   - "Read full chapter" and "Compare versions" pop-ups
   - which verse is chosen each day (same verse on both pages)

   To change how the card looks or behaves, edit THIS file (and
   css/daily-verse-poster.css). Both pages pick the change up.

   Each page only supplies a few helpers and an assetPrefix:
     index.html          -> assetPrefix: ''
     pages/dashboard.html -> assetPrefix: '../'
   ========================================================= */

(function () {
'use strict';

window.createDailyVerseCard = function createDailyVerseCard(deps) {
    const {
        showToast,
        todayPlanReference,
        getSupabase,
        friendlyAuthError,
        fetchChapterData,
        getLagosDate,
        BIBLE_TRANSLATIONS,
        assetPrefix = ''
    } = deps || {};


    /* =========================================
       6. DAILY VERSE POSTER AND INTERACTIONS
    ========================================= */

    /*
     * Daily Verse of the Day background chosen manually in the admin page
     * (either one of the VerseBG SVG scenes or an uploaded image).
     */
    const DAILY_POSTER_FALLBACK_GRADIENT = 'linear-gradient(145deg,#2b180e 0%,#542407 52%,#873b13 100%)';

    let currentDailyPoster = null;

    function normalizeHex(value, fallback) {
        const raw = String(value || '').trim();
        if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
        if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
            const r = raw[1], g = raw[2], b = raw[3];
            return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
        }
        return fallback;
    }

    function rgbaFromHex(hex, alpha) {
        if (typeof window.posterRgbaFromHex === 'function') {
            return window.posterRgbaFromHex(hex, alpha);
        }
        const clean = normalizeHex(hex, '#120d0a').slice(1);
        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);
        const a = Math.min(1, Math.max(0, Number(alpha) || 0));
        return `rgba(${r},${g},${b},${a})`;
    }

    function isHexLight(hex) {
        if (typeof window.isPosterHexLight === 'function') {
            return window.isPosterHexLight(hex);
        }
        const clean = normalizeHex(hex, '#120d0a').slice(1);
        const r = parseInt(clean.slice(0, 2), 16) / 255;
        const g = parseInt(clean.slice(2, 4), 16) / 255;
        const b = parseInt(clean.slice(4, 6), 16) / 255;
        return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.58;
    }

    function resolveFontFamily(fontKey) {
        if (fontKey === 'serif') return "Georgia, 'Times New Roman', serif";
        if (fontKey === 'sans') return "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
        return 'Ranade, sans-serif';
    }

    function normalizePosterLayout(raw) {
        if (typeof window.normalizeDailyPosterLayout === 'function') {
            return window.normalizeDailyPosterLayout(raw);
        }
        const s = raw && typeof raw === 'object' ? raw : {};
        const clamp = (v, lo, hi, fb) => {
            const n = Number(v);
            return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 100) / 100)) : fb;
        };
        const rawTextColor = String(s.textColor || 'auto').trim().toLowerCase();
        const normAuto = val => {
            const str = String(val || 'auto').trim().toLowerCase();
            return str === 'auto' ? 'auto' : normalizeHex(str, 'auto');
        };
        const weights = ['400', '500', '600', '700', '800'];
        return {
            bgScale: clamp(s.bgScale, 1, 2.5, 1),
            bgX: clamp(s.bgX, 0, 100, 50),
            bgY: clamp(s.bgY, 0, 100, 50),
            bgColor: normalizeHex(s.bgColor, '#542407'),
            bgTintOpacity: clamp(s.bgTintOpacity, 0, 0.85, 0),
            textX: clamp(s.textX, 15, 85, 50),
            textY: clamp(s.textY, 16, 86, 54),
            textScale: clamp(s.textScale, 0.65, 1.65, 1),
            textAlign: ['left', 'center', 'right'].includes(s.textAlign) ? s.textAlign : 'center',
            textColor: rawTextColor === 'auto' ? 'auto' : normalizeHex(rawTextColor, 'auto'),
            textWeight: weights.includes(String(s.textWeight)) ? String(s.textWeight) : '600',
            textItalic: Boolean(s.textItalic),
            textFont: ['ranade', 'serif', 'sans'].includes(s.textFont) ? s.textFont : 'ranade',
            textLineHeight: clamp(s.textLineHeight, 1.2, 1.9, 1.48),
            textShadow: s.textShadow !== undefined ? Boolean(s.textShadow) : true,
            refColor: normAuto(s.refColor),
            refScale: clamp(s.refScale, 0.7, 1.65, 1),
            refFont: ['inherit', 'ranade', 'serif', 'sans'].includes(s.refFont) ? s.refFont : 'inherit',
            refWeight: weights.includes(String(s.refWeight)) ? String(s.refWeight) : '700',
            refItalic: Boolean(s.refItalic),
            refAlign: ['inherit', 'left', 'center', 'right'].includes(s.refAlign) ? s.refAlign : 'inherit',
            refBgColor: normAuto(s.refBgColor),
            refBgOpacity: Number.isFinite(Number(s.refBgOpacity)) && Number(s.refBgOpacity) >= 0 ? clamp(s.refBgOpacity, 0, 1, 0.14) : -1,
            refBgPad: clamp(s.refBgPad, 0.4, 2.2, 1),
            refBgRadius: Number.isFinite(Number(s.refBgRadius)) && Number(s.refBgRadius) >= 30 ? 999 : clamp(s.refBgRadius, 0, 28, 999),
            refBgBorderStyle: ['none', 'solid', 'dashed', 'dotted'].includes(s.refBgBorderStyle) ? s.refBgBorderStyle : 'none',
            refBgBorderWidth: clamp(s.refBgBorderWidth, 0.5, 4, 1),
            refBgBorderColor: normAuto(s.refBgBorderColor),
            posterLabel: s.posterLabel === undefined ? 'VERSE OF THE DAY' : String(s.posterLabel).slice(0, 48),
            labelColor: normAuto(s.labelColor),
            labelScale: clamp(s.labelScale, 0.7, 1.65, 1),
            labelFont: ['inherit', 'ranade', 'serif', 'sans'].includes(s.labelFont) ? s.labelFont : 'inherit',
            labelWeight: weights.includes(String(s.labelWeight)) ? String(s.labelWeight) : '700',
            labelItalic: Boolean(s.labelItalic),
            labelAlign: ['inherit', 'left', 'center', 'right'].includes(s.labelAlign) ? s.labelAlign : 'inherit',
            textTheme: ['auto', 'dark', 'light', 'custom', 'none'].includes(s.textTheme) ? s.textTheme : 'auto',
            cardColor: normalizeHex(s.cardColor, '#120d0a'),
            cardOpacity: clamp(s.cardOpacity, 0, 1, 0.58),
            cardWidth: clamp(s.cardWidth, 56, 94, 86),
            cardRadius: clamp(s.cardRadius, 0, 36, 18),
            logoX: clamp(s.logoX, 10, 90, 50),
            logoY: clamp(s.logoY, 5, 92, 10),
            logoScale: clamp(s.logoScale, 0.65, 1.6, 1),
            logoTone: ['auto', 'light', 'dark'].includes(s.logoTone) ? s.logoTone : 'auto'
        };
    }

    function parseSingleBackgroundNode(node) {
        if (!node || typeof node !== 'object') return null;
        const layout = node.layout ? normalizePosterLayout(node.layout) : null;
        if (node.type === 'svg' && node.scene) {
            const parsedDay = Number(node.dayNumber || 0);
            return { type: 'svg', scene: String(node.scene).trim(), dayNumber: parsedDay >= 1 ? parsedDay : 0, layout };
        }
        if (node.type === 'image' && node.url) {
            return { type: 'image', url: String(node.url).trim(), layout };
        }
        if (node.type === 'color') {
            const color = normalizeHex(node.color || layout?.bgColor, '#542407');
            return { type: 'color', color, layout };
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
                const imgBg = { type: 'image', url: trimmed, layout: null };
                return { ...imgBg, modes: { dark: { ...imgBg }, light: { ...imgBg } } };
            }
            try {
                parsed = JSON.parse(trimmed);
            } catch {
                return null;
            }
        }
        if (parsed && typeof parsed === 'object') {
            const darkMode = parsed.modes ? parseSingleBackgroundNode(parsed.modes.dark) : null;
            const lightMode = parsed.modes ? parseSingleBackgroundNode(parsed.modes.light) : null;
            const base = parseSingleBackgroundNode(parsed) || darkMode || lightMode;
            if (!base) return null;
            return {
                ...base,
                modes: {
                    dark: darkMode || base,
                    light: lightMode || base
                }
            };
        }
        return null;
    }

    function resolveBackgroundForAppearance(bg, appearance = getDailyPosterAppearance()) {
        if (!bg) return null;
        const mode = appearance === 'light' ? 'light' : 'dark';
        if (bg.modes && bg.modes[mode]) return bg.modes[mode];
        return bg;
    }

    function dayNumberFromPosterDate(dateKey) {
        const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return 0;
        const dt = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        const start = Date.UTC(Number(m[1]), 0, 1);
        const day = Math.floor((dt - start) / 86400000) + 1;
        return Math.max(1, Math.min(365, day));
    }

    function getDailyPosterSvgDataUrl(poster = currentDailyPoster, bgOverride = null) {
        const bg = bgOverride || resolveBackgroundForAppearance(poster?.background);
        if (!bg || bg.type !== 'svg' || !bg.scene) return null;
        if (typeof window.getDailyVersePosterSvgDataUrl !== 'function') return null;
        const dayNumber = Number(bg.dayNumber || 0) || dayNumberFromPosterDate(poster?.dateKey);
        const monthPart = Number(String(poster?.dateKey || '').split('-')[1] || 0);
        return window.getDailyVersePosterSvgDataUrl({
            sceneName: bg.scene,
            dayNumber,
            month: monthPart >= 1 && monthPart <= 12 ? monthPart : undefined
        });
    }

    function getDailyPosterSvgBackground(poster = currentDailyPoster, bgOverride = null) {
        const dataUrl = getDailyPosterSvgDataUrl(poster, bgOverride);
        return dataUrl ? `url("${dataUrl}")` : null;
    }

    function getDailyPosterBackgroundImageSource(poster = currentDailyPoster, bgOverride = null) {
        const bg = bgOverride || resolveBackgroundForAppearance(poster?.background);
        if (bg?.type === 'svg' && bg.scene) {
            return getDailyPosterSvgDataUrl(poster, bg) || '';
        }
        if (bg?.type === 'image' && bg.url) {
            return String(bg.url);
        }
        return '';
    }

    function getDailyPosterBackgroundValue(poster = currentDailyPoster, bgOverride = null) {
        const bg = bgOverride || resolveBackgroundForAppearance(poster?.background);
        if (bg?.type === 'image' && bg.url) {
            return `url("${String(bg.url).replace(/"/g, '%22')}")`;
        }
        if (bg?.type === 'svg' && bg.scene) {
            return getDailyPosterSvgBackground(poster, bg) || DAILY_POSTER_FALLBACK_GRADIENT;
        }
        if (bg?.type === 'color' && bg.color) {
            const c = normalizeHex(bg.color, '#542407');
            return `linear-gradient(155deg, ${c} 0%, ${c} 100%)`;
        }
        return DAILY_POSTER_FALLBACK_GRADIENT;
    }

    let manualPosterAppearance = null;
    let lastObservedSiteTheme = document.documentElement?.dataset?.theme === 'dark' ? 'dark'
        : document.documentElement?.dataset?.theme === 'light' ? 'light' : null;

    function getSiteThemeMode() {
        const attr = document.documentElement?.dataset?.theme;
        if (attr === 'dark' || attr === 'light') return attr;
        const stored = localStorage.getItem('dw-theme');
        if (stored === 'dark' || stored === 'light') return stored;
        return null;
    }

    function getDailyPosterAppearance() {
        if (manualPosterAppearance === 'light' || manualPosterAppearance === 'dark') {
            return manualPosterAppearance;
        }
        return getSiteThemeMode() || 'dark';
    }

    function getDailyPosterLogo(appearance = getDailyPosterAppearance()) {
        return appearance === 'light' ? assetPrefix + 'assets/logo2.png' : assetPrefix + 'assets/logo1.png';
    }

    ['assets/logo1.png', 'assets/logo2.png'].forEach(path => {
        const img = new Image();
        img.src = assetPrefix + path;
        if (typeof img.decode === 'function') img.decode().catch(() => {});
    });

    /* Select the logo from the actual artwork behind the logo's placement. */
    function getPosterBackgroundLuminance(image, layout = null) {
        const w = image?.naturalWidth || image?.width || 0;
        const h = image?.naturalHeight || image?.height || 0;
        if (!w || !h) return null;

        const L = normalizePosterLayout(layout);
        const sample = document.createElement('canvas');
        sample.width = 160;
        sample.height = 200;
        const sampleContext = sample.getContext('2d', { willReadFrequently: true });
        if (!sampleContext) return null;

        const baseScale = Math.max(sample.width / w, sample.height / h);
        const drawW = w * baseScale * L.bgScale;
        const drawH = h * baseScale * L.bgScale;
        const drawX = (sample.width - drawW) * (L.bgX / 100);
        const drawY = (sample.height - drawH) * (L.bgY / 100);
        sampleContext.drawImage(image, drawX, drawY, drawW, drawH);

        if (L.bgTintOpacity > 0) {
            sampleContext.fillStyle = rgbaFromHex(L.bgColor, L.bgTintOpacity);
            sampleContext.fillRect(0, 0, sample.width, sample.height);
        }

        const regionW = Math.max(8, Math.round(sample.width * 0.34 * Math.min(1.4, L.logoScale)));
        const regionH = Math.max(6, Math.round(sample.height * 0.10 * Math.min(1.4, L.logoScale)));
        const rx = Math.max(0, Math.min(sample.width - regionW, Math.round(sample.width * (L.logoX / 100) - regionW / 2)));
        const ry = Math.max(0, Math.min(sample.height - regionH, Math.round(sample.height * (L.logoY / 100) - regionH / 2)));

        const pixels = sampleContext.getImageData(rx, ry, regionW, regionH).data;
        let total = 0;
        let count = 0;
        for (let i = 0; i < pixels.length; i += 4) {
            total += (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
            count++;
        }
        return count ? total / count : null;
    }

    function updateDailyPosterLogoForBackground(poster) {
        if (!poster) return;
        const logo = poster.querySelector('.daily-poster-brand img');
        if (!logo) return;

        const request = String(Number(logo.dataset.logoRequest || 0) + 1);
        logo.dataset.logoRequest = request;
        const fallbackAppearance = poster.classList.contains('daily-poster-light') ? 'light' : 'dark';
        const bg = resolveBackgroundForAppearance(currentDailyPoster?.background, fallbackAppearance);
        const layout = bg?.layout ? normalizePosterLayout(bg.layout) : null;

        if (layout?.logoTone === 'light') {
            logo.src = assetPrefix + 'assets/logo1.png';
            return;
        }
        if (layout?.logoTone === 'dark') {
            logo.src = assetPrefix + 'assets/logo2.png';
            return;
        }

        if (bg?.type === 'color' && bg.color) {
            const lightSolid = isHexLight(bg.color);
            logo.src = lightSolid ? assetPrefix + 'assets/logo2.png' : assetPrefix + 'assets/logo1.png';
            return;
        }

        const source = getDailyPosterBackgroundImageSource(currentDailyPoster, bg);
        if (!source) {
            logo.src = getDailyPosterLogo(fallbackAppearance);
            return;
        }

        const background = new Image();
        if (!source.startsWith('data:')) background.crossOrigin = 'anonymous';

        background.onload = () => {
            if (logo.dataset.logoRequest !== request) return;
            let luminance = null;
            try { luminance = getPosterBackgroundLuminance(background, layout); } catch {}
            const useLightLogo = luminance === null ? fallbackAppearance === 'dark' : luminance < 0.48;
            logo.src = useLightLogo ? assetPrefix + 'assets/logo1.png' : assetPrefix + 'assets/logo2.png';
        };
        background.onerror = () => {
            if (logo.dataset.logoRequest === request) logo.src = getDailyPosterLogo(fallbackAppearance);
        };
        background.src = source;
    }

    /* Reduce long verses gradually while keeping the reference and label in the panel. */
    function fitDailyPosterText(poster) {
        if (window.fitDailyVersePoster) window.fitDailyVersePoster(poster);
    }

    function applyDailyPosterAppearance(appearance, poster = null) {
        const selected = appearance === 'light' ? 'light' : 'dark';

        const targets = poster
            ? [poster]
            : Array.from(document.querySelectorAll('.daily-poster-full, .daily-verse-preview'));

        targets.forEach(element => {
            if (window.applyDailyVersePosterAppearance) {
                window.applyDailyVersePosterAppearance(selected, element);
            }
            /* Keep the homepage's artwork-aware logo contrast on top of shared theme handling. */
            updateDailyPosterLogoForBackground(element);
        });

        const modal = document.getElementById('dailyPosterModal');
        const toggle = modal?.querySelector('#dailyPosterAppearanceToggle');
        if (toggle) {
            const switchTo = selected === 'dark' ? 'light' : 'dark';
            toggle.setAttribute('aria-label', `Switch poster to ${switchTo} appearance`);
            toggle.setAttribute('title', `Switch to ${switchTo} appearance`);
            toggle.setAttribute('aria-pressed', selected === 'dark' ? 'true' : 'false');
            toggle.innerHTML = selected === 'dark'
                ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>'
                : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2Z"/></svg>';
        }
    }

    /*
     * Curated key-verse selections.
     * Add one carefully reviewed verse number for each reading chapter.
     * Chapters not yet curated temporarily use the editorial fallback below.
     */
    const CURATED_KEY_VERSES = Object.freeze({
        'Genesis 1': 3
    });

    function selectKeyVerse(verses, chapterReference = '') {
        const curatedNumber = CURATED_KEY_VERSES[chapterReference];
        if (!Number.isInteger(curatedNumber)) return null;

        return verses.find(
            verse => Number(verse.number) === curatedNumber && verse.text
        ) || null;
    }


    /* POSTER AND INTERACTION STYLES */

    function ensureDailyPosterStyles() {
        if (document.getElementById('dailyPosterStyles')) return;

        const style = document.createElement('style');
        style.id = 'dailyPosterStyles';

        style.textContent = `
            .daily-poster-open-hint {
                display:none !important;
            }

            .daily-verse-social {
                display:flex;
                align-items:center;
                justify-content:center;
                gap:25px;
                padding:14px 8px 4px;
                margin:0 auto;
            }

            .daily-verse-social button {
                display:inline-flex;
                align-items:center;
                justify-content:center;
                gap:6px;
                width:40px;
                height:40px;
                padding:0;
                border:0;
                border-radius:50%;
                background:transparent;
                color:var(--ink,#26170f);
                cursor:pointer;
                font-size:21px;
                transition:background .2s,transform .2s;
            }

            .daily-verse-social button:hover {
                background:var(--soft,#f2e6d6);
                transform:translateY(-2px);
            }

            .daily-verse-social button.active {
                color:var(--blue,#78370f);
            }

            .daily-verse-social button svg {
                width:21px;
                height:21px;
                stroke:currentColor;
                fill:none;
                stroke-width:1.8;
                stroke-linecap:round;
                stroke-linejoin:round;
            }

            .daily-verse-social button span {
                font-size:12px;
            }

            .daily-verse-more {
                position:relative;
            }

            .daily-verse-more-menu {
                position:absolute;
                right:0;
                bottom:48px;
                z-index:20;
                display:none;
                min-width:190px;
                padding:7px;
                border:1px solid var(--border,#eadfd2);
                border-radius:12px;
                background:var(--card,#fff);
                box-shadow:0 8px 25px rgba(0,0,0,.14);
            }

            .daily-verse-more-menu.show {
                display:block;
            }

            .daily-verse-more-menu button {
                display:block;
                width:100%;
                height:auto;
                padding:11px 12px;
                border:0;
                border-radius:8px;
                text-align:left;
                font-size:13px;
                color:var(--ink,#26170f);
                background:transparent;
            }

            .daily-verse-more-menu button:hover {
                background:var(--soft,#f2e6d6);
            }

            .daily-feature-modal {
                position:fixed;
                inset:0;
                z-index:100002;
                display:none;
                align-items:center;
                justify-content:center;
                padding:16px;
                background:rgba(0,0,0,.68);
            }

            .daily-feature-modal.show {
                display:flex;
            }

            .daily-feature-panel {
                position:relative;
                width:min(700px,100%);
                max-height:88vh;
                overflow:auto;
                padding:24px;
                border-radius:18px;
                background:var(--card,#fff);
                color:var(--ink,#26170f);
            }

            .daily-feature-panel h2 {
                margin:0 40px 8px 0;
                font-size:21px;
            }

            .daily-feature-close {
                position:absolute;
                top:12px;
                right:14px;
                width:36px;
                height:36px;
                border:0;
                border-radius:50%;
                background:var(--soft,#f2e6d6);
                color:inherit;
                font-size:23px;
                cursor:pointer;
            }

            .daily-feature-subtitle {
                margin:0 0 18px;
                color:var(--muted,#806f60);
                font-size:13px;
            }

            .daily-feature-content {
                line-height:1.8;
                white-space:pre-wrap;
            }

            .daily-compare-item {
                padding:15px 0;
                border-bottom:1px solid var(--border,#eadfd2);
            }

            .daily-compare-item:last-child {
                border-bottom:0;
            }

            .daily-compare-version {
                display:block;
                margin-bottom:7px;
                font-size:12px;
                font-weight:700;
                color:var(--muted,#806f60);
                text-transform:uppercase;
                letter-spacing:.6px;
            }

            .daily-comment-form {
                display:flex;
                flex-direction:column;
                gap:10px;
                margin:16px 0;
            }

            .daily-comment-form textarea {
                width:100%;
                min-height:95px;
                padding:12px;
                border:1px solid var(--border,#eadfd2);
                border-radius:10px;
                background:var(--bg,#faf6ee);
                color:var(--ink,#26170f);
                font:inherit;
                resize:vertical;
            }

            .daily-comment {
                padding:13px 0;
                border-bottom:1px solid var(--border,#eadfd2);
            }

            .daily-comment-author {
                font-weight:700;
                font-size:13px;
            }

            .daily-comment-date {
                margin-left:8px;
                color:var(--muted,#806f60);
                font-size:11px;
            }

            .daily-comment-text {
                margin:7px 0 0;
                white-space:pre-wrap;
                line-height:1.6;
                font-size:14px;
            }

            .daily-chapter-verse {
                display:inline;
            }

            .daily-chapter-verse-text {
                display:inline;
            }

            .daily-chapter-vnum {
                font-family:'Ranade',sans-serif;
                font-size:0.68em;
                font-weight:700;
                line-height:0;
                vertical-align:super;
                margin-right:3px;
                color:var(--muted,#8a6b54);
                user-select:none;
            }

            .daily-chapter-body {
                white-space:normal;
                font-family:'Lora',Georgia,serif;
                font-size:17px;
                line-height:1.85;
                color:var(--ink,#26170f);
            }

            .daily-chapter-masthead {
                text-align:center;
                margin:4px 0 20px;
                padding-bottom:14px;
                border-bottom:1px solid var(--line,#e8ddd0);
            }

            .daily-chapter-masthead-title {
                margin:0;
                font-family:'Lora',Georgia,serif;
                font-size:24px;
                font-weight:700;
                line-height:1.2;
                color:var(--ink,#26170f);
            }

            .daily-chapter-masthead-version {
                margin:6px 0 0;
                font-family:'Ranade',sans-serif;
                font-size:11px;
                font-weight:700;
                letter-spacing:.08em;
                text-transform:uppercase;
                color:var(--muted,#74675b);
            }

            .daily-chapter-heading {
                margin:24px 0 10px;
                font-family:'Lora',Georgia,serif;
                font-size:19px;
                font-weight:700;
                line-height:1.35;
                color:var(--ink,#26170f);
            }

            .daily-chapter-heading:first-child {
                margin-top:4px;
            }

            .daily-chapter-intro {
                margin:0 0 14px;
                font-style:italic;
                color:var(--muted,#74675b);
                line-height:1.7;
            }

            .daily-chapter-paragraph {
                margin:0 0 1.05em;
            }

            .daily-chapter-paragraph.daily-chapter-poetry {
                margin:0 0 .35em;
                padding-left:1.1em;
            }

            .daily-chapter-small-caps {
                font-variant:small-caps;
            }

            .daily-chapter-italic {
                font-style:italic;
            }

            .daily-chapter-body.is-verse-mode .daily-chapter-paragraph {
                margin-bottom:0.55em;
            }

            .daily-chapter-body.is-verse-mode .daily-chapter-verse {
                display:block;
                margin-bottom:0.65em;
            }

            .daily-chapter-layout-row {
                display:flex;
                align-items:center;
                justify-content:space-between;
                gap:12px;
                margin:0 0 14px;
                flex-wrap:wrap;
            }

            .daily-chapter-layout-toggle {
                display:inline-flex;
                padding:3px;
                border-radius:10px;
                background:var(--bg,#faf6ee);
                border:1px solid var(--line,#e8ddd0);
            }

            .daily-chapter-layout-toggle button {
                border:0;
                border-radius:7px;
                padding:5px 11px;
                background:transparent;
                color:var(--muted,#74675b);
                font:600 12px 'Ranade',sans-serif;
                cursor:pointer;
                white-space:nowrap;
            }

            .daily-chapter-layout-toggle button.active {
                background:var(--card,#fff);
                color:var(--ink,#26170f);
                box-shadow:0 1px 3px rgba(0,0,0,.08);
            }

            html[data-theme="dark"] .daily-chapter-body {
                color:#fff5e8;
            }

            html[data-theme="dark"] .daily-chapter-masthead {
                border-color:#4a3425;
            }

            html[data-theme="dark"] .daily-chapter-masthead-title,
            html[data-theme="dark"] .daily-chapter-heading {
                color:#fff5e8;
            }

            html[data-theme="dark"] .daily-chapter-vnum,
            html[data-theme="dark"] .daily-chapter-masthead-version,
            html[data-theme="dark"] .daily-chapter-intro {
                color:#c9b099;
            }

            html[data-theme="dark"] .daily-chapter-layout-toggle {
                background:#1b100b;
                border-color:#4a3425;
            }

            html[data-theme="dark"] .daily-chapter-layout-toggle button {
                color:#c9b099;
            }

            html[data-theme="dark"] .daily-chapter-layout-toggle button.active {
                background:#3b2519;
                color:#fff5e8;
            }

            .daily-poster-modal {
                position:fixed;
                inset:0;
                z-index:100000;
                display:none;
                align-items:center;
                justify-content:center;
                padding:18px;
                background:rgba(0,0,0,.88);
            }

            .daily-poster-modal.show {
                display:flex;
            }

            .daily-poster-modal-content {
                display:flex;
                flex-direction:column;
                align-items:center;
                width:100%;
                max-width:460px;
                max-height:94vh;
            }

            .daily-poster-close {
                position:absolute;
                top:10px;
                right:12px;
                z-index:2;
                width:38px;
                height:38px;
                border:1px solid rgba(255,255,255,.4);
                border-radius:50%;
                color:white;
                background:rgba(0,0,0,.35);
                font-size:23px;
                cursor:pointer;
            }

            .daily-poster-modal-actions {
                display:flex;
                align-items:center;
                justify-content:center;
                gap:clamp(30px,8vw,48px);
                width:100%;
                margin-top:16px;
            }

            .daily-poster-modal-actions .daily-poster-icon-button {
                appearance:none;
                -webkit-appearance:none;
                display:grid;
                place-items:center;
                flex:0 0 44px;
                width:44px;
                height:44px;
                min-width:44px;
                padding:0;
                border:0;
                border-radius:0;
                background:transparent;
                color:#fff8ef;
                box-shadow:none;
                cursor:pointer;
                -webkit-tap-highlight-color:transparent;
                transition:opacity .18s ease,transform .18s ease;
            }

            .daily-poster-modal-actions .daily-poster-icon-button:hover {
                background:transparent;
                opacity:.78;
                transform:translateY(-1px);
            }

            .daily-poster-modal-actions .daily-poster-icon-button:focus-visible {
                outline:2px solid currentColor;
                outline-offset:4px;
                border-radius:6px;
            }

            .daily-poster-modal-actions .daily-poster-icon-button svg {
                display:block;
                width:25px;
                height:25px;
                fill:none;
                stroke:currentColor;
                stroke-width:1.8;
                stroke-linecap:round;
                stroke-linejoin:round;
            }

            @media (max-width:390px) {
                .daily-poster-modal-actions { gap:clamp(24px,9vw,38px); }
            }

            html[data-theme="dark"] .daily-verse-social button {
                color:#fff4e8;
            }

            html[data-theme="dark"] .daily-verse-more-menu {
                background:#2b1b12;
                border-color:#5a3b28;
            }

            html[data-theme="dark"] .daily-verse-more-menu button {
                color:#fff4e8;
            }

            html[data-theme="dark"] .daily-feature-panel {
                background:#2b1b12;
                color:#fff4e8;
            }

            /* Verse actions: icon above count/label, with no circular hover or tap surface. */
            .daily-verse-social { display:flex !important; align-items:flex-start !important; justify-content:center !important; gap:clamp(22px,5vw,42px) !important; padding:14px 8px 5px !important; }
            .daily-verse-action { display:flex; flex-direction:column; align-items:center; justify-content:flex-start; gap:5px; min-width:44px; position:relative; }
            .daily-verse-social .daily-verse-action > button { appearance:none !important; -webkit-appearance:none !important; display:flex !important; align-items:center !important; justify-content:center !important; width:34px !important; height:34px !important; min-width:34px !important; min-height:34px !important; padding:0 !important; margin:0 !important; border:0 !important; border-radius:0 !important; outline:none; background:transparent !important; box-shadow:none !important; color:var(--ink,#26170f) !important; cursor:pointer; -webkit-tap-highlight-color:transparent !important; transition:none !important; }
            .daily-verse-social .daily-verse-action > button:hover,
            .daily-verse-social .daily-verse-action > button:active,
            .daily-verse-social .daily-verse-action > button:focus,
            .daily-verse-social .daily-verse-action > button:focus-visible { background:transparent !important; box-shadow:none !important; outline:none !important; transform:none !important; }
            .daily-verse-social .daily-verse-action > button svg { display:block; width:23px !important; height:23px !important; stroke:currentColor !important; fill:none !important; stroke-width:1.9 !important; }
            .daily-verse-social .daily-verse-action > button.active { color:var(--blue,#78370f) !important; }
            .daily-verse-social .daily-verse-action > button.active svg { fill:currentColor !important; }
            .daily-verse-action-count, .daily-verse-action-label { display:block; min-height:15px; color:var(--muted,#74675b); font-size:11px; line-height:1.2; font-weight:600; text-align:center; font-variant-numeric:tabular-nums; }
            .daily-verse-action-label { font-weight:500; }
            html[data-theme="dark"] .daily-verse-social .daily-verse-action > button { color:#e7c49f !important; }
            html[data-theme="dark"] .daily-verse-social .daily-verse-action > button.active { color:#e7a96c !important; }
            html[data-theme="dark"] .daily-verse-action-count, html[data-theme="dark"] .daily-verse-action-label { color:#c7b7a5; }
            .daily-verse-more { position:relative; }
            .daily-verse-more-menu { bottom:58px !important; }
            .daily-comments-layout { display:flex; flex-direction:column; min-height:0; height:min(62vh,620px); }
            .daily-comments-layout .daily-comments-list { flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:0 4px 12px 0; }
            .daily-comments-layout .daily-comment-form { flex:0 0 auto; position:sticky; bottom:0; margin:10px 0 0; padding:12px 0 0; border-top:1px solid var(--line,#e8ddd0); background:var(--surface,#fffdfa); }
            .daily-comment-emoji-row { position:relative; display:flex; align-items:center; }
            .daily-emoji-toggle { width:38px; height:36px; border:1px solid var(--line,#e8ddd0); border-radius:9px; background:var(--bg,#faf6ee); color:var(--ink,#26170f); font-size:21px; }
            .daily-emoji-tray { position:absolute; left:0; bottom:43px; z-index:5; display:flex; flex-wrap:wrap; gap:5px; width:min(310px,90vw); padding:9px; border:1px solid var(--line,#e8ddd0); border-radius:12px; background:var(--surface,#fffdfa); box-shadow:0 8px 24px rgba(0,0,0,.16); }
            .daily-emoji-tray[hidden] { display:none; }
            .daily-emoji-tray button { border:0; background:transparent; border-radius:7px; padding:5px; font-size:21px; }
            .daily-comment-composer-row { display:flex; align-items:flex-end; gap:9px; }
            .daily-comment-composer-row textarea { flex:1; min-width:0; min-height:48px; max-height:120px; resize:vertical; }
            .daily-comment-composer-row .primary-btn { min-height:46px; padding:10px 16px; }
            .daily-comment-header { display:flex; align-items:center; gap:10px; }
            .daily-comment-avatar { flex:none; display:grid; place-items:center; width:38px; height:38px; overflow:hidden; border-radius:50%; background:var(--blue-pale,#f2e6d6); color:var(--blue,#78370f); font-weight:700; }
            .daily-comment-avatar img { width:100%; height:100%; object-fit:cover; }
            .daily-comment-details { display:flex; flex-direction:column; gap:2px; }
            .daily-comment-date { margin:0; }
            .daily-comment-like { display:inline-flex; align-items:center; gap:5px; margin-top:8px; padding:5px 8px; border:0; border-radius:8px; background:transparent; color:var(--muted,#74675b); font:inherit; font-size:12px; cursor:pointer; }
            .daily-comment-like.active { color:var(--blue,#78370f); font-weight:700; }
            .daily-comment-like:focus-visible, .daily-emoji-tray button:focus-visible { outline:2px solid var(--blue,#78370f); }
            #dailyFeatureTitle { color:var(--ink,#26170f); }
            #dailyFeatureSubtitle { color:var(--muted,#74675b); }
            html[data-theme="dark"] .daily-comments-layout .daily-comment-form { background:#2b1b12; border-color:#4a3425; }
            html[data-theme="dark"] .daily-comment-composer-row textarea { background:#1b100b; color:#fff5e8; border-color:#4a3425; }
            html[data-theme="dark"] .daily-emoji-toggle, html[data-theme="dark"] .daily-emoji-tray { background:#2b1b12; color:#fff5e8; border-color:#4a3425; }
            html[data-theme="dark"] .daily-comment-author, html[data-theme="dark"] .daily-comment-text { color:#fff5e8; }
            html[data-theme="dark"] .daily-comment-like { color:#c7b7a5; }
            html[data-theme="dark"] .daily-comment-like.active { color:#f2d9b7; }
            .daily-bible-toolbar { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin:0 0 16px; padding-bottom:14px; border-bottom:1px solid var(--line,#e8ddd0); }
            .daily-bible-field { display:flex; flex-direction:column; gap:5px; min-width:0; }
            .daily-bible-field label { font-size:10px; font-weight:800; letter-spacing:.08em; text-transform:uppercase; color:var(--muted,#74675b); }
            .daily-bible-field select { width:100%; height:40px; min-width:0; padding:0 11px; border:1px solid var(--line,#e8ddd0); border-radius:9px; background:var(--bg,#faf6ee); color:var(--ink,#26170f); font:600 13px 'Ranade',sans-serif; cursor:pointer; }
            .daily-bible-field select:focus { outline:none; border-color:var(--burnt,#873b13); }
            .daily-compare-group { margin-bottom:20px; }
            .daily-compare-group:last-child { margin-bottom:0; }
            .daily-compare-group-title { margin:0 0 8px; padding:6px 10px; border-radius:8px; background:var(--blue-pale,#f2e6d6); color:var(--blue,#78370f); font-size:11px; font-weight:800; letter-spacing:.08em; text-transform:uppercase; }
            html[data-theme="dark"] .daily-bible-field select { background:#1b100b; color:#fff5e8; border-color:#4a3425; }
            html[data-theme="dark"] .daily-compare-group-title { background:#49301f; color:#f2d9b7; }
            @media(max-width:520px) {
                .daily-verse-social {
                    gap:19px;
                }

                .daily-feature-panel {
                    padding:19px;
                }

                .daily-bible-toolbar {
                    grid-template-columns:1fr;
                }
            }
        `;

        document.head.appendChild(style);
    }


    /* CREATE POSTER MARKUP */

    function buildModePosterConfig(mode) {
        const modeBg = resolveBackgroundForAppearance(currentDailyPoster?.background, mode);
        return {
            type: modeBg?.type || '',
            color: modeBg?.color || '',
            background: getDailyPosterBackgroundValue(currentDailyPoster, modeBg),
            backgroundImage: getDailyPosterBackgroundImageSource(currentDailyPoster, modeBg),
            layout: modeBg?.layout || null
        };
    }

    function buildDailyPosterMarkup(verse, reference, full = false) {
        const appearance = getDailyPosterAppearance();
        const darkModeCfg = buildModePosterConfig('dark');
        const lightModeCfg = buildModePosterConfig('light');
        const activeCfg = appearance === 'light' ? lightModeCfg : darkModeCfg;

        const wrapper = window.createDailyVersePoster({
            verse,
            reference,
            full,
            appearance,
            background: activeCfg.background,
            backgroundImage: activeCfg.backgroundImage,
            layout: activeCfg.layout,
            modes: {
                dark: darkModeCfg,
                light: lightModeCfg
            },
            logo: getDailyPosterLogo(appearance),
            assetPrefix
        });

        requestAnimationFrame(() => {
            fitDailyPosterText(wrapper);
            updateDailyPosterLogoForBackground(wrapper);
        });

        return wrapper;
    }

    /* POSTER MODAL */

    function ensureDailyPosterModal() {
        let modal = document.getElementById('dailyPosterModal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'dailyPosterModal';
        modal.className = 'daily-poster-modal';

        modal.innerHTML = `
            <div class="daily-poster-modal-content">
                <button class="daily-poster-close" type="button" aria-label="Close poster">×</button>
                <div id="dailyPosterFullContent"></div>
                <div class="daily-poster-modal-actions" aria-label="Poster actions">
                    <button class="daily-poster-icon-button" type="button" id="dailyPosterShare" aria-label="Share poster" title="Share">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4"/></svg>
                    </button>
                    <button class="daily-poster-icon-button" type="button" id="dailyPosterDownload" aria-label="Download poster" title="Download">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/></svg>
                    </button>
                    <button class="daily-poster-icon-button daily-poster-theme-toggle" type="button" id="dailyPosterAppearanceToggle" aria-label="Switch poster to dark appearance" title="Toggle poster appearance">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2Z"/></svg>
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        modal.querySelector('.daily-poster-close').onclick = closeDailyPoster;
        modal.addEventListener('click', event => {
            if (event.target === modal) closeDailyPoster();
        });

        modal.querySelector('#dailyPosterShare').onclick = shareDailyPoster;
        modal.querySelector('#dailyPosterDownload').onclick = downloadDailyPoster;

        modal.querySelector('#dailyPosterAppearanceToggle').onclick = () => {
            const next = getDailyPosterAppearance() === 'dark' ? 'light' : 'dark';
            manualPosterAppearance = next;
            applyDailyPosterAppearance(next, modal.querySelector('.daily-poster-full'));
        };

        return modal;
    }

    function openDailyPoster() {
        if (!currentDailyPoster) return;
        manualPosterAppearance = null;

        const modal = ensureDailyPosterModal();
        const content = modal.querySelector('#dailyPosterFullContent');

        content.replaceChildren(
            buildDailyPosterMarkup(
                currentDailyPoster.verse,
                currentDailyPoster.reference,
                true
            )
        );

        applyDailyPosterAppearance(getDailyPosterAppearance(), content.querySelector('.daily-poster-full'));
        modal.classList.add('show');
        document.documentElement.classList.add('modal-open');
        document.body.classList.add('modal-open');
    }

    function closeDailyPoster() {
        manualPosterAppearance = null;
        const modal = document.getElementById('dailyPosterModal');
        if (modal) modal.classList.remove('show');

        document.documentElement.classList.remove('modal-open');
        document.body.classList.remove('modal-open');
    }


    /* POSTER CANVAS */

    function getCanvasTextLines(ctx, text, maxWidth) {
        const words = String(text).split(/\s+/);
        const lines = [];
        let line = '';

        for (const word of words) {
            const candidate = line ? `${line} ${word}` : word;

            if (ctx.measureText(candidate).width > maxWidth && line) {
                lines.push(line);
                line = word;
            } else {
                line = candidate;
            }
        }

        if (line) lines.push(line);
        return lines;
    }

    function drawCanvasCenteredLines(ctx, lines, centerX, firstY, lineHeight) {
        lines.forEach((line, index) => {
            ctx.fillText(line, centerX, firstY + index * lineHeight);
        });
    }

    function createDailyPosterCanvas() {
        return new Promise((resolve, reject) => {
            if (!currentDailyPoster) {
                reject(new Error('No daily poster is available.'));
                return;
            }

            /* Export at 1.5x for improved sharpness while keeping mobile canvas size moderate. */
            const exportScale = 1.5;
            const canvas = document.createElement('canvas');
            canvas.width = 1620;
            canvas.height = 2025;

            const ctx = canvas.getContext('2d');

            if (!ctx) {
                reject(new Error('Your browser cannot create the poster.'));
                return;
            }

            /* Draw at the same 1080x1350 dimensions used by the poster layout. */
            ctx.scale(exportScale, exportScale);

            const drawPoster = async background => {
                const width = 1080;
                const height = 1350;
                const appearance = getDailyPosterAppearance();
                const activeBg = resolveBackgroundForAppearance(currentDailyPoster?.background, appearance);
                const L = normalizePosterLayout(activeBg?.layout);
                const hasCustomLayout = Boolean(activeBg?.layout);
                const isLightToggle = appearance === 'light';
                const effectiveTheme = L.textTheme === 'auto' ? (isLightToggle ? 'light' : 'dark') : L.textTheme;
                const effectiveCardColor = effectiveTheme === 'light'
                    ? '#fff9ef'
                    : effectiveTheme === 'dark'
                        ? '#120d0a'
                        : L.cardColor;
                const effectiveCardOpacity = effectiveTheme === 'none'
                    ? 0
                    : L.textTheme === 'auto'
                        ? (isLightToggle ? Math.max(L.cardOpacity, 0.84) : L.cardOpacity)
                        : L.cardOpacity;
                const isLightBackdrop = effectiveTheme !== 'none' && effectiveCardOpacity >= 0.28
                    ? isHexLight(effectiveCardColor)
                    : false;
                const showPanel = effectiveTheme !== 'none' && effectiveCardOpacity > 0.01;

                const autoQuoteColor = isLightBackdrop ? '#382316' : '#fffaf4';
                const autoRefColor = isLightBackdrop ? '#563923' : '#f6e8d8';
                const autoLabelColor = isLightBackdrop ? 'rgba(69,40,23,.98)' : 'rgba(255,248,239,.98)';
                const quoteColor = L.textColor !== 'auto' ? L.textColor : autoQuoteColor;
                const refColor = L.refColor !== 'auto' ? L.refColor : (L.textColor !== 'auto' ? L.textColor : autoRefColor);
                const labelColor = L.labelColor !== 'auto' ? L.labelColor : (L.textColor !== 'auto' ? L.textColor : autoLabelColor);

                const fontFamily = resolveFontFamily(L.textFont);
                const refFontFamily = resolveFontFamily(L.refFont === 'inherit' ? L.textFont : L.refFont);
                const labelFontFamily = resolveFontFamily(L.labelFont === 'inherit' ? L.textFont : L.labelFont);
                const quoteFontPrefix = `${L.textItalic ? 'italic ' : ''}${L.textWeight} `;
                const refFontPrefix = `${L.refItalic ? 'italic ' : ''}${L.refWeight} `;
                const labelFontPrefix = `${L.labelItalic ? 'italic ' : ''}${L.labelWeight} `;
                const resolvedRefAlign = L.refAlign === 'inherit' ? L.textAlign : L.refAlign;
                const resolvedLabelAlign = L.labelAlign === 'inherit' ? L.textAlign : L.labelAlign;

                try {
                    if (document.fonts?.load) {
                        await document.fonts.load(`${L.textWeight} 48px Ranade`);
                    }
                } catch {}

                ctx.fillStyle = '#30251e';
                ctx.fillRect(0, 0, width, height);

                /* Use intrinsic image or offscreen canvas dimensions. */
                const backgroundWidth = background?.naturalWidth || background?.width || 0;
                const backgroundHeight = background?.naturalHeight || background?.height || 0;

                if (!backgroundWidth || !backgroundHeight) {
                    throw new Error('The poster background did not load correctly for export. Please try again.');
                }

                const baseScale = Math.max(width / backgroundWidth, height / backgroundHeight);
                const imageWidth = backgroundWidth * baseScale * L.bgScale;
                const imageHeight = backgroundHeight * baseScale * L.bgScale;
                const imageX = (width - imageWidth) * (L.bgX / 100);
                const imageY = (height - imageHeight) * (L.bgY / 100);

                ctx.drawImage(
                    background,
                    imageX,
                    imageY,
                    imageWidth,
                    imageHeight
                );

                if (activeBg?.type !== 'color' && L.bgTintOpacity > 0) {
                    ctx.fillStyle = rgbaFromHex(L.bgColor, L.bgTintOpacity);
                    ctx.fillRect(0, 0, width, height);
                }

                if (activeBg?.type !== 'color') {
                    /* A gentle edge shade improves contrast without hiding the illustration. */
                    const edgeShade = ctx.createLinearGradient(0, 0, 0, height);
                    edgeShade.addColorStop(0, 'rgba(8,10,14,.18)');
                    edgeShade.addColorStop(.48, 'rgba(8,10,14,.04)');
                    edgeShade.addColorStop(1, 'rgba(8,10,14,.25)');
                    ctx.fillStyle = edgeShade;
                    ctx.fillRect(0, 0, width, height);
                }

                ctx.textBaseline = 'alphabetic';

                /* Fit and position the verse box according to the admin layout. */
                const quote = `“${currentDailyPoster.verse}”`;
                const panelWidth = Math.min(width - 80, Math.round(width * (L.cardWidth / 100)));
                const maxTextWidth = Math.max(240, panelWidth - 96);
                const baseFontSize = quote.length > 260 ? 38 : quote.length > 180 ? 43 : 48;
                let fontSize = Math.round(baseFontSize * L.textScale);
                let lineHeight = Math.round(fontSize * L.textLineHeight);
                let lines = [];

                do {
                    ctx.font = `${quoteFontPrefix}${fontSize}px ${fontFamily}`;
                    lines = getCanvasTextLines(ctx, quote, maxTextWidth);
                    lineHeight = Math.round(fontSize * L.textLineHeight);
                    if (lines.length * lineHeight <= Math.round(height * 0.54) || fontSize <= 22) break;
                    fontSize -= 2;
                } while (fontSize >= 22);

                const referenceFontSize = Math.round(30 * L.refScale);
                const refLineH = Math.round(referenceFontSize * 1.4);
                ctx.font = `${refFontPrefix}${referenceFontSize}px ${refFontFamily}`;
                const refPadX = Math.round(24 * L.refBgPad);
                const refPadY = Math.round(11 * L.refBgPad);
                const referenceLines = getCanvasTextLines(
                    ctx,
                    currentDailyPoster.reference,
                    Math.max(180, maxTextWidth - refPadX * 2)
                );

                const quoteHeight = lines.length * lineHeight;
                const referenceTextWidth = referenceLines.reduce((mx, ln) => Math.max(mx, ctx.measureText(ln).width), 0);
                const defaultRefBgHex = !showPanel || effectiveCardOpacity <= 0.08
                    ? '#100a06'
                    : isLightBackdrop
                        ? '#503018'
                        : '#ffffff';
                const defaultRefBgOpacity = !showPanel || effectiveCardOpacity <= 0.08
                    ? 0.38
                    : isLightBackdrop
                        ? 0.10
                        : 0.14;
                const refBgHex = L.refBgColor !== 'auto' ? L.refBgColor : defaultRefBgHex;
                const refBgAlpha = L.refBgOpacity >= 0 ? L.refBgOpacity : defaultRefBgOpacity;
                const hasRefFill = refBgAlpha > 0.005;
                const hasRefBorder = L.refBgBorderStyle !== 'none' && L.refBgBorderWidth > 0;
                const hasRefShape = hasRefFill || hasRefBorder;

                const refBoxW = Math.min(maxTextWidth, Math.round(referenceTextWidth + refPadX * 2));
                const refBoxH = Math.round(referenceLines.length * refLineH + refPadY * 2 - referenceFontSize * 0.22);
                const referenceHeight = hasRefShape ? Math.max(refBoxH, referenceLines.length * refLineH) : referenceLines.length * refLineH;
                const cleanLabel = String(L.posterLabel || '').trim();
                const labelFontSize = Math.round(25 * L.labelScale);
                const labelHeight = cleanLabel ? Math.round(labelFontSize * 1.44) : 0;
                const contentHeight = quoteHeight + 28 + referenceHeight + (cleanLabel ? 24 + labelHeight : 0);
                const panelHeight = contentHeight + 104;

                const desiredPanelX = width * (L.textX / 100) - panelWidth / 2;
                const panelX = Math.round(Math.max(36, Math.min(width - panelWidth - 36, desiredPanelX)));
                const desiredPanelY = hasCustomLayout
                    ? height * (L.textY / 100) - panelHeight / 2
                    : Math.max(332, Math.round((height + 80 - contentHeight) / 2) - 58);
                const panelY = Math.round(Math.max(36, Math.min(height - panelHeight - 36, desiredPanelY)));
                const contentTop = panelY + 52;
                const scaledRadius = Math.round(L.cardRadius * 1.5);

                if (showPanel) {
                    ctx.fillStyle = rgbaFromHex(effectiveCardColor, effectiveCardOpacity);
                    ctx.beginPath();
                    ctx.roundRect(panelX, panelY, panelWidth, panelHeight, scaledRadius);
                    ctx.fill();
                    if (effectiveCardOpacity > 0.06) {
                        ctx.strokeStyle = isLightBackdrop ? 'rgba(83,54,31,0.18)' : 'rgba(255,255,255,0.22)';
                        ctx.lineWidth = 2;
                        ctx.stroke();
                    }
                }

                if (L.textShadow) {
                    ctx.shadowColor = isLightBackdrop && L.textColor === 'auto'
                        ? 'rgba(255,255,255,0.45)'
                        : showPanel && effectiveCardOpacity > 0.2
                            ? 'rgba(0,0,0,0.42)'
                            : 'rgba(0,0,0,0.72)';
                    ctx.shadowBlur = showPanel && effectiveCardOpacity > 0.2 ? 10 : 18;
                    ctx.shadowOffsetY = 3;
                } else {
                    ctx.shadowColor = 'transparent';
                    ctx.shadowBlur = 0;
                    ctx.shadowOffsetY = 0;
                }

                const anchorForAlign = a => (
                    a === 'left' ? panelX + 52 : a === 'right' ? panelX + panelWidth - 52 : panelX + panelWidth / 2
                );

                ctx.textAlign = L.textAlign;
                ctx.fillStyle = quoteColor;
                ctx.font = `${quoteFontPrefix}${fontSize}px ${fontFamily}`;
                const quoteFirstY = contentTop + fontSize;
                drawCanvasCenteredLines(ctx, lines, anchorForAlign(L.textAlign), quoteFirstY, lineHeight);

                const refBlockTop = quoteFirstY + quoteHeight + 24;
                const referenceFirstY = refBlockTop + (hasRefShape ? refPadY : 0) + Math.round(referenceFontSize * 0.86);

                if (hasRefShape) {
                    const refBoxX = resolvedRefAlign === 'left'
                        ? panelX + 52
                        : resolvedRefAlign === 'right'
                            ? panelX + panelWidth - 52 - refBoxW
                            : panelX + panelWidth / 2 - refBoxW / 2;
                    const textCenterY = referenceFirstY + ((referenceLines.length - 1) * refLineH) / 2 - referenceFontSize * 0.34;
                    const refBoxY = Math.round(textCenterY - refBoxH / 2);
                    const refBoxRadius = L.refBgRadius >= 30
                        ? refBoxH / 2
                        : Math.min(refBoxH / 2, Math.round(L.refBgRadius * 1.5));

                    ctx.save();
                    ctx.shadowColor = 'transparent';
                    ctx.shadowBlur = 0;
                    ctx.shadowOffsetY = 0;
                    ctx.beginPath();
                    ctx.roundRect(refBoxX, refBoxY, refBoxW, refBoxH, refBoxRadius);
                    if (hasRefFill) {
                        ctx.fillStyle = rgbaFromHex(refBgHex, refBgAlpha);
                        ctx.fill();
                    }
                    if (hasRefBorder) {
                        const scaledBw = Math.max(1.5, Math.round(L.refBgBorderWidth * 1.8));
                        ctx.strokeStyle = L.refBgBorderColor !== 'auto' ? L.refBgBorderColor : refColor;
                        ctx.lineWidth = scaledBw;
                        if (L.refBgBorderStyle === 'dashed') ctx.setLineDash([scaledBw * 4.5, scaledBw * 3]);
                        else if (L.refBgBorderStyle === 'dotted') ctx.setLineDash([scaledBw, scaledBw * 2.2]);
                        else ctx.setLineDash([]);
                        ctx.stroke();
                    }
                    ctx.restore();
                }

                ctx.textAlign = hasRefShape ? 'center' : resolvedRefAlign;
                const refDrawX = hasRefShape
                    ? (resolvedRefAlign === 'left'
                        ? panelX + 52 + refBoxW / 2
                        : resolvedRefAlign === 'right'
                            ? panelX + panelWidth - 52 - refBoxW / 2
                            : panelX + panelWidth / 2)
                    : anchorForAlign(resolvedRefAlign);
                ctx.fillStyle = refColor;
                ctx.font = `${refFontPrefix}${referenceFontSize}px ${refFontFamily}`;
                drawCanvasCenteredLines(ctx, referenceLines, refDrawX, referenceFirstY, refLineH);

                if (cleanLabel) {
                    ctx.textAlign = resolvedLabelAlign;
                    ctx.fillStyle = labelColor;
                    ctx.font = `${labelFontPrefix}${labelFontSize}px ${labelFontFamily}`;
                    const labelY = refBlockTop + referenceHeight + 34;
                    ctx.fillText(cleanLabel, anchorForAlign(resolvedLabelAlign), labelY);
                }

                ctx.shadowColor = 'transparent';
                ctx.shadowBlur = 0;
                ctx.shadowOffsetY = 0;

                /* Place and scale the Daily Word logo according to the admin layout. */
                const logo = new Image();
                logo.crossOrigin = 'anonymous';

                logo.onload = () => {
                    try {
                        const maxLogoWidth = 260 * L.logoScale;
                        const maxLogoHeight = 105 * L.logoScale;
                        const logoScaleRatio = Math.min(
                            maxLogoWidth / logo.naturalWidth,
                            maxLogoHeight / logo.naturalHeight
                        );
                        const logoWidth = logo.naturalWidth * logoScaleRatio;
                        const logoHeight = logo.naturalHeight * logoScaleRatio;
                        const desiredLogoX = hasCustomLayout
                            ? width * (L.logoX / 100) - logoWidth / 2
                            : (width - logoWidth) / 2;
                        const desiredLogoY = hasCustomLayout
                            ? height * (L.logoY / 100) - logoHeight / 2
                            : 45 + (105 - logoHeight) / 2;
                        const logoX = Math.max(24, Math.min(width - logoWidth - 24, desiredLogoX));
                        const logoY = Math.max(20, Math.min(height - logoHeight - 20, desiredLogoY));

                        ctx.drawImage(logo, logoX, logoY, logoWidth, logoHeight);
                    } catch {}
                    resolve(canvas);
                };
                logo.onerror = () => resolve(canvas);
                let useLightLogo = appearance === 'dark';
                if (L.logoTone === 'light') {
                    useLightLogo = true;
                } else if (L.logoTone === 'dark') {
                    useLightLogo = false;
                } else if (bg?.type === 'color' && bg.color) {
                    useLightLogo = !isHexLight(bg.color);
                } else {
                    try {
                        const luminance = getPosterBackgroundLuminance(background, L);
                        if (luminance !== null) useLightLogo = luminance < 0.48;
                    } catch {}
                }
                logo.src = useLightLogo ? assetPrefix + 'assets/logo1.png' : assetPrefix + 'assets/logo2.png';
            };

            const bg = resolveBackgroundForAppearance(currentDailyPoster?.background, getDailyPosterAppearance());

            if (bg?.type === 'svg' && bg.scene) {
                if (!window.VerseBG || typeof window.VerseBG.png !== 'function') {
                    reject(new Error('The Daily Word SVG illustration is not available. Please refresh and try again.'));
                    return;
                }

                const exportDay = Number(bg.dayNumber || 0) || dayNumberFromPosterDate(currentDailyPoster?.dateKey);
                window.VerseBG.png(bg.scene, { width: 1620, height: 2025, day: exportDay || undefined })
                    .then(blob => {
                        if (!blob) throw new Error('The SVG illustration could not be exported.');
                        const imageUrl = URL.createObjectURL(blob);
                        const background = new Image();
                        background.onload = () => {
                            URL.revokeObjectURL(imageUrl);
                            if (!background.naturalWidth || !background.naturalHeight) {
                                reject(new Error('The chapter illustration loaded without usable image dimensions.'));
                                return;
                            }
                            drawPoster(background);
                        };
                        background.onerror = () => {
                            URL.revokeObjectURL(imageUrl);
                            reject(new Error('The SVG illustration could not be loaded into the poster.'));
                        };
                        background.src = imageUrl;
                    })
                    .catch(error => {
                        console.error('Daily Word SVG poster export:', error);
                        reject(error);
                    });
                return;
            }

            if (bg?.type === 'image' && bg.url) {
                const loadImageElement = (src, useCrossOrigin, revokeAfter) => new Promise((res, rej) => {
                    const img = new Image();
                    if (useCrossOrigin) img.crossOrigin = 'anonymous';
                    img.onload = () => {
                        if (revokeAfter) URL.revokeObjectURL(src);
                        if (!img.naturalWidth || !img.naturalHeight) {
                            rej(new Error('The poster image loaded without usable dimensions.'));
                            return;
                        }
                        res(img);
                    };
                    img.onerror = () => {
                        if (revokeAfter) URL.revokeObjectURL(src);
                        rej(new Error('The poster image could not be loaded for export.'));
                    };
                    img.src = src;
                });

                fetch(bg.url, { mode: 'cors' })
                    .then(res => {
                        if (!res.ok) throw new Error('Image fetch failed.');
                        return res.blob();
                    })
                    .then(blob => {
                        const objectUrl = URL.createObjectURL(blob);
                        return loadImageElement(objectUrl, false, true);
                    })
                    .catch(() => loadImageElement(bg.url, true, false))
                    .then(drawPoster)
                    .catch(error => {
                        console.error('Daily Word image poster export:', error);
                        reject(error);
                    });
                return;
            }

            const fallbackCanvas = document.createElement('canvas');
            fallbackCanvas.width = 1080;
            fallbackCanvas.height = 1350;
            const fbCtx = fallbackCanvas.getContext('2d');
            if (!fbCtx) {
                reject(new Error('Your browser cannot create the poster background.'));
                return;
            }
            if (bg?.type === 'color' && bg.color) {
                fbCtx.fillStyle = normalizeHex(bg.color, '#542407');
            } else {
                const fbGrad = fbCtx.createLinearGradient(0, 0, 1080, 1350);
                fbGrad.addColorStop(0, '#2b180e');
                fbGrad.addColorStop(0.52, '#542407');
                fbGrad.addColorStop(1, '#873b13');
                fbCtx.fillStyle = fbGrad;
            }
            fbCtx.fillRect(0, 0, 1080, 1350);
            drawPoster(fallbackCanvas);
        });
    }

    async function downloadDailyPoster() {
        try {
            showToast('Preparing your poster...');

            const canvas = await createDailyPosterCanvas();

            canvas.toBlob(blob => {
                if (!blob) {
                    showToast('Unable to create the poster image.');
                    return;
                }

                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');

                link.href = url;
                link.download = 'Daily-Word-Verse-of-the-Day.png';

                document.body.appendChild(link);
                link.click();
                link.remove();

                setTimeout(() => URL.revokeObjectURL(url), 1000);
                showToast('Poster downloaded.');
            }, 'image/png');

        } catch (error) {
            console.error('Poster download:', error);
            showToast('Unable to download the poster.');
        }
    }

    async function shareDailyPoster() {
        try {
            const canvas = await createDailyPosterCanvas();
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

            if (!blob) throw new Error('Poster image could not be created.');

            const file = new File([blob], 'Daily-Word-Verse.png', { type: 'image/png' });

            const shareCaption =
                `BIBLE VERSE OF THE DAY\n\n${currentDailyPoster.verse}\n\n${currentDailyPoster.reference}\n\n${location.origin}`;

            if (navigator.share && navigator.canShare?.({ files: [file] })) {
                await navigator.share({
                    title: 'BIBLE VERSE OF THE DAY',
                    text: shareCaption,
                    files: [file]
                });
                return;
            }

            await navigator.clipboard.writeText(shareCaption);

            showToast('Verse copied. You can now share it.');

        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('Poster sharing:', error);
                showToast('Sharing is unavailable on this browser.');
            }
        }
    }


    /* DAILY VERSE ICONS */

    function dailyVerseIcon(name) {
        const icons = {
            like: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.6c0 5.4-8.8 11-8.8 11s-8.8-5.6-8.8-11A4.6 4.6 0 0 1 12 6.5a4.6 4.6 0 0 1 8.8 2.1Z"/></svg>',
            comment: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.5a8.2 8.2 0 0 1-8.5 8.2 9.1 9.1 0 0 1-4-.9L3 20l1.4-4.5a8 8 0 0 1-1.4-4A8.2 8.2 0 0 1 11.5 3h.5a8.2 8.2 0 0 1 8.5 8.5Z"/></svg>',
            share: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4"/></svg>',
            more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>'
        };

        return icons[name] || '';
    }

    function renderDailyVerseActions(card) {
        let actions = card.querySelector('.daily-verse-social');
        if (!actions) {
            actions = window.createDailyVerseActions();
            card.appendChild(actions);
        }
        loadDailyVerseLikeState();
        loadDailyVerseCommentCount();
        loadDailyVerseShareCount();
    }

    async function loadDailyVerseShareCount() {
        const countElement = document.getElementById('dailyVerseShareCount');
        if (!countElement || !currentDailyPoster) return;
        try {
            const sb = await getSupabase();
            const { count, error } = await sb.from('daily_verse_shares')
                .select('id', { count: 'exact', head: true })
                .eq('verse_date', dailyVerseDateKey())
                .eq('verse_reference', currentDailyPoster.reference);
            if (error) throw error;
            countElement.textContent = count || 0;
        } catch (error) {
            console.warn('Daily verse share count:', error.message);
        }
    }

    async function recordDailyVerseShare() {
        if (!currentDailyPoster) return false;
        try {
            const sb = await getSupabase();
            const { data: sessionData } = await sb.auth.getSession();
            const { error } = await sb.from('daily_verse_shares').insert({
                verse_date: dailyVerseDateKey(),
                verse_reference: currentDailyPoster.reference,
                user_id: sessionData.session?.user?.id || null
            });
            if (error) throw error;
            await loadDailyVerseShareCount();
            return true;
        } catch (error) {
            console.warn('Unable to record verse share:', error.message);
            return false;
        }
    }

    function dailyVerseIdentity() {
        if (!currentDailyPoster) return null;

        return {
            reference: currentDailyPoster.reference,
            verse: currentDailyPoster.verse,
            plan_reference: currentDailyPoster.chapterReference || todayPlanReference()
        };
    }

    function dailyVerseDateKey() {
        if (currentDailyPoster?.dateKey) return currentDailyPoster.dateKey;
        const date = getLagosDate();
        if (date.year < 2027) return '2027-01-01';
        return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
    }

    async function loadDailyVerseLikeState() {
        const button = document.querySelector('[data-daily-action="like"]');
        const countElement = document.getElementById('dailyVerseLikeCount');

        if (!button || !countElement || !currentDailyPoster) return;

        try {
            const sb = await getSupabase();
            const identity = dailyVerseIdentity();

            const { count, error: countError } = await sb
                .from('daily_verse_likes')
                .select('id', { count: 'exact', head: true })
                .eq('verse_date', dailyVerseDateKey())
                .eq('verse_reference', identity.reference);

            if (countError) throw countError;

            countElement.textContent = count || 0;

            const { data: sessionData } = await sb.auth.getSession();
            const user = sessionData.session?.user;

            if (user) {
                const { data, error } = await sb
                    .from('daily_verse_likes')
                    .select('id')
                    .eq('verse_date', dailyVerseDateKey())
                    .eq('user_id', user.id)
                    .maybeSingle();

                if (error) throw error;

                button.classList.toggle('active', !!data);
            } else {
                button.classList.remove('active');
            }
        } catch (error) {
            console.warn('Daily verse likes:', error.message);
        }
    }

    async function toggleDailyVerseLike() {
        if (!currentDailyPoster) return;

        const likeButton = document.querySelector('[data-daily-action="like"]');
        if (likeButton?.dataset.busy === 'true') return;
        if (likeButton) {
            likeButton.dataset.busy = 'true';
            likeButton.disabled = true;
        }

        try {
            const sb = await getSupabase();
            const { data: sessionData } = await sb.auth.getSession();
            const user = sessionData.session?.user;

            if (!user) {
                showToast('Please log in to like the daily verse.');
                return;
            }

            const identity = dailyVerseIdentity();
            const dateKey = dailyVerseDateKey();

            const { data: existing, error: findError } = await sb
                .from('daily_verse_likes')
                .select('id')
                .eq('verse_date', dateKey)
                .eq('user_id', user.id)
                .maybeSingle();

            if (findError) throw findError;

            if (existing) {
                const { error } = await sb
                    .from('daily_verse_likes')
                    .delete()
                    .eq('id', existing.id);

                if (error) throw error;
            } else {
                const { error } = await sb
                    .from('daily_verse_likes')
                    .insert({
                        verse_date: dateKey,
                        verse_reference: identity.reference,
                        user_id: user.id
                    });

                if (error) throw error;
            }

            await loadDailyVerseLikeState();

        } catch (error) {
            console.error('Daily verse like:', error);
            showToast(friendlyAuthError(error));
        } finally {
            if (likeButton) {
                likeButton.dataset.busy = 'false';
                likeButton.disabled = false;
            }
        }
    }


    /* DAILY VERSE MODALS */

    function ensureDailyFeatureModal() {
        let modal = document.getElementById('dailyFeatureModal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'dailyFeatureModal';
        modal.className = 'daily-feature-modal';

        modal.innerHTML = `
            <section class="daily-feature-panel" role="dialog" aria-modal="true">
                <button type="button" class="daily-feature-close" aria-label="Close">×</button>
                <h2 id="dailyFeatureTitle"></h2>
                <p class="daily-feature-subtitle" id="dailyFeatureSubtitle"></p>
                <div class="daily-feature-content" id="dailyFeatureContent"></div>
            </section>
        `;

        document.body.appendChild(modal);

        modal.querySelector('.daily-feature-close').onclick = closeDailyFeatureModal;

        modal.addEventListener('click', event => {
            if (event.target === modal) closeDailyFeatureModal();
        });

        return modal;
    }

    function openDailyFeatureModal(title, subtitle = '') {
        const modal = ensureDailyFeatureModal();

        modal.querySelector('#dailyFeatureTitle').textContent = title;
        const subtitleElement = modal.querySelector('#dailyFeatureSubtitle');
        subtitleElement.textContent = subtitle;
        subtitleElement.hidden = !String(subtitle || '').trim();
        modal.querySelector('#dailyFeatureContent').replaceChildren();

        modal.classList.add('show');
        document.documentElement.classList.add('modal-open');
        document.body.classList.add('modal-open');

        return modal.querySelector('#dailyFeatureContent');
    }

    function closeDailyFeatureModal() {
        const modal = document.getElementById('dailyFeatureModal');
        if (modal) modal.classList.remove('show');

        document.documentElement.classList.remove('modal-open');
        document.body.classList.remove('modal-open');
    }


    /* TRANSLATION GROUPING HELPERS */

    const DEFAULT_LANGUAGE_ORDER = ['English', 'Yoruba', 'Igbo', 'Hausa', 'Nigerian Pidgin'];
    const LEGACY_TRANSLATION_MAP = {
        YORUBA: 'YBCV',
        IGBO: 'IGBOB',
        HAUSA: 'OHCB',
        PIDGIN: 'PCM'
    };

    function resolveTranslationKey(rawKey) {
        const upper = String(rawKey || '').trim().toUpperCase();
        if (upper && BIBLE_TRANSLATIONS?.[upper]) return upper;
        const mapped = LEGACY_TRANSLATION_MAP[upper];
        if (mapped && BIBLE_TRANSLATIONS?.[mapped]) return mapped;
        return BIBLE_TRANSLATIONS?.NKJV ? 'NKJV' : (Object.keys(BIBLE_TRANSLATIONS || {})[0] || 'KJV');
    }

    function readStoredTranslationKey() {
        try {
            return resolveTranslationKey(localStorage.getItem('dw-bible-translation') || 'NKJV');
        } catch {
            return resolveTranslationKey('NKJV');
        }
    }

    function storeTranslationKey(key) {
        try {
            localStorage.setItem('dw-bible-translation', key);
        } catch {}
    }

    function getTranslationGroups(languageFilter = 'All') {
        const entries = Object.entries(BIBLE_TRANSLATIONS || {});
        const knownOrder = [...DEFAULT_LANGUAGE_ORDER];
        entries.forEach(([, meta]) => {
            const lang = meta?.language || 'English';
            if (!knownOrder.includes(lang)) knownOrder.push(lang);
        });

        const selectedLanguages = languageFilter && languageFilter !== 'All'
            ? knownOrder.filter(lang => lang === languageFilter)
            : knownOrder;

        return selectedLanguages
            .map(language => ({
                language,
                items: entries
                    .filter(([, meta]) => (meta?.language || 'English') === language)
                    .map(([key, meta]) => ({ key, ...meta }))
            }))
            .filter(group => group.items.length > 0);
    }

    function populateGroupedVersionSelect(select, languageFilter, selectedKey) {
        if (!select) return;
        const groups = getTranslationGroups(languageFilter);
        select.replaceChildren();

        groups.forEach(group => {
            const optgroup = document.createElement('optgroup');
            optgroup.label = group.language;
            group.items.forEach(item => {
                const option = document.createElement('option');
                option.value = item.key;
                option.textContent = `${item.key} — ${item.name || item.key}`;
                optgroup.appendChild(option);
            });
            select.appendChild(optgroup);
        });

        const available = groups.flatMap(g => g.items.map(i => i.key));
        if (available.includes(selectedKey)) {
            select.value = selectedKey;
        } else if (available.length) {
            select.value = available[0];
        }
    }


    /* READ THE FULL CHAPTER */

    function readDailyChapterLayout() {
        try {
            return localStorage.getItem('dw-bible-layout') === 'verse' ? 'verse' : 'paragraph';
        } catch {
            return 'paragraph';
        }
    }

    function saveDailyChapterLayout(mode) {
        try {
            localStorage.setItem('dw-bible-layout', mode === 'verse' ? 'verse' : 'paragraph');
        } catch {}
    }

    function renderFormattedDailyChapter(passage, target) {
        target.replaceChildren();

        const masthead = document.createElement('div');
        masthead.className = 'daily-chapter-masthead';
        const mTitle = document.createElement('h3');
        mTitle.className = 'daily-chapter-masthead-title';
        mTitle.textContent = passage.reference || '';
        const mVer = document.createElement('p');
        mVer.className = 'daily-chapter-masthead-version';
        mVer.textContent = passage.translation || '';
        masthead.append(mTitle, mVer);
        target.appendChild(masthead);

        const rawHtml = String(passage.content || '').trim();
        if (!rawHtml) {
            const fallbackP = document.createElement('p');
            fallbackP.className = 'daily-chapter-paragraph';
            (passage.verses || []).forEach((verse, idx) => {
                const span = document.createElement('span');
                span.className = 'daily-chapter-verse';
                const num = document.createElement('sup');
                num.className = 'daily-chapter-vnum';
                num.textContent = String(verse.number);
                const txt = document.createElement('span');
                txt.className = 'daily-chapter-verse-text';
                txt.textContent = verse.text;
                span.append(num, txt);
                fallbackP.appendChild(span);
                if (idx < passage.verses.length - 1) {
                    fallbackP.appendChild(document.createTextNode(' '));
                }
            });
            target.appendChild(fallbackP);
            return;
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(rawHtml, 'text/html');
        const allowed = new Set(['P', 'DIV', 'SPAN', 'I', 'EM', 'B', 'STRONG', 'H1', 'H2', 'H3', 'H4', 'SUP', 'SUB', 'BR', 'SMALL', 'Q']);

        function cleanNode(root) {
            [...root.childNodes].forEach(child => {
                if (child.nodeType === Node.ELEMENT_NODE) {
                    if (!allowed.has(child.tagName)) {
                        const frag = doc.createDocumentFragment();
                        while (child.firstChild) frag.appendChild(child.firstChild);
                        child.replaceWith(frag);
                        return;
                    }
                    const cls = child.getAttribute('class') || '';
                    const vNum = child.getAttribute('data-number') || '';
                    const tokens = cls.split(/\s+/).filter(Boolean);
                    if (tokens.some(t => /^cl$/i.test(t))) {
                        child.remove();
                        return;
                    }
                    const isVerse = tokens.some(t => /^(v|verse-number)$/i.test(t));
                    const isHeading = /^H[1-4]$/.test(child.tagName) ||
                        tokens.some(t => /^(s[1-4]?|ms[1-3]?|mt[1-4]?|heading|section-heading|bible-section-heading|title)$/i.test(t));
                    const isIntro = tokens.some(t => /^(d|intro|bible-intro-text)$/i.test(t));
                    const isSmallCaps = tokens.some(t => /^(sc|nd)$/i.test(t));
                    const isItalic = tokens.some(t => /^(it|add)$/i.test(t));
                    const isPoetry = tokens.some(t => /^(q[1-4]?|li[1-4]?)$/i.test(t));

                    [...child.attributes].forEach(attr => child.removeAttribute(attr.name));
                    if (isVerse) child.classList.add('v');
                    if (/^\d+$/.test(vNum)) child.setAttribute('data-number', vNum);
                    if (isHeading) child.classList.add('daily-chapter-heading');
                    if (isIntro) child.classList.add('daily-chapter-intro');
                    if (isSmallCaps) child.classList.add('daily-chapter-small-caps');
                    if (isItalic) child.classList.add('daily-chapter-italic');
                    if (isPoetry) child.classList.add('daily-chapter-poetry');
                    cleanNode(child);
                } else if (child.nodeType !== Node.TEXT_NODE) {
                    child.remove();
                }
            });
        }

        cleanNode(doc.body);

        const markerSelector = 'span.v, span.verse-number, sup.verse-number';
        const allMarkers = [...doc.body.querySelectorAll(markerSelector)];

        if (!allMarkers.length && Array.isArray(passage.verses) && passage.verses.length) {
            const p = document.createElement('p');
            p.className = 'daily-chapter-paragraph';
            passage.verses.forEach((verse, idx) => {
                const span = document.createElement('span');
                span.className = 'daily-chapter-verse';
                const num = document.createElement('sup');
                num.className = 'daily-chapter-vnum';
                num.textContent = String(verse.number);
                const txt = document.createElement('span');
                txt.className = 'daily-chapter-verse-text';
                txt.textContent = verse.text;
                span.append(num, txt);
                p.appendChild(span);
                if (idx < passage.verses.length - 1) p.appendChild(document.createTextNode(' '));
            });
            target.appendChild(p);
            return;
        }

        function appendFormattedBlock(blockNode) {
            const isPoetry = blockNode.classList?.contains('daily-chapter-poetry');
            const markers = [...blockNode.querySelectorAll(markerSelector)];
            if (!markers.length) {
                const txt = blockNode.textContent.trim();
                if (!txt) return;
                const p = document.createElement('p');
                p.className = blockNode.classList?.contains('daily-chapter-intro')
                    ? 'daily-chapter-intro'
                    : isPoetry
                        ? 'daily-chapter-paragraph daily-chapter-poetry'
                        : 'daily-chapter-paragraph';
                p.textContent = txt;
                target.appendChild(p);
                return;
            }

            const p = document.createElement('p');
            p.className = isPoetry ? 'daily-chapter-paragraph daily-chapter-poetry' : 'daily-chapter-paragraph';

            markers.forEach((marker, idx) => {
                const number = (marker.getAttribute('data-number') || marker.textContent).trim();
                if (!/^\d+$/.test(number)) return;

                const verseSpan = document.createElement('span');
                verseSpan.className = 'daily-chapter-verse';

                const numEl = document.createElement('sup');
                numEl.className = 'daily-chapter-vnum';
                numEl.textContent = number;

                const textEl = document.createElement('span');
                textEl.className = 'daily-chapter-verse-text';

                const nextMarker = markers[idx + 1] || null;
                if (marker.parentNode === blockNode && (!nextMarker || nextMarker.parentNode === blockNode)) {
                    let cursor = marker.nextSibling;
                    while (cursor && cursor !== nextMarker) {
                        const next = cursor.nextSibling;
                        textEl.appendChild(document.importNode(cursor, true));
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
                        textEl.appendChild(document.importNode(range.cloneContents(), true));
                    } catch {}
                }

                if (textEl.firstChild && textEl.firstChild.nodeType === Node.TEXT_NODE) {
                    textEl.firstChild.textContent = textEl.firstChild.textContent.replace(/^\s+/, '');
                }

                verseSpan.append(numEl, textEl);
                p.appendChild(verseSpan);
                if (idx < markers.length - 1) {
                    p.appendChild(document.createTextNode(' '));
                }
            });

            if (p.childNodes.length) target.appendChild(p);
        }

        let looseGroup = null;
        const flushLoose = () => {
            if (!looseGroup) return;
            appendFormattedBlock(looseGroup);
            looseGroup = null;
        };

        [...doc.body.childNodes].forEach(node => {
            if (node.nodeType === Node.ELEMENT_NODE && node.matches('.daily-chapter-heading,h1,h2,h3,h4')) {
                flushLoose();
                const text = node.textContent.trim();
                if (text) {
                    const h = document.createElement('h4');
                    h.className = 'daily-chapter-heading';
                    h.textContent = text;
                    target.appendChild(h);
                }
                return;
            }
            if (node.nodeType === Node.ELEMENT_NODE && node.matches('.daily-chapter-intro')) {
                flushLoose();
                const text = node.textContent.trim();
                if (text) {
                    const intro = document.createElement('p');
                    intro.className = 'daily-chapter-intro';
                    intro.textContent = text;
                    target.appendChild(intro);
                }
                return;
            }
            if (node.nodeType === Node.ELEMENT_NODE && /^(P|DIV)$/.test(node.tagName)) {
                flushLoose();
                node.querySelectorAll('.daily-chapter-heading,h1,h2,h3,h4').forEach(nh => {
                    const text = nh.textContent.trim();
                    if (text) {
                        const h = document.createElement('h4');
                        h.className = 'daily-chapter-heading';
                        h.textContent = text;
                        target.appendChild(h);
                    }
                    nh.remove();
                });
                appendFormattedBlock(node);
                return;
            }
            if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) return;
            if (!looseGroup) looseGroup = doc.createElement('div');
            looseGroup.appendChild(node.cloneNode(true));
        });
        flushLoose();
    }

    async function openDailyChapter() {
        if (!currentDailyPoster) return;

        const chapterReference =
            currentDailyPoster.chapterReference || todayPlanReference();

        const content = openDailyFeatureModal(chapterReference);

        const toolbar = document.createElement('div');
        toolbar.className = 'daily-bible-toolbar';

        const langField = document.createElement('div');
        langField.className = 'daily-bible-field';
        const langLabel = document.createElement('label');
        langLabel.setAttribute('for', 'dailyChapterLanguageSelect');
        langLabel.textContent = 'Language';
        const langSelect = document.createElement('select');
        langSelect.id = 'dailyChapterLanguageSelect';
        const allOpt = document.createElement('option');
        allOpt.value = 'All';
        allOpt.textContent = 'All languages';
        langSelect.appendChild(allOpt);
        getTranslationGroups('All').forEach(group => {
            const opt = document.createElement('option');
            opt.value = group.language;
            opt.textContent = group.language;
            langSelect.appendChild(opt);
        });
        langField.append(langLabel, langSelect);

        const verField = document.createElement('div');
        verField.className = 'daily-bible-field';
        const verLabel = document.createElement('label');
        verLabel.setAttribute('for', 'dailyChapterVersionSelect');
        verLabel.textContent = 'Bible version';
        const verSelect = document.createElement('select');
        verSelect.id = 'dailyChapterVersionSelect';
        verField.append(verLabel, verSelect);

        toolbar.append(langField, verField);

        const layoutRow = document.createElement('div');
        layoutRow.className = 'daily-chapter-layout-row';
        const layoutToggle = document.createElement('div');
        layoutToggle.className = 'daily-chapter-layout-toggle';
        const paraBtn = document.createElement('button');
        paraBtn.type = 'button';
        paraBtn.textContent = 'Paragraphs';
        const verseBtn = document.createElement('button');
        verseBtn.type = 'button';
        verseBtn.textContent = 'Verse-by-verse';
        layoutToggle.append(paraBtn, verseBtn);
        layoutRow.appendChild(layoutToggle);

        const versesContainer = document.createElement('div');
        versesContainer.className = 'daily-chapter-body';
        content.replaceChildren(toolbar, layoutRow, versesContainer);

        const applyLayoutMode = mode => {
            const resolved = mode === 'verse' ? 'verse' : 'paragraph';
            saveDailyChapterLayout(resolved);
            versesContainer.classList.toggle('is-verse-mode', resolved === 'verse');
            paraBtn.classList.toggle('active', resolved === 'paragraph');
            verseBtn.classList.toggle('active', resolved === 'verse');
        };
        applyLayoutMode(readDailyChapterLayout());

        paraBtn.addEventListener('click', () => applyLayoutMode('paragraph'));
        verseBtn.addEventListener('click', () => applyLayoutMode('verse'));

        let activeVersion = readStoredTranslationKey();
        langSelect.value = 'All';
        populateGroupedVersionSelect(verSelect, 'All', activeVersion);

        let loadToken = 0;

        async function loadChapterInVersion(versionKey) {
            const token = ++loadToken;
            activeVersion = resolveTranslationKey(versionKey);
            storeTranslationKey(activeVersion);
            versesContainer.textContent = 'Loading the chapter...';
            langSelect.disabled = true;
            verSelect.disabled = true;

            try {
                const passage = await fetchChapterData(chapterReference, activeVersion);
                if (token !== loadToken) return;
                renderFormattedDailyChapter(passage, versesContainer);
            } catch (error) {
                if (token !== loadToken) return;
                versesContainer.textContent = error.message || 'Unable to load this chapter.';
            } finally {
                if (token === loadToken) {
                    langSelect.disabled = false;
                    verSelect.disabled = false;
                }
            }
        }

        langSelect.addEventListener('change', () => {
            const chosenLang = langSelect.value || 'All';
            populateGroupedVersionSelect(verSelect, chosenLang, activeVersion);
            if (verSelect.value && verSelect.value !== activeVersion) {
                loadChapterInVersion(verSelect.value);
            }
        });

        verSelect.addEventListener('change', () => {
            if (verSelect.value) {
                loadChapterInVersion(verSelect.value);
            }
        });

        await loadChapterInVersion(activeVersion);
    }


    /* COMPARE THE SAME VERSE ACROSS VERSIONS BY LANGUAGE */

    async function compareDailyVerseVersions() {
        if (!currentDailyPoster) return;

        const verseNumber = currentDailyPoster.verseNumber;
        const chapterReference =
            currentDailyPoster.chapterReference || todayPlanReference();

        const content = openDailyFeatureModal('Compare Bible versions', currentDailyPoster.reference || chapterReference);

        const toolbar = document.createElement('div');
        toolbar.className = 'daily-bible-toolbar';
        toolbar.style.gridTemplateColumns = '1fr';

        const langField = document.createElement('div');
        langField.className = 'daily-bible-field';
        const langLabel = document.createElement('label');
        langLabel.setAttribute('for', 'dailyCompareLanguageSelect');
        langLabel.textContent = 'Filter by language';
        const langSelect = document.createElement('select');
        langSelect.id = 'dailyCompareLanguageSelect';

        const allOption = document.createElement('option');
        allOption.value = 'All';
        allOption.textContent = 'All languages (English, Yoruba, Igbo, Hausa, Nigerian Pidgin)';
        langSelect.appendChild(allOption);

        getTranslationGroups('All').forEach(group => {
            const opt = document.createElement('option');
            opt.value = group.language;
            opt.textContent = `${group.language} (${group.items.length} ${group.items.length === 1 ? 'version' : 'versions'})`;
            langSelect.appendChild(opt);
        });

        langField.append(langLabel, langSelect);
        toolbar.appendChild(langField);

        const resultsContainer = document.createElement('div');
        content.replaceChildren(toolbar, resultsContainer);

        let compareToken = 0;

        async function renderComparisons(languageFilter) {
            const token = ++compareToken;
            const groups = getTranslationGroups(languageFilter);
            resultsContainer.textContent = 'Loading Bible translations...';

            const groupResults = await Promise.all(
                groups.map(async group => {
                    const settled = await Promise.allSettled(
                        group.items.map(async item => {
                            const passage = await fetchChapterData(chapterReference, item.key);
                            const verse = passage.verses.find(v => v.number === verseNumber);
                            return {
                                key: item.key,
                                name: item.name || item.key,
                                text: verse?.text || 'This verse was not available in this translation.'
                            };
                        })
                    );
                    return { language: group.language, settled, items: group.items };
                })
            );

            if (token !== compareToken) return;
            resultsContainer.replaceChildren();

            groupResults.forEach(group => {
                const section = document.createElement('section');
                section.className = 'daily-compare-group';

                const heading = document.createElement('h3');
                heading.className = 'daily-compare-group-title';
                heading.textContent = group.language;
                section.appendChild(heading);

                group.settled.forEach((result, idx) => {
                    const meta = group.items[idx];
                    const item = document.createElement('div');
                    item.className = 'daily-compare-item';

                    const name = document.createElement('span');
                    name.className = 'daily-compare-version';

                    const text = document.createElement('div');

                    if (result.status === 'fulfilled') {
                        name.textContent = `${result.value.key} — ${result.value.name}`;
                        text.textContent = result.value.text;
                    } else {
                        name.textContent = `${meta.key} — ${meta.name || meta.key}`;
                        text.textContent = result.reason?.message || 'Unable to load this translation.';
                    }

                    item.append(name, text);
                    section.appendChild(item);
                });

                resultsContainer.appendChild(section);
            });
        }

        langSelect.addEventListener('change', () => {
            renderComparisons(langSelect.value || 'All');
        });

        await renderComparisons('All');
    }


    /* DAILY VERSE COMMENTS */

    const DAILY_COMMENT_EMOJIS = ['🔥','🎉','👍','👏','😂','😭','❤️','😍','🙏','🥰','🤩','😮','💯','🙌','😊'];

    async function loadDailyVerseCommentCount() {
        const el = document.getElementById('dailyVerseCommentCount');
        if (!el || !currentDailyPoster) return;
        try {
            const sb = await getSupabase();
            const { count, error } = await sb.from('daily_verse_comments')
                .select('id', { count: 'exact', head: true })
                .eq('verse_date', dailyVerseDateKey())
                .eq('verse_reference', currentDailyPoster.reference);
            if (error) throw error;
            el.textContent = count || 0;
        } catch (error) { console.warn('Comment count:', error.message); }
    }

    function makeCommentAvatar(profile) {
        const avatar = document.createElement('div');
        avatar.className = 'daily-comment-avatar';
        if (profile?.avatar_url) {
            const img = document.createElement('img');
            img.src = profile.avatar_url; img.alt = ''; img.loading = 'lazy';
            img.onerror = () => { avatar.textContent = (profile.username || 'R').charAt(0).toUpperCase(); };
            avatar.appendChild(img);
        } else avatar.textContent = (profile?.username || 'R').charAt(0).toUpperCase();
        return avatar;
    }

    async function toggleDailyCommentLike(commentId, button) {
        try {
            const sb = await getSupabase();
            const { data: sessionData } = await sb.auth.getSession();
            const user = sessionData.session?.user;
            if (!user) { showToast('Please log in to like a comment.'); return; }
            const { data: existing, error: findError } = await sb.from('daily_verse_comment_likes')
                .select('id').eq('comment_id', commentId).eq('user_id', user.id).maybeSingle();
            if (findError) throw findError;
            if (existing) {
                const { error } = await sb.from('daily_verse_comment_likes').delete().eq('id', existing.id);
                if (error) throw error;
            } else {
                const { error } = await sb.from('daily_verse_comment_likes').insert({ comment_id: commentId, user_id: user.id });
                if (error) throw error;
            }
            const { count, error } = await sb.from('daily_verse_comment_likes')
                .select('id', { count: 'exact', head: true }).eq('comment_id', commentId);
            if (error) throw error;
            button.classList.toggle('active', !existing);
            button.querySelector('[data-comment-like-count]').textContent = count || 0;
        } catch (error) { console.error('Comment like:', error); showToast(friendlyAuthError(error)); }
    }

    async function openDailyVerseComments() {
        if (!currentDailyPoster) return;
        const identity = dailyVerseIdentity();
        const content = openDailyFeatureModal('Comments (0)', `Join the conversation about ${identity.reference}`);
        content.classList.add('daily-comments-layout');

        const comments = document.createElement('div');
        comments.id = 'dailyVerseCommentsList';
        comments.className = 'daily-comments-list';
        comments.textContent = 'Loading comments...';

        const form = document.createElement('form');
        form.className = 'daily-comment-form';
        const emojiRow = document.createElement('div');
        emojiRow.className = 'daily-comment-emoji-row';
        const emojiToggle = document.createElement('button');
        emojiToggle.type = 'button'; emojiToggle.className = 'daily-emoji-toggle';
        emojiToggle.textContent = '☺'; emojiToggle.setAttribute('aria-label', 'Choose emoji');
        const emojiTray = document.createElement('div');
        emojiTray.className = 'daily-emoji-tray'; emojiTray.hidden = true;
        const textarea = document.createElement('textarea');
        textarea.maxLength = 2000; textarea.required = true;
        textarea.placeholder = 'Write a comment...'; textarea.setAttribute('aria-label', 'Write your comment');
        DAILY_COMMENT_EMOJIS.forEach(emoji => {
            const b = document.createElement('button'); b.type = 'button'; b.textContent = emoji;
            b.setAttribute('aria-label', `Insert ${emoji}`);
            b.addEventListener('click', () => {
                textarea.setRangeText(emoji, textarea.selectionStart, textarea.selectionEnd, 'end');
                textarea.focus(); emojiTray.hidden = true;
            });
            emojiTray.appendChild(b);
        });
        emojiToggle.addEventListener('click', () => { emojiTray.hidden = !emojiTray.hidden; });
        emojiRow.append(emojiToggle, emojiTray);
        const composer = document.createElement('div'); composer.className = 'daily-comment-composer-row';
        const submit = document.createElement('button'); submit.type = 'submit';
        submit.className = 'primary-btn'; submit.textContent = 'Post';
        composer.append(textarea, submit); form.append(emojiRow, composer);
        content.append(comments, form);

        form.addEventListener('submit', async event => {
            event.preventDefault();
            const text = textarea.value.trim(); if (!text) return;
            try {
                const sb = await getSupabase();
                const { data: sessionData } = await sb.auth.getSession();
                const user = sessionData.session?.user;
                if (!user) { showToast('Please log in to comment on the daily verse.'); return; }
                submit.disabled = true; submit.textContent = 'Posting...';
                const { error } = await sb.from('daily_verse_comments').insert({
                    verse_date: dailyVerseDateKey(), verse_reference: identity.reference,
                    user_id: user.id, content: text
                });
                if (error) throw error;
                textarea.value = ''; emojiTray.hidden = true;
                showToast('Your comment has been posted.');
                await loadDailyVerseComments(comments); await loadDailyVerseCommentCount();
            } catch (error) { console.error('Daily verse comment:', error); showToast(friendlyAuthError(error)); }
            finally { submit.disabled = false; submit.textContent = 'Post'; }
        });
        await loadDailyVerseComments(comments);
    }

    async function loadDailyVerseComments(container) {
        if (!currentDailyPoster) return;
        try {
            const sb = await getSupabase();
            const { data: comments, error } = await sb.from('daily_verse_comments')
                .select('id,user_id,content,created_at')
                .eq('verse_date', dailyVerseDateKey()).eq('verse_reference', currentDailyPoster.reference)
                .order('created_at', { ascending: false }).limit(100);
            if (error) throw error;
            const title = document.getElementById('dailyFeatureTitle');
            const { count: totalComments, error: totalError } = await sb.from('daily_verse_comments')
                .select('id', { count: 'exact', head: true })
                .eq('verse_date', dailyVerseDateKey())
                .eq('verse_reference', currentDailyPoster.reference);
            if (totalError) throw totalError;
            if (title) title.textContent = `Comments (${totalComments || 0})`;
            if (!comments?.length) {
                container.textContent = 'No comments yet. Be the first to share your thoughts.';
                await loadDailyVerseCommentCount(); return;
            }
            const ids = [...new Set(comments.map(c => c.user_id))];
            const [{ data: profiles, error: profileError }, { data: likes, error: likesError }] = await Promise.all([
                sb.from('profiles').select('id,username,avatar_url').in('id', ids),
                sb.from('daily_verse_comment_likes').select('id,comment_id,user_id').in('comment_id', comments.map(c => c.id))
            ]);
            if (profileError) throw profileError; if (likesError) throw likesError;
            const profileMap = new Map((profiles || []).map(p => [p.id, p]));
            const counts = new Map(), liked = new Set();
            const { data: sessionData } = await sb.auth.getSession(); const myId = sessionData.session?.user?.id;
            (likes || []).forEach(l => { counts.set(l.comment_id, (counts.get(l.comment_id) || 0) + 1); if (myId && l.user_id === myId) liked.add(l.comment_id); });
            container.replaceChildren();
            comments.forEach(comment => {
                const profile = profileMap.get(comment.user_id) || { username: 'Reader' };
                const item = document.createElement('article'); item.className = 'daily-comment';
                const header = document.createElement('div'); header.className = 'daily-comment-header';
                header.appendChild(makeCommentAvatar(profile));
                const details = document.createElement('div'); details.className = 'daily-comment-details';
                const author = document.createElement('span'); author.className = 'daily-comment-author'; author.textContent = profile.username || 'Reader';
                const date = document.createElement('span'); date.className = 'daily-comment-date'; date.textContent = new Date(comment.created_at).toLocaleDateString();
                details.append(author, date); header.appendChild(details);
                const text = document.createElement('p'); text.className = 'daily-comment-text'; text.textContent = comment.content;
                const like = document.createElement('button'); like.type = 'button';
                like.className = `daily-comment-like${liked.has(comment.id) ? ' active' : ''}`;
                like.innerHTML = `<span aria-hidden="true">♡</span> Like <span data-comment-like-count>${counts.get(comment.id) || 0}</span>`;
                like.addEventListener('click', () => toggleDailyCommentLike(comment.id, like));
                item.append(header, text, like); container.appendChild(item);
            });
            await loadDailyVerseCommentCount();
        } catch (error) { console.error('Daily verse comments:', error); container.textContent = 'Unable to load comments at this time.'; }
    }


    /* SHARE THE VERSE */

    async function shareDailyVerse() {
        if (!currentDailyPoster) return;

        const text =
            `BIBLE VERSE OF THE DAY\n\n${currentDailyPoster.verse}\n\n${currentDailyPoster.reference}\n\n${location.origin}`;

        try {
            if (navigator.share) {
                await navigator.share({
                    title: 'Daily Word — Bible Verse of the Day',
                    text
                });
                await recordDailyVerseShare();
            } else {
                await navigator.clipboard.writeText(text);
                showToast('Verse copied. You can now share it.');
            }
        } catch (error) {
            if (error.name !== 'AbortError') {
                showToast('Unable to share this verse.');
            }
        }
    }


    /* DAILY VERSE ACTION HANDLER */

    document.addEventListener('click', async event => {
        const actionButton = event.target.closest('[data-daily-action]');
        const moreButton = event.target.closest('[data-daily-more]');

        if (moreButton) {
            event.stopPropagation();

            const menu = document.getElementById('dailyVerseMoreMenu');
            menu?.classList.remove('show');

            if (moreButton.dataset.dailyMore === 'chapter') {
                await openDailyChapter();
            } else if (moreButton.dataset.dailyMore === 'compare') {
                await compareDailyVerseVersions();
            }

            return;
        }

        if (!actionButton) return;

        event.stopPropagation();

        const action = actionButton.dataset.dailyAction;

        if (action === 'like') {
            await toggleDailyVerseLike();
        }

        if (action === 'comment') {
            await openDailyVerseComments();
        }

        if (action === 'share') {
            await shareDailyVerse();
        }

        if (action === 'more') {
            const menu = document.getElementById('dailyVerseMoreMenu');
            menu?.classList.toggle('show');
        }
    });

    document.addEventListener('click', event => {
        if (!event.target.closest('.daily-verse-more')) {
            document.getElementById('dailyVerseMoreMenu')?.classList.remove('show');
        }
    });



    /* =====================================================
       SHARED PUBLIC API — same calls on every page
    ===================================================== */

    /* Fetch today's verse. Both pages call this, so they always agree. */
    async function fetchTodayPoster() {
        const date = getLagosDate();
        const actualDateKey = `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
        const planDateKey = date.year < 2027 ? '2027-01-01' : actualDateKey;
        const chapterReference = todayPlanReference() || 'Genesis 1';

        // The Verse of the Day is always selected by the admin for each day's
        // reading (never a generic fallback), shared between Homepage & Dashboard.
        const sb = await getSupabase();
        const candidateDates = date.year < 2027 && actualDateKey !== planDateKey
            ? [planDateKey, actualDateKey]
            : [planDateKey];

        let lesson = null;
        for (const studyDate of candidateDates) {
            const { data, error } = await sb
                .from('daily_studies')
                .select('study_date,chapter_reference,key_verse_reference,key_verse_text,key_verse_version,published')
                .eq('study_date', studyDate)
                .eq('published', true)
                .maybeSingle();

            if (error) throw error;
            if (data?.key_verse_text && data?.key_verse_reference) {
                lesson = data;
                break;
            }
        }

        if (!lesson) {
            return null;
        }

        const studyDateKey = lesson.study_date || planDateKey;
        let background = null;
        try {
            const { data: bgSetting } = await sb
                .from('daily_word_site_settings')
                .select('setting_value')
                .eq('setting_key', 'daily_verse_bg_' + studyDateKey)
                .maybeSingle();
            background = parseVerseBackgroundSetting(bgSetting?.setting_value);
        } catch {}

        if (!background && typeof window !== 'undefined' && window.VerseBG && typeof window.VerseBG.entryForDay === 'function') {
            const dayNum = dayNumberFromPosterDate(studyDateKey);
            if (dayNum >= 1) {
                const autoEntry = window.VerseBG.entryForDay(dayNum);
                if (autoEntry && autoEntry.scene) {
                    const autoNode = { type: 'svg', scene: autoEntry.scene, dayNumber: dayNum, layout: null };
                    background = { ...autoNode, modes: { dark: { ...autoNode }, light: { ...autoNode } } };
                }
            }
        }

        const verseMatch = String(lesson.key_verse_reference).match(/:(\d+)/);
        return {
            verse: lesson.key_verse_text,
            reference: lesson.key_verse_reference + ' (' + (lesson.key_verse_version || 'KJV') + ')',
            chapterReference: lesson.chapter_reference || chapterReference,
            verseNumber: verseMatch ? Number(verseMatch[1]) : 1,
            dateKey: studyDateKey,
            background,
            source: 'admin'
        };
    }

    /* Draw the poster + action buttons inside a card element. */
    function mountDailyPoster(card, poster) {
        if (!card || !poster) return null;

        currentDailyPoster = { ...poster, dateKey: poster.dateKey || dailyVerseDateKey() };
        ensureDailyPosterStyles();

        const heading = card.querySelector('.section-heading');
        const preview = buildDailyPosterMarkup(currentDailyPoster.verse, currentDailyPoster.reference);
        preview.setAttribute('role', 'button');
        preview.setAttribute('tabindex', '0');
        preview.setAttribute('aria-label', 'Open the full Bible verse poster');
        preview.addEventListener('click', openDailyPoster);
        preview.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openDailyPoster();
            }
        });

        card.querySelector('.daily-verse-preview')?.remove();
        card.querySelectorAll('.daily-verse-loading').forEach(node => node.remove());
        card.querySelector(':scope > .hero-actions')?.remove();

        if (heading) heading.insertAdjacentElement('afterend', preview);
        else card.prepend(preview);

        fitDailyPosterText(preview);
        renderDailyVerseActions(card);

        card.dataset.verseLoading = 'false';
        card.setAttribute('aria-busy', 'false');
        return preview;
    }

    /* Sync Verse of the Day poster appearance when the site theme toggles between Light and Dark mode. */
    if (typeof MutationObserver !== 'undefined' && document.documentElement) {
        const siteThemeObserver = new MutationObserver(() => {
            const nextTheme = getSiteThemeMode();
            if (!nextTheme || nextTheme === lastObservedSiteTheme) return;
            lastObservedSiteTheme = nextTheme;
            manualPosterAppearance = null;
            applyDailyPosterAppearance(nextTheme);
        });
        siteThemeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-theme']
        });
    }

    /* Escape closes the poster and the chapter/compare pop-ups. */
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            closeDailyPoster();
            closeDailyFeatureModal();
        }
    });

    return {
        ensureStyles: ensureDailyPosterStyles,
        fetchTodayPoster,
        mountPoster: mountDailyPoster,
        setPoster(poster) {
            currentDailyPoster = { ...poster, dateKey: poster.dateKey || dailyVerseDateKey() };
            return currentDailyPoster;
        },
        getPoster() { return currentDailyPoster; },
        openPoster: openDailyPoster,
        closePoster: closeDailyPoster,
        closeFeatureModal: closeDailyFeatureModal,
        selectKeyVerse,
        dateKey: dailyVerseDateKey,
        updateLogoForBackground: updateDailyPosterLogoForBackground
    };
};

})();
