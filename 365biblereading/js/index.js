
(() => {
'use strict';

/* =========================================
   365 BIBLE READING — HOMEPAGE JAVASCRIPT
   Independent of app.js
========================================= */

/* 1. SUPABASE CONNECTION */

const SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
const SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';

let supabaseClient = null;
let currentUser = null;

async function loadSupabaseLibrary() {
    if (window.supabase?.createClient) return;

    return new Promise((resolve, reject) => {
        const existing = document.querySelector(
            'script[data-supabase-library]'
        );

        if (existing) {
            existing.addEventListener('load', resolve, { once: true });
            existing.addEventListener(
                'error',
                () => reject(new Error('Unable to load Supabase.')),
                { once: true }
            );
            return;
        }

        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        script.dataset.supabaseLibrary = 'true';
        script.onload = resolve;
        script.onerror = () => reject(
            new Error('Unable to load Supabase. Check your internet connection.')
        );

        document.head.appendChild(script);
    });
}

async function getSupabase() {
    if (supabaseClient) return supabaseClient;

    await loadSupabaseLibrary();

    supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );

    return supabaseClient;
}


/* 2. GENERAL HELPERS */

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

function escapeAttribute(value) {
    return escapeHTML(value);
}

function showToast(message) {
    let toast = document.getElementById('indexToast');

    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'indexToast';

        Object.assign(toast.style, {
            position: 'fixed',
            bottom: '25px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: '999999',
            background: '#542407',
            color: '#ffffff',
            padding: '12px 20px',
            borderRadius: '10px',
            fontSize: '14px',
            boxShadow: '0 5px 20px rgba(0,0,0,.2)',
            maxWidth: '90%',
            textAlign: 'center'
        });

        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.hidden = false;

    clearTimeout(toast.hideTimer);

    toast.hideTimer = setTimeout(() => {
        toast.hidden = true;
    }, 3000);
}

function friendlyAuthError(error) {
    const message = (error?.message || '').toLowerCase();

    if (message.includes('network')) {
        return 'A network error occurred. Check your internet connection.';
    }

    return error?.message || 'Something went wrong. Please try again.';
}


/* 3. LIGHT AND DARK THEME */

function currentLogoPath() {
    const mode =
        document.documentElement.dataset.theme ||
        localStorage.getItem('dw-theme') ||
        'light';

    return `assets/${mode === 'dark' ? 'logo1.png' : 'logo2.png'}`;
}

function refreshThemeLogos() {
    const source = currentLogoPath();

    document.querySelectorAll('[data-theme-logo]').forEach(img => {
        img.src = source;
    });
}

function setupTheme() {
    let theme = localStorage.getItem('dw-theme') || 'light';

    document.documentElement.dataset.theme = theme;
    refreshThemeLogos();

    const button = document.getElementById('themeToggle');

    if (!button) return;

    function updateButton() {
        button.setAttribute(
            'aria-label',
            theme === 'dark'
                ? 'Switch to light mode'
                : 'Switch to dark mode'
        );

        button.setAttribute(
            'aria-pressed',
            theme === 'dark' ? 'true' : 'false'
        );
    }

    updateButton();

    button.onclick = () => {
        theme =
            document.documentElement.dataset.theme === 'dark'
                ? 'light'
                : 'dark';

        document.documentElement.dataset.theme = theme;

        localStorage.setItem('dw-theme', theme);

        refreshThemeLogos();
        updateButton();
    };
}


/* 4. 2027 BIBLE READING PLAN */

const books = [
    ['Genesis',50],['Exodus',40],['Leviticus',27],
    ['Numbers',36],['Deuteronomy',34],['Joshua',24],
    ['Judges',21],['Ruth',4],['1 Samuel',31],
    ['2 Samuel',24],['1 Kings',22],['2 Kings',25],
    ['1 Chronicles',29],['2 Chronicles',36],['Ezra',10],
    ['Nehemiah',13],['Esther',10],['Job',42],
    ['Psalms',150],['Proverbs',31],['Ecclesiastes',12],
    ['Song of Solomon',8],['Isaiah',66],['Jeremiah',52],
    ['Lamentations',5],['Ezekiel',48],['Daniel',12],
    ['Hosea',14],['Joel',3],['Amos',9],
    ['Obadiah',1],['Jonah',4],['Micah',7],
    ['Nahum',3],['Habakkuk',3],['Zephaniah',3],
    ['Haggai',2],['Zechariah',14],['Malachi',4],
    ['Matthew',28],['Mark',16],['Luke',24],
    ['John',21],['Acts',28],['Romans',16],
    ['1 Corinthians',16],['2 Corinthians',13],
    ['Galatians',6],['Ephesians',6],['Philippians',4],
    ['Colossians',4],['1 Thessalonians',5],
    ['2 Thessalonians',3],['1 Timothy',6],
    ['2 Timothy',4],['Titus',3],['Philemon',1],
    ['Hebrews',13],['James',5],['1 Peter',5],
    ['2 Peter',3],['1 John',5],['2 John',1],
    ['3 John',1],['Jude',1],['Revelation',22]
];

function chapterAt(number) {
    let remaining = number;

    for (const [book, count] of books) {
        if (remaining <= count) {
            return `${book} ${remaining}`;
        }

        remaining -= count;
    }

    return 'End of reading plan';
}

/* Use Africa/Lagos to determine the daily reading. */

function getLagosDate() {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Lagos',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric'
    }).formatToParts(new Date());

    const values = {};

    parts.forEach(part => {
        values[part.type] = Number(part.value);
    });

    return {
        year: values.year,
        month: values.month,
        day: values.day
    };
}

function todayPlanReference() {
    const today = getLagosDate();

    if (today.year !== 2027) return 'Genesis 1';

    const dayOfYear = Math.floor(
        (
            Date.UTC(today.year, today.month - 1, today.day) -
            Date.UTC(2027, 0, 1)
        ) / 86400000
    ) + 1;

    return dayOfYear >= 1 && dayOfYear <= 365
        ? chapterAt(dayOfYear)
        : 'Genesis 1';
}


/* 5. BIBLE API */

const BIBLE_TRANSLATIONS = {
    NKJV: {
        name: 'New King James Version',
        id: '63097d2a0a2f7db3-01'
    }
};

async function bibleRequest(payload) {
    const response = await fetch(
        `${SUPABASE_URL}/functions/v1/bible`,
        {
            method: 'POST',
            headers: {
                'apikey': SUPABASE_KEY,
                'Authorization': `Bearer ${SUPABASE_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        }
    );

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error('The Bible service returned an invalid response.');
    }

    if (!response.ok) {
        throw new Error(
            result.error ||
            result.message ||
            'Unable to retrieve Bible content.'
        );
    }

    return result;
}

function responseArray(result) {
    if (Array.isArray(result?.data)) return result.data;

    if (Array.isArray(result?.data?.books)) {
        return result.data.books;
    }

    if (Array.isArray(result?.data?.chapters)) {
        return result.data.chapters;
    }

    if (Array.isArray(result?.books)) return result.books;

    return [];
}

function responseObject(result) {
    return result?.data?.id
        ? result.data
        : result?.data?.chapter || result?.data || result;
}

function normalizeBookName(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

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

async function fetchChapterData(reference, translationKey = 'NKJV') {
    const match = String(reference || '').match(/^(.+?)\s+(\d+)$/);

    if (!match) {
        throw new Error('The assigned Bible reference is invalid.');
    }

    const translation =
        BIBLE_TRANSLATIONS[translationKey] ||
        BIBLE_TRANSLATIONS.NKJV;

    const booksResult = await bibleRequest({
        action: 'books',
        bibleId: translation.id
    });

    const bookList = responseArray(booksResult);

    const book = bookList.find(item =>
        normalizeBookName(item.name) === normalizeBookName(match[1])
    );

    if (!book) {
        throw new Error(`Could not find ${match[1]} in the selected Bible.`);
    }

    let chapters = Array.isArray(book.chapters)
        ? book.chapters
        : [];

    if (!chapters.length) {
        const chapterResult = await bibleRequest({
            action: 'chapters',
            bibleId: translation.id,
            bookId: book.id
        });

        chapters = responseArray(chapterResult);
    }

    const selected = getReadableChapters(chapters).find(item =>
        String(getChapterNumber(item)) === String(match[2])
    );

    if (!selected) {
        throw new Error(`Could not find ${reference}.`);
    }

    const contentResult = await bibleRequest({
        action: 'chapter',
        bibleId: translation.id,
        chapterId: selected.id
    });

    const chapter = responseObject(contentResult);

    if (!chapter?.content) {
        throw new Error(`The text for ${reference} could not be loaded.`);
    }

    const doc = new DOMParser().parseFromString(
        String(chapter.content),
        'text/html'
    );

    const verses = [];
    const markerSelector =
        'span.v,span.verse-number,sup.verse-number';

    const markers = [...doc.querySelectorAll(markerSelector)];

    markers.forEach((marker, index) => {
        const raw =
            marker.getAttribute('data-number') ||
            marker.textContent;

        const number = Number(String(raw).trim());

        if (!Number.isFinite(number) || number < 1) return;

        const parent = marker.parentElement;
        let text = '';

        if (parent) {
            const range = doc.createRange();

            try {
                range.setStartAfter(marker);

                const next = markers
                    .slice(index + 1)
                    .find(item => item.parentElement === parent);

                if (next) {
                    range.setEndBefore(next);
                } else {
                    range.setEnd(parent, parent.childNodes.length);
                }

                text = range.toString();
            } catch {}
        }

        text = String(text).replace(/\s+/g, ' ').trim();

        if (
            text &&
            !verses.some(verse => verse.number === number)
        ) {
            verses.push({ number, text });
        }
    });

    if (!verses.length) {
        const plain = doc.body.textContent
            .replace(/\s+/g, ' ')
            .trim();

        if (plain) verses.push({ number: 1, text: plain });
    }

    return {
        reference: chapter.reference || reference,
        content: chapter.content,
        verses,
        translation: translation.name
    };
}


/* =========================================
   6. DAILY VERSE POSTER GENERATOR
========================================= */

const DAILY_POSTER_BACKGROUND =
    'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=1600&auto=format&fit=crop&q=90';

let currentDailyPoster = null;


/* AUTOMATIC VERSE SELECTION */

function selectKeyVerse(verses) {
    const preferred =
        /\b(god|lord|faith|love|mercy|grace|wisdom|trust|hope|salvation|peace|spirit|pray|word|promise|righteous)\b/i;

    return [...verses].sort((a, b) => {
        const score = verse =>
            (preferred.test(verse.text) ? 3 : 0) +
            Math.min(verse.text.length, 220) / 220;

        return score(b) - score(a);
    })[0] || verses[0];
}


/* POSTER STYLES */

function ensureDailyPosterStyles() {
    if (document.getElementById('dailyPosterStyles')) return;

    const style = document.createElement('style');
    style.id = 'dailyPosterStyles';

    style.textContent = `
        .daily-verse-preview {
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            width: 100%;
            min-height: 285px;
            padding: 25px;
            overflow: hidden;
            border: 0;
            border-radius: 15px;
            text-align: left;
            color: white;
            cursor: pointer;
            background:
                linear-gradient(
                    90deg,
                    rgba(15,10,7,.76),
                    rgba(15,10,7,.35)
                ),
                linear-gradient(
                    0deg,
                    rgba(15,10,7,.65),
                    transparent 60%
                ),
                url("${DAILY_POSTER_BACKGROUND}") center/cover;
            box-shadow: 0 8px 25px rgba(0,0,0,.16);
        }

        .daily-poster-brand {
            display: flex;
            align-items: center;
            gap: 10px;
            margin-bottom: 20px;
        }

        .daily-poster-brand img {
            width: 105px;
            height: 43px;
            object-fit: contain;
            object-position: left center;
        }

        .daily-poster-label {
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 1.8px;
            text-transform: uppercase;
            color: rgba(255,255,255,.9);
        }

        .daily-poster-reference {
            display: block;
            margin-top: 8px;
            font-size: 14px;
            font-weight: 700;
            color: #fff;
        }

        .daily-poster-quote {
            display: block;
            max-width: 850px;
            margin: 20px 0;
            font-family: Georgia, serif !important;
            font-size: clamp(22px, 3vw, 34px);
            font-weight: 400;
            line-height: 1.4;
            color: #fff;
            overflow-wrap: anywhere;
        }

        .daily-poster-open-hint {
            display: block;
            margin-top: 12px;
            font-size: 11px;
            color: rgba(255,255,255,.85);
        }

        .daily-poster-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
            margin-top: 16px;
        }

        .daily-poster-actions button {
            flex: 1;
            min-width: 110px;
        }

        .daily-poster-modal {
            position: fixed;
            inset: 0;
            z-index: 100000;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 18px;
            background: rgba(0,0,0,.88);
        }

        .daily-poster-modal.show {
            display: flex;
        }

        .daily-poster-modal-content {
            display: flex;
            flex-direction: column;
            align-items: center;
            width: 100%;
            max-width: 460px;
            max-height: 94vh;
        }

        .daily-poster-full {
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            width: 100%;
            aspect-ratio: 9 / 16;
            max-height: 78vh;
            padding: 30px 25px;
            overflow: hidden;
            border-radius: 15px;
            color: white;
            background:
                linear-gradient(
                    90deg,
                    rgba(12,9,7,.72),
                    rgba(12,9,7,.25)
                ),
                linear-gradient(
                    0deg,
                    rgba(12,9,7,.72),
                    transparent 75%
                ),
                url("${DAILY_POSTER_BACKGROUND}") center/cover;
        }

        .daily-poster-full .daily-poster-brand img {
            width: 125px;
            height: 48px;
        }

        .daily-poster-full .daily-poster-quote {
            font-size: clamp(22px, 5vw, 32px);
            line-height: 1.48;
            margin: 24px 0;
        }

        .daily-poster-full .daily-poster-reference {
            font-size: 15px;
        }

        .daily-poster-close {
            position: absolute;
            top: 10px;
            right: 12px;
            z-index: 2;
            width: 38px;
            height: 38px;
            border: 1px solid rgba(255,255,255,.4);
            border-radius: 50%;
            color: white;
            background: rgba(0,0,0,.35);
            font-size: 23px;
            cursor: pointer;
        }

        .daily-poster-modal-actions {
            display: flex;
            gap: 10px;
            width: 100%;
            margin-top: 13px;
        }

        .daily-poster-modal-actions button {
            flex: 1;
        }

        @media(max-width:520px) {
            .daily-verse-preview {
                min-height: 245px;
                padding: 19px;
            }

            .daily-poster-quote {
                font-size: 23px;
            }

            .daily-poster-full {
                padding: 25px 19px;
                max-height: 76vh;
            }

            .daily-poster-full .daily-poster-quote {
                font-size: 22px;
            }
        }
    `;

    document.head.appendChild(style);
}


/* CREATE POSTER MARKUP */

function buildDailyPosterMarkup(verse, reference, full = false) {
    const wrapper = document.createElement('div');

    wrapper.className = full
        ? 'daily-poster-full'
        : 'daily-verse-preview';

    const brand = document.createElement('div');
    brand.className = 'daily-poster-brand';

    const logo = document.createElement('img');
    logo.src = currentLogoPath();
    logo.alt = 'Daily Word';

    const brandLabel = document.createElement('span');
    brandLabel.className = 'daily-poster-label';
    brandLabel.textContent = 'Verse of the Day';

    brand.append(logo, brandLabel);

    const verseArea = document.createElement('div');

    const referenceText = document.createElement('span');
    referenceText.className = 'daily-poster-reference';
    referenceText.textContent = reference;

    const quote = document.createElement('span');
    quote.className = 'daily-poster-quote';
    quote.textContent = `“${verse}”`;

    verseArea.append(referenceText, quote);

    wrapper.append(brand, verseArea);

    if (!full) {
        const hint = document.createElement('span');
        hint.className = 'daily-poster-open-hint';
        hint.textContent = 'Tap to view the full verse design';
        wrapper.appendChild(hint);
    }

    return wrapper;
}


/* FULL POSTER MODAL */

function ensureDailyPosterModal() {
    let modal = document.getElementById('dailyPosterModal');

    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'dailyPosterModal';
    modal.className = 'daily-poster-modal';

    modal.innerHTML = `
        <div class="daily-poster-modal-content">

            <button
                class="daily-poster-close"
                type="button"
                aria-label="Close poster"
            >×</button>

            <div id="dailyPosterFullContent"></div>

            <div class="daily-poster-modal-actions">

                <button
                    class="secondary-btn"
                    type="button"
                    id="dailyPosterShare"
                >Share</button>

                <button
                    class="primary-btn"
                    type="button"
                    id="dailyPosterDownload"
                >Download design</button>

            </div>
        </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('.daily-poster-close').onclick =
        closeDailyPoster;

    modal.addEventListener('click', event => {
        if (event.target === modal) closeDailyPoster();
    });

    modal.querySelector('#dailyPosterShare').onclick =
        shareDailyPoster;

    modal.querySelector('#dailyPosterDownload').onclick =
        downloadDailyPoster;

    return modal;
}

function openDailyPoster() {
    if (!currentDailyPoster) return;

    const modal = ensureDailyPosterModal();

    const content = modal.querySelector('#dailyPosterFullContent');

    content.replaceChildren(
        buildDailyPosterMarkup(
            currentDailyPoster.verse,
            currentDailyPoster.reference,
            true
        )
    );

    modal.classList.add('show');

    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
}

function closeDailyPoster() {
    const modal = document.getElementById('dailyPosterModal');

    if (modal) modal.classList.remove('show');

    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
}


/* CANVAS POSTER GENERATION */

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text).split(/\s+/);
    let line = '';
    let lines = 0;

    for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;

        if (
            ctx.measureText(testLine).width > maxWidth &&
            line
        ) {
            ctx.fillText(line, x, y);
            line = word;
            y += lineHeight;
            lines++;
        } else {
            line = testLine;
        }
    }

    if (line) {
        ctx.fillText(line, x, y);
        lines++;
    }

    return lines;
}

function createDailyPosterCanvas() {
    return new Promise((resolve, reject) => {
        if (!currentDailyPoster) {
            reject(new Error('No daily poster is available.'));
            return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 1920;

        const ctx = canvas.getContext('2d');

        if (!ctx) {
            reject(new Error('Your browser cannot create the poster.'));
            return;
        }

        const drawPoster = background => {
            const width = canvas.width;
            const height = canvas.height;
            const padding = 90;

            ctx.fillStyle = '#30251e';
            ctx.fillRect(0, 0, width, height);

            if (background?.naturalWidth) {
                const scale = Math.max(
                    width / background.width,
                    height / background.height
                );

                const imageWidth = background.width * scale;
                const imageHeight = background.height * scale;

                ctx.drawImage(
                    background,
                    (width - imageWidth) / 2,
                    (height - imageHeight) / 2,
                    imageWidth,
                    imageHeight
                );
            }

            const overlay = ctx.createLinearGradient(
                0, 0, 0, height
            );

            overlay.addColorStop(0, 'rgba(0,0,0,.38)');
            overlay.addColorStop(.35, 'rgba(0,0,0,.28)');
            overlay.addColorStop(1, 'rgba(0,0,0,.82)');

            ctx.fillStyle = overlay;
            ctx.fillRect(0, 0, width, height);

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 32px Arial';
            ctx.fillText('VERSE OF THE DAY', padding, 175);

            ctx.font = 'bold 43px Arial';

            wrapCanvasText(
                ctx,
                currentDailyPoster.reference,
                padding,
                255,
                width - padding * 2,
                58
            );

            ctx.font = '58px Georgia';
            ctx.fillStyle = '#ffffff';

            const verseLines = wrapCanvasText(
                ctx,
                `“${currentDailyPoster.verse}”`,
                padding,
                470,
                width - padding * 2,
                86
            );

            const bottomY = Math.min(
                1580,
                470 + verseLines * 86 + 100
            );

            ctx.fillStyle = 'rgba(255,255,255,.9)';
            ctx.font = 'bold 29px Arial';
            ctx.fillText('DAILY WORD', padding, bottomY);

            const logo = new Image();
            logo.crossOrigin = 'anonymous';

            logo.onload = () => {
                try {
                    ctx.drawImage(logo, padding, 65, 220, 85);
                } catch {}

                resolve(canvas);
            };

            logo.onerror = () => resolve(canvas);

            logo.src = currentLogoPath();
        };

        const background = new Image();
        background.crossOrigin = 'anonymous';

        background.onload = () => drawPoster(background);
        background.onerror = () => drawPoster(null);

        background.src = DAILY_POSTER_BACKGROUND;
    });
}


/* DOWNLOAD POSTER */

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


/* SHARE POSTER */

async function shareDailyPoster() {
    try {
        const canvas = await createDailyPosterCanvas();

        const blob = await new Promise(resolve =>
            canvas.toBlob(resolve, 'image/png')
        );

        if (!blob) {
            throw new Error('Poster image could not be created.');
        }

        const file = new File(
            [blob],
            'Daily-Word-Verse.png',
            { type: 'image/png' }
        );

        if (
            navigator.share &&
            navigator.canShare?.({ files: [file] })
        ) {
            await navigator.share({
                title: 'Daily Word — Verse of the Day',
                text: currentDailyPoster.reference,
                files: [file]
            });

            return;
        }

        const shareText =
            `${currentDailyPoster.verse}\n\n${currentDailyPoster.reference}`;

        await navigator.clipboard.writeText(shareText);

        showToast('Verse copied. You can now share it.');

    } catch (error) {
        if (error.name !== 'AbortError') {
            console.error('Poster sharing:', error);
            showToast('Sharing is unavailable on this browser.');
        }
    }
}


/* LOAD THE HOMEPAGE VERSE */

async function loadHomepageVerse() {
    const homeText = document.getElementById('homeVerseText');

    if (!homeText) return;

    const homeReference =
        document.getElementById('homeVerseReference');

    const verseCard = homeText.closest('.public-verse-card');

    try {
        ensureDailyPosterStyles();

        homeText.textContent = 'Loading today’s Scripture...';

        if (homeReference) {
            homeReference.textContent = 'Loading...';
        }

        const passage = await fetchChapterData(
            todayPlanReference(),
            'NKJV'
        );

        const verse = selectKeyVerse(passage.verses);

        if (!verse) {
            throw new Error('No verse was returned.');
        }

        const quote = verse.text;

        const reference =
            `${passage.reference}:${verse.number} (NKJV)`;

        currentDailyPoster = {
            verse: quote,
            reference
        };

        homeText.textContent = `“${quote}”`;

        if (homeReference) {
            homeReference.textContent = reference;
        }

        const shareText =
            `Bible Verse of the Day\n\n“${quote}”\n\n${reference}\n\n${location.origin}`;

        if (verseCard) {
            const heading = verseCard.querySelector(
                '.section-heading'
            );

            const preview = buildDailyPosterMarkup(
                quote,
                reference
            );

            preview.setAttribute(
                'role',
                'button'
            );

            preview.setAttribute(
                'tabindex',
                '0'
            );

            preview.setAttribute(
                'aria-label',
                'Open the full Bible verse poster'
            );

            preview.addEventListener('click', openDailyPoster);

            preview.addEventListener('keydown', event => {
                if (
                    event.key === 'Enter' ||
                    event.key === ' '
                ) {
                    event.preventDefault();
                    openDailyPoster();
                }
            });

            const oldPreview = verseCard.querySelector(
                '.daily-verse-preview'
            );

            if (oldPreview) oldPreview.remove();

            if (heading) {
                heading.insertAdjacentElement(
                    'afterend',
                    preview
                );
            } else {
                verseCard.prepend(preview);
            }

            homeText.hidden = true;

            if (homeReference) {
                homeReference.hidden = true;
            }

            const oldActions = verseCard.querySelector(
                ':scope > .hero-actions'
            );

            if (oldActions) {
                oldActions.classList.add('daily-poster-actions');

                oldActions.innerHTML = `
                    <button
                        class="secondary-btn"
                        type="button"
                        id="copyHomeVerse"
                    >Copy verse</button>

                    <button
                        class="secondary-btn"
                        type="button"
                        id="shareHomeVerse"
                    >Share verse</button>
                `;
            }
        }

        const copyButton =
            document.getElementById('copyHomeVerse');

        if (copyButton) {
            copyButton.onclick = async () => {
                try {
                    await navigator.clipboard.writeText(shareText);
                    showToast('Verse copied successfully.');
                } catch {
                    showToast('Unable to copy verse on this browser.');
                }
            };
        }

        const shareButton =
            document.getElementById('shareHomeVerse');

        if (shareButton) {
            shareButton.onclick = async () => {
                try {
                    if (navigator.share) {
                        await navigator.share({
                            title: 'Bible Verse of the Day',
                            text: shareText
                        });
                    } else {
                        await navigator.clipboard.writeText(shareText);
                        showToast('Verse copied. You can now share it.');
                    }
                } catch (error) {
                    if (error.name !== 'AbortError') {
                        showToast('Unable to share verse.');
                    }
                }
            };
        }

    } catch (error) {
        homeText.hidden = false;
        homeText.textContent =
            error.message || 'Unable to load today’s verse.';

        console.error('Verse of the Day:', error);
    }
}


/* 7. PUBLIC HOMEPAGE LOGIN STATUS */

async function performLogout() {
    try {
        const sb = await getSupabase();

        const { error } = await sb.auth.signOut();

        if (error) throw error;

        currentUser = null;

        location.replace('index.html');

    } catch (error) {
        showToast(friendlyAuthError(error));
    }
}

async function checkHomepageSession() {
    const sb = await getSupabase();

    const { data, error } = await sb.auth.getSession();

    if (error) throw error;

    const session = data.session;

    currentUser = session?.user || null;

    const actions =
        document.getElementById('publicAuthActions');

    if (actions && session) {
        actions.innerHTML = `
            <button
                class="theme-toggle"
                id="themeToggle"
                type="button"
                aria-label="Switch colour theme"
            >
                <span class="sun">☼</span>
                <span class="moon">☾</span>
            </button>

            <a class="primary-btn" href="pages/dashboard.html">
                Dashboard
            </a>

            <button
                class="secondary-btn"
                id="publicLogoutButton"
                type="button"
            >
                Log out
            </button>
        `;

        document
            .getElementById('publicHeroAuthActions')
            ?.remove();

        document
            .getElementById('publicLogoutButton')
            ?.addEventListener('click', performLogout);
    }

    setupTheme();

    return session;
}


/* 8. COMMUNITY REFLECTION STYLES */

function ensureCommunityStyles() {
    if (document.getElementById('communityFeatureStyles')) return;

    const style = document.createElement('style');

    style.id = 'communityFeatureStyles';

    style.textContent = `
        .community-entry {
            padding: 13px 15px;
            margin: 10px 0;
            border: 1px solid var(--border,#eadfd2);
            border-radius: 14px;
            background: var(--card,#fff);
        }

        .community-author-row {
            display: flex;
            justify-content: space-between;
            gap: 12px;
        }

        .community-author {
            font-weight: 700;
            color: var(--ink,#26170f);
        }

        .community-date,
        .community-reference {
            font-size: 12px;
            color: var(--muted,#806f60);
        }

        .community-reference {
            display: inline-block;
            margin: 5px 0;
            padding: 5px 9px;
            border-radius: 20px;
            background: var(--soft,#f2e6d6);
        }

        .community-preview {
            font-size: 13px;
            line-height: 1.5;
        }

        .community-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            margin-top: 10px;
        }

        .community-action,
        .community-open {
            border: 1px solid var(--border,#eadfd2);
            background: transparent;
            color: inherit;
            border-radius: 20px;
            padding: 7px 12px;
            font: inherit;
            font-size: 12px;
            cursor: pointer;
        }

        .community-action.active {
            background: #f2e6d6;
            border-color: #b8794e;
        }

        .community-open {
            display: inline-flex;
            margin-top: 10px;
        }

        .community-modal {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 16px;
            background: rgba(0,0,0,.62);
        }

        .community-modal.show {
            display: flex;
        }

        .community-modal-panel {
            position: relative;
            width: min(640px,100%);
            max-height: 82vh;
            overflow: auto;
            padding: 22px;
            border-radius: 18px;
            background: var(--card,#fff);
            color: var(--ink,#26170f);
        }

        .community-modal-close {
            position: absolute;
            right: 14px;
            top: 10px;
            border: 0;
            background: transparent;
            color: inherit;
            font-size: 28px;
            cursor: pointer;
        }

        .community-modal-content {
            white-space: pre-wrap;
            line-height: 1.8;
            margin: 18px 0;
        }

        .community-modal-nav {
            display: flex;
            justify-content: space-between;
            gap: 12px;
            margin-top: 20px;
        }

        .community-modal-owner-actions {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
            margin: 12px 0;
        }

        html.modal-open,
        body.modal-open {
            overflow: hidden;
        }

        html[data-theme="dark"] .community-entry,
        html[data-theme="dark"] .community-modal-panel {
            background: #2b1b12;
            color: #fff4e8;
            border-color: #5a3b28;
        }

        html[data-theme="dark"] .community-reference {
            background: #42291b;
            color: #ffe8d2;
        }

        @media(max-width:520px) {
            .community-modal-panel {
                padding: 18px;
            }
        }
    `;

    document.head.appendChild(style);
}


/* 9. LOAD PUBLIC COMMUNITY REFLECTIONS */

function getVisitorLikeId() {
    let id = localStorage.getItem('dw-community-visitor-id');

    if (!id) {
        id = crypto.randomUUID
            ? crypto.randomUUID()
            : `visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;

        localStorage.setItem('dw-community-visitor-id', id);
    }

    return id;
}

function communityShareText(item) {
    return `${item.username || 'Reader'}: ${item.content}

${item.chapter_reference || 'Bible reflection'}`;
}

let communityModalItems = [];
let communityModalIndex = 0;

async function loadCommunity() {
    const list = document.getElementById('communityList');

    if (!list) return;

    ensureCommunityStyles();

    try {
        const sb = await getSupabase();

        const { data: posts, error } = await sb
            .from('reflections')
            .select('id,user_id,content,chapter_reference,created_at')
            .eq('is_public', true)
            .order('created_at', { ascending: false })
            .limit(50);

        if (error) throw error;

        if (!posts?.length) {
            list.innerHTML = `
                <div class="empty-inline">
                    No public reflections have been shared yet.
                    Be the first to share what stood out in your reading.
                </div>
            `;
            return;
        }

        const ids = posts.map(item => item.id);

        const users = [
            ...new Set(posts.map(item => item.user_id))
        ];

        const visitorId = getVisitorLikeId();

        const [
            authorsResult,
            likesResult,
            sessionResult
        ] = await Promise.all([
            sb.from('profiles')
                .select('id,username')
                .in('id', users),

            sb.from('reflection_likes')
                .select('reflection_id,user_id,visitor_id')
                .in('reflection_id', ids),

            sb.auth.getUser()
        ]);

        if (authorsResult.error) throw authorsResult.error;
        if (likesResult.error) throw likesResult.error;

        const authorMap = new Map(
            (authorsResult.data || []).map(item => [
                item.id,
                item.username
            ])
        );

        const likeRows = likesResult.data || [];

        const viewer = sessionResult.data?.user?.id || null;

        currentUser = sessionResult.data?.user || currentUser;

        list.innerHTML = posts.map(item => {
            const username = authorMap.get(item.user_id) || 'Reader';

            const likes = likeRows.filter(
                like => like.reflection_id === item.id
            );

            const liked = viewer
                ? likes.some(like => like.user_id === viewer)
                : likes.some(like => like.visitor_id === visitorId);

            return `
                <article
                    class="community-entry"
                    data-reflection-id="${escapeAttribute(item.id)}"
                    data-user-id="${escapeAttribute(item.user_id)}"
                    data-username="${escapeAttribute(username)}"
                    data-content="${escapeAttribute(item.content)}"
                    data-reference="${escapeAttribute(item.chapter_reference || 'Bible reflection')}"
                >
                    <div class="community-author-row">
                        <b class="community-author">
                            ${escapeHTML(username)} dropped a reflection
                        </b>

                        <small class="community-date">
                            ${new Date(item.created_at).toLocaleDateString()}
                        </small>
                    </div>

                    <span class="community-reference">
                        ${escapeHTML(item.chapter_reference || 'Bible reflection')}
                    </span>

                    <p class="community-preview">
                        ${escapeHTML(item.content).replace(/\n/g, ' ').slice(0, 115)}
                        ${item.content.length > 115 ? '…' : ''}
                    </p>

                    <div class="community-actions">
                        <button
                            class="community-action ${liked ? 'active' : ''}"
                            data-community-action="like"
                            type="button"
                        >
                            ♡ ${likes.length}
                            Like${likes.length === 1 ? '' : 's'}
                        </button>

                        <button
                            class="community-action"
                            data-community-action="copy"
                            type="button"
                        >
                            Copy
                        </button>

                        <button
                            class="community-action"
                            data-community-action="share"
                            type="button"
                        >
                            ↗ Share
                        </button>
                    </div>

                    <button
                        class="community-open"
                        type="button"
                        data-community-open
                    >
                        Read full reflection →
                    </button>
                </article>
            `;
        }).join('');

    } catch (error) {
        console.error('Community load:', error);
        list.textContent = friendlyAuthError(error);
    }
}


/* 10. OPEN FULL COMMUNITY REFLECTION */

function openCommunityReflection(entry) {
    const all = [
        ...document.querySelectorAll(
            '.community-entry[data-reflection-id]'
        )
    ];

    const index = all.indexOf(entry);

    if (index < 0) return;

    let modal = document.getElementById(
        'communityReflectionModal'
    );

    if (!modal) {
        modal = document.createElement('div');

        modal.id = 'communityReflectionModal';
        modal.className = 'community-modal';

        modal.innerHTML = `
            <section
                class="community-modal-panel"
                role="dialog"
                aria-modal="true"
                aria-label="Community reflection"
            >
                <button
                    class="community-modal-close"
                    type="button"
                    aria-label="Close"
                >
                    ×
                </button>

                <div
                    class="community-modal-meta"
                    id="communityModalCounter"
                ></div>

                <h2 id="communityModalAuthor"></h2>

                <span
                    class="community-reference"
                    id="communityModalReference"
                ></span>

                <div
                    class="community-modal-content"
                    id="communityModalText"
                ></div>

                <div
                    class="community-actions"
                    id="communityModalActions"
                ></div>

                <div
                    class="community-modal-owner-actions"
                    id="communityModalOwnerActions"
                ></div>

                <div class="community-modal-nav">
                    <button
                        class="secondary-btn"
                        id="communityPrev"
                        type="button"
                    >
                        ← Previous
                    </button>

                    <button
                        class="secondary-btn"
                        id="communityNext"
                        type="button"
                    >
                        Next →
                    </button>
                </div>
            </section>
        `;

        document.body.appendChild(modal);

        modal.querySelector('.community-modal-close').onclick =
            closeCommunityReflection;

        modal.addEventListener('click', event => {
            if (event.target === modal) {
                closeCommunityReflection();
            }
        });

        modal.addEventListener('click', handleCommunityAction);

        modal.querySelector('#communityPrev').onclick = () => {
            showCommunityReflection(
                Math.max(0, communityModalIndex - 1)
            );
        };

        modal.querySelector('#communityNext').onclick = () => {
            showCommunityReflection(
                Math.min(
                    communityModalItems.length - 1,
                    communityModalIndex + 1
                )
            );
        };
    }

    communityModalItems = all;

    showCommunityReflection(index);

    modal.classList.add('show');

    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
}

function closeCommunityReflection() {
    const modal = document.getElementById(
        'communityReflectionModal'
    );

    if (modal) modal.classList.remove('show');

    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
}

function showCommunityReflection(index) {
    communityModalIndex = index;

    const entry = communityModalItems[index];

    const modal = document.getElementById(
        'communityReflectionModal'
    );

    if (!entry || !modal) return;

    modal.querySelector('#communityModalCounter').textContent =
        `Reflection ${index + 1} of ${communityModalItems.length}`;

    modal.querySelector('#communityModalAuthor').textContent =
        entry.dataset.username + ' dropped a reflection';

    modal.querySelector('#communityModalReference').textContent =
        entry.dataset.reference;

    modal.querySelector('#communityModalText').textContent =
        entry.dataset.content;

    modal.querySelector('#communityPrev').disabled = index === 0;

    modal.querySelector('#communityNext').disabled =
        index === communityModalItems.length - 1;

    const actions = modal.querySelector('#communityModalActions');

    actions.innerHTML = `
        <button class="community-action" data-community-action="like" type="button">
            ♡ Like
        </button>

        <button class="community-action" data-community-action="copy" type="button">
            Copy
        </button>

        <button class="community-action" data-community-action="share" type="button">
            ↗ Share
        </button>
    `;

    actions.dataset.reflectionId = entry.dataset.reflectionId;

    const ownerActions = modal.querySelector(
        '#communityModalOwnerActions'
    );

    const mine =
        !!currentUser &&
        entry.dataset.userId === currentUser.id;

    ownerActions.innerHTML = mine
        ? `
            <button
                class="community-action"
                data-community-owner="edit"
                type="button"
            >
                Edit reflection
            </button>

            <button
                class="community-action"
                data-community-owner="delete"
                type="button"
            >
                Delete reflection
            </button>
        `
        : '';

    ownerActions.dataset.reflectionId =
        entry.dataset.reflectionId;
}


/* 11. COMMUNITY BUTTON ACTIONS */

async function handleCommunityAction(event) {
    const ownerButton = event.target.closest(
        '[data-community-owner]'
    );

    if (ownerButton) {
        await handleCommunityOwnerAction(ownerButton);
        return;
    }

    const openButton = event.target.closest(
        '[data-community-open]'
    );

    if (openButton) {
        const card = openButton.closest(
            '.community-entry[data-reflection-id]'
        );

        if (card) openCommunityReflection(card);

        return;
    }

    const button = event.target.closest(
        '[data-community-action]'
    );

    if (!button) return;

    const modalActions = button.closest('#communityModalActions');
    const entry = button.closest('.community-entry');

    const id =
        modalActions?.dataset.reflectionId ||
        entry?.dataset.reflectionId;

    if (!id) return;

    const source =
        entry ||
        communityModalItems.find(
            item => item.dataset.reflectionId === id
        );

    if (!source) return;

    event.stopPropagation();

    const action = button.dataset.communityAction;

    const shareText = communityShareText({
        username: source.dataset.username,
        content: source.dataset.content,
        chapter_reference: source.dataset.reference
    });

    if (action === 'copy') {
        try {
            await navigator.clipboard.writeText(shareText);
            showToast('Reflection copied.');
        } catch {
            showToast('Copy is unavailable in this browser.');
        }

        return;
    }

    if (action === 'share') {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: 'Bible reflection',
                    text: shareText
                });
            } catch (error) {
                if (error.name !== 'AbortError') {
                    window.open(
                        `https://wa.me/?text=${encodeURIComponent(shareText)}`,
                        '_blank',
                        'noopener'
                    );
                }
            }
        } else {
            window.open(
                `https://wa.me/?text=${encodeURIComponent(shareText)}`,
                '_blank',
                'noopener'
            );
        }

        return;
    }

    if (action === 'like') {
        try {
            const sb = await getSupabase();

            const { data: sessionData } =
                await sb.auth.getSession();

            const user = sessionData.session?.user || null;

            const visitorId = getVisitorLikeId();

            let query = sb
                .from('reflection_likes')
                .select('id')
                .eq('reflection_id', id);

            query = user
                ? query.eq('user_id', user.id)
                : query.eq('visitor_id', visitorId);

            const { data: existing, error: findError } =
                await query.maybeSingle();

            if (findError) throw findError;

            if (existing) {
                const { error } = await sb
                    .from('reflection_likes')
                    .delete()
                    .eq('id', existing.id);

                if (error) throw error;

            } else {
                const { error } = await sb
                    .from('reflection_likes')
                    .insert(
                        user
                            ? {
                                reflection_id: id,
                                user_id: user.id,
                                visitor_id: null
                            }
                            : {
                                reflection_id: id,
                                user_id: null,
                                visitor_id: visitorId
                            }
                    );

                if (error) throw error;
            }

            await loadCommunity();

            if (
                document
                    .getElementById('communityReflectionModal')
                    ?.classList.contains('show')
            ) {
                const updated = [
                    ...document.querySelectorAll(
                        '.community-entry[data-reflection-id]'
                    )
                ];

                communityModalItems = updated;

                const newIndex = updated.findIndex(
                    item => item.dataset.reflectionId === id
                );

                if (newIndex >= 0) {
                    showCommunityReflection(newIndex);
                }
            }

        } catch (error) {
            showToast(friendlyAuthError(error));
        }
    }
}


/* 12. EDIT OR DELETE YOUR OWN REFLECTION */

async function handleCommunityOwnerAction(button) {
    const action = button.dataset.communityOwner;

    const modal = document.getElementById(
        'communityReflectionModal'
    );

    const id = modal
        ?.querySelector('#communityModalOwnerActions')
        ?.dataset.reflectionId;

    const entry = communityModalItems.find(
        item => item.dataset.reflectionId === id
    );

    if (
        !entry ||
        !currentUser ||
        entry.dataset.userId !== currentUser.id
    ) {
        showToast('You can only manage your own reflections.');
        return;
    }

    const sb = await getSupabase();

    if (action === 'delete') {
        if (!confirm('Delete this reflection permanently?')) return;

        const { error } = await sb
            .from('reflections')
            .delete()
            .eq('id', id)
            .eq('user_id', currentUser.id);

        if (error) {
            showToast(friendlyAuthError(error));
            return;
        }

        closeCommunityReflection();

        showToast('Your reflection has been deleted.');

        await loadCommunity();

        return;
    }

    if (action === 'edit') {
        const oldContent = entry.dataset.content;
        const oldReference = entry.dataset.reference;

        const reference = prompt(
            'Edit the Bible reference:',
            oldReference
        );

        if (reference === null) return;

        const content = prompt(
            'Edit your reflection:',
            oldContent
        );

        if (content === null) return;

        if (!reference.trim() || !content.trim()) {
            showToast('Both the Bible reference and reflection are required.');
            return;
        }

        const { error } = await sb
            .from('reflections')
            .update({
                chapter_reference: reference.trim(),
                content: content.trim()
            })
            .eq('id', id)
            .eq('user_id', currentUser.id);

        if (error) {
            showToast(friendlyAuthError(error));
            return;
        }

        showToast('Your reflection has been updated.');

        await loadCommunity();

        const refreshed = [
            ...document.querySelectorAll(
                '.community-entry[data-reflection-id]'
            )
        ];

        communityModalItems = refreshed;

        const index = refreshed.findIndex(
            item => item.dataset.reflectionId === id
        );

        if (index >= 0) {
            showCommunityReflection(index);
        } else {
            closeCommunityReflection();
        }
    }
}


/* 13. START HOMEPAGE */

async function startHomepage() {
    setupTheme();

    document.addEventListener(
        'click',
        handleCommunityAction
    );

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            closeCommunityReflection();
            closeDailyPoster();
        }
    });

    /* Load the daily verse and its poster. */
    loadHomepageVerse();

    /* Check login status and load community. */
    try {
        await checkHomepageSession();

        await loadCommunity();

    } catch (error) {
        console.error('Homepage initialization:', error);

        const list = document.getElementById('communityList');

        if (list) {
            list.textContent = friendlyAuthError(error);
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        startHomepage
    );
} else {
    startHomepage();
}

})();
