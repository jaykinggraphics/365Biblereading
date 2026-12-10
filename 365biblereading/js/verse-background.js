/*!
 * verse-backgrounds.js
 * 365-day Bible reading: picks today's chapter from the date, then picks an
 * illustrated background that matches the chapter's meaning.
 *
 * - No dependencies, no images to download, no cost. Scenes are drawn as SVG by code.
 * - Scenes use a 4:5 canvas, so they export cleanly at 1080 x 1350.
 *
 * QUICK USE
 *   <div id="card"> ...your verse text... </div>
 *   <script src="verse-backgrounds.js"></script>
 *   <script> VerseBG.render('#card'); </script>
 *
 * API (all on window.VerseBG)
 *   render(target, dateOrDayNumber?, {scrim:true})  draw today's scene behind the content of `target`; returns the entry
 *   today(date?)            -> { day, book, chapter, ref, scene, theme }
 *   entryForDay(n)          -> same, for day 1..365 (366 reuses day 365)
 *   svg(sceneName, {width, height})   -> SVG markup string
 *   png(sceneNameOrEntry, {width:1080, height:1350, scrim:false})  -> Promise<Blob>  (for share images)
 *   setPlan(list)           -> your own 365 chapters, e.g. ['Genesis 1-50', 'Psalm 23', 'John 1-21']
 *   setThemes(obj)          -> add or change chapter themes, e.g. { 'Psalms 91': 'refuge shelter mountain' }
 *   sceneNames              -> list of the 31 scene names
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VerseBG = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. THE BOOKS (canonical order, chapter counts)                      */
  /* ------------------------------------------------------------------ */
  var BOOKS = [
    ['Genesis', 50], ['Exodus', 40], ['Leviticus', 27], ['Numbers', 36], ['Deuteronomy', 34],
    ['Joshua', 24], ['Judges', 21], ['Ruth', 4], ['1 Samuel', 31], ['2 Samuel', 24],
    ['1 Kings', 22], ['2 Kings', 25], ['1 Chronicles', 29], ['2 Chronicles', 36], ['Ezra', 10],
    ['Nehemiah', 13], ['Esther', 10], ['Job', 42], ['Psalms', 150], ['Proverbs', 31],
    ['Ecclesiastes', 12], ['Song of Solomon', 8], ['Isaiah', 66], ['Jeremiah', 52], ['Lamentations', 5],
    ['Ezekiel', 48], ['Daniel', 12], ['Hosea', 14], ['Joel', 3], ['Amos', 9],
    ['Obadiah', 1], ['Jonah', 4], ['Micah', 7], ['Nahum', 3], ['Habakkuk', 3],
    ['Zephaniah', 3], ['Haggai', 2], ['Zechariah', 14], ['Malachi', 4],
    ['Matthew', 28], ['Mark', 16], ['Luke', 24], ['John', 21], ['Acts', 28],
    ['Romans', 16], ['1 Corinthians', 16], ['2 Corinthians', 13], ['Galatians', 6], ['Ephesians', 6],
    ['Philippians', 4], ['Colossians', 4], ['1 Thessalonians', 5], ['2 Thessalonians', 3], ['1 Timothy', 6],
    ['2 Timothy', 4], ['Titus', 3], ['Philemon', 1], ['Hebrews', 13], ['James', 5],
    ['1 Peter', 5], ['2 Peter', 3], ['1 John', 5], ['2 John', 1], ['3 John', 1],
    ['Jude', 1], ['Revelation', 22]
  ];
  var BOOK_LOOKUP = {}, BOOK_MAX = {};
  BOOKS.forEach(function (b) { BOOK_LOOKUP[b[0].toLowerCase()] = b[0]; BOOK_MAX[b[0]] = b[1]; });
  var ALIASES = {
    'psalm': 'Psalms', 'song of songs': 'Song of Solomon', 'songs of solomon': 'Song of Solomon',
    'canticles': 'Song of Solomon', 'revelations': 'Revelation', 'apocalypse': 'Revelation'
  };
  function canon(name) {
    var k = String(name).trim().replace(/\s+/g, ' ').toLowerCase();
    return ALIASES[k] || BOOK_LOOKUP[k] || String(name).trim();
  }

  /* ------------------------------------------------------------------ */
  /* 2. DRAWING HELPERS (canvas is 400 x 500, the 4:5 shape)             */
  /* ------------------------------------------------------------------ */
  var W = 400, H = 500;

  function rng(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function stop(s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] !== undefined ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }
  function lg(id, stops) { return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + stops.map(stop).join('') + '</linearGradient>'; }
  function rg(id, stops, cx, cy, r) { return '<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '">' + stops.map(stop).join('') + '</radialGradient>'; }
  function bg(id) { return '<rect width="' + W + '" height="' + H + '" fill="url(#' + id + ')"/>'; }
  function sun(id, cx, cy, r, core, halo, hr) {
    return '<defs>' + rg(id, [[0, halo, .85], [1, halo, 0]], .5, .5, .5) + '</defs><circle cx="' + cx + '" cy="' + cy + '" r="' + hr + '" fill="url(#' + id + ')"/><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + core + '"/>';
  }
  function ridge(base, amp, seed, fill, op, step) {
    op = op === undefined ? 1 : op; step = step || 40;
    var r = rng(seed), pts = [], x;
    for (x = 0; x <= W + step; x += step) pts.push([x, base + (r() - .5) * 2 * amp]);
    var d = 'M0,' + H + ' L' + pts[0][0] + ',' + pts[0][1].toFixed(1);
    for (var i = 1; i < pts.length; i++) {
      var px = pts[i - 1][0], py = pts[i - 1][1], qx = pts[i][0], qy = pts[i][1];
      d += ' Q' + px + ',' + py.toFixed(1) + ' ' + ((px + qx) / 2).toFixed(1) + ',' + ((py + qy) / 2).toFixed(1);
    }
    d += ' L' + (W + step) + ',' + H + ' Z';
    return '<path d="' + d + '" fill="' + fill + '" opacity="' + op + '"/>';
  }
  function wave(base, amp, wl, ph, fill, op) {
    op = op === undefined ? 1 : op;
    var d = 'M0,' + H + ' L0,' + (base + amp * Math.sin(ph)).toFixed(1);
    for (var x = 8; x <= W; x += 8) d += ' L' + x + ',' + (base + amp * Math.sin(x / wl * 6.2832 + ph)).toFixed(1);
    return '<path d="' + d + ' L' + W + ',' + H + ' Z" fill="' + fill + '" opacity="' + op + '"/>';
  }
  function stars(n, seed, ymax, rmin, rmax, fill, opmin) {
    var r = rng(seed), s = '';
    for (var i = 0; i < n; i++) s += '<circle cx="' + (r() * W).toFixed(1) + '" cy="' + (r() * ymax).toFixed(1) + '" r="' + (rmin + r() * (rmax - rmin)).toFixed(2) + '" fill="' + fill + '" opacity="' + (opmin + r() * (1 - opmin)).toFixed(2) + '"/>';
    return s;
  }
  function cloud(cx, cy, s, fill, op) {
    op = op === undefined ? 1 : op;
    return '<g fill="' + fill + '" opacity="' + op + '"><ellipse cx="' + cx + '" cy="' + cy + '" rx="' + 60 * s + '" ry="' + 20 * s + '"/><ellipse cx="' + (cx - 35 * s) + '" cy="' + (cy + 6 * s) + '" rx="' + 40 * s + '" ry="' + 16 * s + '"/><ellipse cx="' + (cx + 38 * s) + '" cy="' + (cy + 5 * s) + '" rx="' + 44 * s + '" ry="' + 17 * s + '"/><ellipse cx="' + (cx + 5 * s) + '" cy="' + (cy - 12 * s) + '" rx="' + 34 * s + '" ry="' + 16 * s + '"/></g>';
  }
  function rays(cx, cy, n, a0, a1, w, fill, hi, lo) {
    var s = '';
    for (var i = 0; i < n; i++) {
      var a = (a0 + (a1 - a0) * (i / (n - 1))) * Math.PI / 180;
      var x1 = cx + 900 * Math.cos(a - w), y1 = cy + 900 * Math.sin(a - w);
      var x2 = cx + 900 * Math.cos(a + w), y2 = cy + 900 * Math.sin(a + w);
      s += '<polygon points="' + cx + ',' + cy + ' ' + x1.toFixed(0) + ',' + y1.toFixed(0) + ' ' + x2.toFixed(0) + ',' + y2.toFixed(0) + '" fill="' + fill + '" opacity="' + (i % 2 ? lo : hi) + '"/>';
    }
    return s;
  }
  function tree(x, y, s, trunk, canopy) {
    return '<rect x="' + (x - 5 * s) + '" y="' + (y - 55 * s) + '" width="' + 10 * s + '" height="' + 55 * s + '" fill="' + trunk + '"/><g fill="' + canopy + '"><circle cx="' + x + '" cy="' + (y - 70 * s) + '" r="' + 32 * s + '"/><circle cx="' + (x - 24 * s) + '" cy="' + (y - 56 * s) + '" r="' + 24 * s + '"/><circle cx="' + (x + 25 * s) + '" cy="' + (y - 58 * s) + '" r="' + 25 * s + '"/><circle cx="' + (x + 4 * s) + '" cy="' + (y - 92 * s) + '" r="' + 22 * s + '"/></g>';
  }
  function ark(x, y, s, fill) {
    return '<g fill="' + fill + '"><path d="M' + (x - 80 * s) + ',' + (y - 26 * s) + ' L' + (x + 80 * s) + ',' + (y - 26 * s) + ' L' + (x + 62 * s) + ',' + y + ' L' + (x - 62 * s) + ',' + y + ' Z"/><rect x="' + (x - 45 * s) + '" y="' + (y - 52 * s) + '" width="' + 90 * s + '" height="' + 26 * s + '"/><polygon points="' + (x - 52 * s) + ',' + (y - 52 * s) + ' ' + (x + 52 * s) + ',' + (y - 52 * s) + ' ' + (x + 36 * s) + ',' + (y - 68 * s) + ' ' + (x - 36 * s) + ',' + (y - 68 * s) + '"/></g>';
  }
  function flame(x, y, s, c1, c2) {
    function p(dx, dy) { return (x + dx * s).toFixed(1) + ',' + (y + dy * s).toFixed(1); }
    return '<path d="M' + p(0, 0) + ' C' + p(-30, -10) + ' ' + p(-26, -50) + ' ' + p(-4, -92) + ' C' + p(2, -62) + ' ' + p(34, -52) + ' ' + p(26, -20) + ' C' + p(22, -6) + ' ' + p(10, 0) + ' ' + p(0, 0) + ' Z" fill="' + c1 + '"/>' +
      '<path d="M' + p(0, 0) + ' C' + p(-14, -6) + ' ' + p(-12, -30) + ' ' + p(-2, -50) + ' C' + p(2, -34) + ' ' + p(16, -28) + ' ' + p(12, -10) + ' C' + p(9, -3) + ' ' + p(4, 0) + ' ' + p(0, 0) + ' Z" fill="' + c2 + '"/>';
  }
  function palm(x, y, s, f) {
    var E = [[-48, 12], [-36, -4], [-18, -14], [18, -14], [36, -4], [48, 12]];
    var C = [[-30, -22], [-22, -34], [-8, -38], [8, -38], [22, -34], [30, -22]];
    var tx = x + 6 * s, ty = y - 90 * s;
    var p = '<path d="M' + x + ',' + y + ' Q' + (x + 10 * s) + ',' + (y - 45 * s) + ' ' + tx + ',' + ty + '" stroke="' + f + '" stroke-width="' + 5 * s + '" fill="none"/>';
    for (var i = 0; i < 6; i++) p += '<path d="M' + tx + ',' + ty + ' Q' + (tx + C[i][0] * s) + ',' + (ty + C[i][1] * s) + ' ' + (tx + E[i][0] * s) + ',' + (ty + E[i][1] * s) + '" stroke="' + f + '" stroke-width="' + 4 * s + '" fill="none" stroke-linecap="round"/>';
    return p;
  }
  function sheep(x, y, s) {
    return '<g><ellipse cx="' + x + '" cy="' + y + '" rx="' + 10 * s + '" ry="' + 6.5 * s + '" fill="#f6f3ea"/><circle cx="' + (x + 9 * s) + '" cy="' + (y - 1.5 * s) + '" r="' + 3.2 * s + '" fill="#2a2622"/><rect x="' + (x - 5 * s) + '" y="' + (y + 4 * s) + '" width="' + 1.8 * s + '" height="' + 5 * s + '" fill="#2a2622"/><rect x="' + (x + 3 * s) + '" y="' + (y + 4 * s) + '" width="' + 1.8 * s + '" height="' + 5 * s + '" fill="#2a2622"/></g>';
  }
  function cross(x, y, s, f) {
    return '<rect x="' + (x - 3 * s) + '" y="' + (y - 62 * s) + '" width="' + 6 * s + '" height="' + 62 * s + '" fill="' + f + '"/><rect x="' + (x - 17 * s) + '" y="' + (y - 48 * s) + '" width="' + 34 * s + '" height="' + 6 * s + '" fill="' + f + '"/>';
  }
  function crenels(x, y, w, f) {
    var s = '';
    for (var cx = x; cx < x + w - 8; cx += 16) s += '<rect x="' + cx + '" y="' + (y - 10) + '" width="9" height="12" fill="' + f + '"/>';
    return s;
  }
  function willow(x, y, s, seed) {
    var r = rng(seed), d = '';
    for (var i = 0; i < 22; i++) {
      var t = i / 21 * Math.PI, px = x - 62 * s + 124 * s * (t / Math.PI), py = y - 92 * s - 20 * s * Math.sin(t);
      d += '<path d="M' + px.toFixed(1) + ',' + py.toFixed(1) + ' Q' + (px + (r() - .5) * 12).toFixed(1) + ',' + (py + 42 * s).toFixed(1) + ' ' + (px + (r() - .5) * 10).toFixed(1) + ',' + (py + (70 + r() * 44) * s).toFixed(1) + '" stroke="#05070d" stroke-width="1.8" fill="none"/>';
    }
    return '<path d="M' + x + ',' + y + ' Q' + (x - 8 * s) + ',' + (y - 50 * s) + ' ' + (x + 4 * s) + ',' + (y - 92 * s) + '" stroke="#05070d" stroke-width="' + 9 * s + '" fill="none" stroke-linecap="round"/>' + d;
  }
  function olive(x, y, s) {
    return '<path d="M' + x + ',' + y + ' Q' + (x - 16 * s) + ',' + (y - 32 * s) + ' ' + (x + 8 * s) + ',' + (y - 56 * s) + '" stroke="#05070e" stroke-width="' + 11 * s + '" fill="none" stroke-linecap="round"/>' +
      '<path d="M' + (x + 4 * s) + ',' + y + ' Q' + (x + 18 * s) + ',' + (y - 28 * s) + ' ' + (x - 2 * s) + ',' + (y - 50 * s) + '" stroke="#05070e" stroke-width="' + 8 * s + '" fill="none" stroke-linecap="round"/>' +
      '<g fill="#0b1624"><ellipse cx="' + x + '" cy="' + (y - 66 * s) + '" rx="' + 44 * s + '" ry="' + 22 * s + '"/><ellipse cx="' + (x - 30 * s) + '" cy="' + (y - 54 * s) + '" rx="' + 26 * s + '" ry="' + 14 * s + '"/><ellipse cx="' + (x + 32 * s) + '" cy="' + (y - 56 * s) + '" rx="' + 28 * s + '" ry="' + 15 * s + '"/></g>' +
      '<g fill="#4a6a7a" opacity=".3"><ellipse cx="' + (x + 8 * s) + '" cy="' + (y - 76 * s) + '" rx="' + 26 * s + '" ry="' + 6 * s + '"/><ellipse cx="' + (x - 28 * s) + '" cy="' + (y - 60 * s) + '" rx="' + 14 * s + '" ry="' + 4 * s + '"/></g>';
  }

  /* ------------------------------------------------------------------ */
  /* 3. THE 31 SCENES                                                    */
  /* ------------------------------------------------------------------ */
  var SCENES = {
    light: function () {
      return '<defs>' + rg('b', [[0, '#fffbe0'], [.12, '#ffd86a'], [.38, '#b4507a'], [.75, '#2a1850'], [1, '#07081a']], .5, .38, .75) + '</defs>' +
        '<rect width="' + W + '" height="' + H + '" fill="url(#b)"/>' + rays(200, 190, 16, -180, 0, .035, '#fff3c0', .16, .1) +
        '<circle cx="200" cy="190" r="26" fill="#fffdf0"/>' + wave(425, 5, 60, 0, '#070a18') + wave(450, 4, 45, 2, '#04060f');
    },
    garden: function () {
      return '<defs>' + lg('s', [[0, '#8fd0cf'], [.55, '#f5e2b0'], [1, '#f8c987']]) + '</defs>' + bg('s') +
        sun('sn', 270, 300, 34, '#fff3c8', '#fff0b0', 120) + ridge(335, 16, 3, '#86b88f') + ridge(368, 18, 4, '#58946c') +
        '<path d="M236,372 C212,412 296,432 236,500 L338,500 C384,436 300,410 306,372Z" fill="#c4e8ea" opacity=".6"/>' +
        ridge(418, 12, 5, '#2f6a4f') + tree(96, 430, 1.1, '#2a3f2c', '#1f5a3e');
    },
    hiding: function () {
      return '<defs>' + lg('s', [[0, '#1b1232'], [.5, '#7b3552'], [.82, '#e2864c'], [1, '#f4b768']]) + '</defs>' + bg('s') +
        sun('sn', 312, 318, 32, '#ffd88e', '#ffb35c', 110) + ridge(345, 16, 11, '#3b203f') + ridge(388, 14, 12, '#23142c') + ridge(430, 10, 13, '#130b1b') +
        tree(170, 436, 1.6, '#0d0612', '#150b1d') +
        '<g fill="#e2573a"><circle cx="148" cy="322" r="4.5"/><circle cx="192" cy="338" r="4.5"/><circle cx="172" cy="296" r="4.5"/><circle cx="208" cy="312" r="4.5"/><circle cx="136" cy="346" r="4.5"/></g>' +
        '<path d="M170,438 C150,420 192,406 168,390 C146,376 190,362 170,346" fill="none" stroke="#9aa84a" stroke-width="4" stroke-linecap="round"/>';
    },
    field: function () {
      var r = rng(7), w = '';
      for (var i = 0; i < 190; i++) {
        var x = r() * W, y = 392 + r() * 110, h = 26 + r() * 42, t = (r() - .5) * 12;
        w += '<line x1="' + x.toFixed(1) + '" y1="' + y.toFixed(1) + '" x2="' + (x + t).toFixed(1) + '" y2="' + (y - h).toFixed(1) + '" stroke="#0f0405" stroke-width="1.6"/><ellipse cx="' + (x + t).toFixed(1) + '" cy="' + (y - h - 3).toFixed(1) + '" rx="2.2" ry="5.5" fill="#0f0405"/>';
      }
      return '<defs>' + lg('s', [[0, '#12060a'], [.45, '#661a1d'], [.8, '#d1522a'], [1, '#f19a46']]) + '</defs>' + bg('s') +
        sun('sn', 200, 338, 66, '#f9b250', '#ff7a3c', 200) + ridge(372, 7, 21, '#2a0e0d') +
        '<rect y="395" width="' + W + '" height="105" fill="#1a0809"/>' + w;
    },
    forest: function () {
      var r = rng(5), far = '';
      for (var i = 0; i < 11; i++) far += '<rect x="' + (r() * W).toFixed(0) + '" y="0" width="' + (7 + r() * 9).toFixed(0) + '" height="' + H + '" fill="#6f9068" opacity=".45"/>';
      return '<defs>' + lg('s', [[0, '#f7edc4'], [1, '#a5bf88']]) + rg('g', [[0, '#fffbe2', .95], [1, '#fffbe2', 0]], .5, .5, .5) + lg('c', [[0, '#10241a', .92], [1, '#10241a', 0]]) + '</defs>' + bg('s') +
        '<circle cx="200" cy="285" r="170" fill="url(#g)"/>' + far +
        '<path d="M40,500 L360,500 L214,290 L186,290Z" fill="#ecdca0" opacity=".9"/><rect width="' + W + '" height="260" fill="url(#c)"/>' +
        '<g fill="#12281c"><rect x="10" width="52" height="' + H + '"/><rect x="92" width="26" height="' + H + '" fill="#1d3a29"/><rect x="326" width="56" height="' + H + '"/><rect x="284" width="22" height="' + H + '" fill="#1d3a29"/></g>';
    },
    storm: function () {
      return '<defs>' + lg('s', [[0, '#0e141c'], [.6, '#2b3947'], [1, '#58707f']]) + lg('sh', [[0, '#ffe9a6', .55], [1, '#ffe9a6', 0]]) + '</defs>' + bg('s') +
        '<polygon points="262,64 306,64 352,440 150,440" fill="url(#sh)"/>' +
        cloud(70, 70, 1.5, '#090d13') + cloud(205, 34, 1.8, '#0f1620') + cloud(372, 86, 1.4, '#090d13') + cloud(130, 128, 1.3, '#16202b', .9) + cloud(330, 150, 1.2, '#1b2733', .85) +
        wave(440, 5, 70, 0, '#0b1016') + ark(200, 450, 1, '#04070a') + wave(470, 4, 55, 2, '#06090d');
    },
    flood: function () {
      var r = rng(9), rain = '';
      for (var i = 0; i < 110; i++) {
        var x = r() * (W + 80), y = r() * H;
        rain += '<line x1="' + x.toFixed(0) + '" y1="' + y.toFixed(0) + '" x2="' + (x - 14).toFixed(0) + '" y2="' + (y + 36).toFixed(0) + '" stroke="#bcd6e8" stroke-opacity="' + (.18 + r() * .25).toFixed(2) + '"/>';
      }
      return '<defs>' + lg('s', [[0, '#070d14'], [1, '#26384a']]) + '</defs>' + bg('s') +
        cloud(60, 40, 1.6, '#05090e') + cloud(220, 20, 1.9, '#0a1119') + cloud(370, 50, 1.5, '#05090e') + rain +
        wave(385, 10, 70, 0, '#1d4260') + '<g transform="rotate(-5 200 380)">' + ark(200, 398, .8, '#05080c') + '</g>' +
        wave(418, 12, 90, 1.5, '#15324a') + wave(448, 10, 60, 3, '#0c2033') + wave(478, 7, 50, 4.5, '#06121e');
    },
    receding: function () {
      return '<defs>' + lg('s', [[0, '#f2c39b'], [.5, '#f9e5c6'], [.85, '#cfe4ea']]) + lg('w', [[0, '#a9d2db'], [1, '#27586d']]) + '</defs>' + bg('s') +
        sun('sn', 200, 300, 44, '#fff2cf', '#fff0c0', 130) +
        '<path d="M-20,365 L100,262 L158,326 L250,236 L330,334 L420,292 L420,372 L-20,372Z" fill="#5a8591"/>' +
        '<path d="M-20,372 L70,322 L140,360 L260,318 L340,362 L420,334 L420,380 L-20,380Z" fill="#3b6672"/>' +
        '<rect y="372" width="' + W + '" height="128" fill="url(#w)"/>' +
        '<g fill="#fff2cf"><ellipse cx="200" cy="384" rx="46" ry="3.5" opacity=".7"/><ellipse cx="200" cy="396" rx="34" ry="3" opacity=".5"/><ellipse cx="200" cy="410" rx="22" ry="2.5" opacity=".4"/></g>';
    },
    rainbow: function () {
      var cols = ['#e5483f', '#f08a32', '#f3d34a', '#5cb85c', '#3aa0d8', '#3f55c4', '#8a4fb8'];
      var arcs = cols.map(function (c, i) { var R = 250 - i * 13; return '<path d="M' + (200 - R) + ',430 A' + R + ',' + R + ' 0 0 1 ' + (200 + R) + ',430" fill="none" stroke="' + c + '" stroke-width="13" opacity=".82"/>'; }).join('');
      return '<defs>' + lg('s', [[0, '#25324d'], [.55, '#7f9fc0'], [1, '#d9e8ee']]) + '</defs>' + bg('s') +
        cloud(40, 50, 1.7, '#121a29', .95) + cloud(150, 20, 1.5, '#1a2538', .9) + cloud(30, 130, 1.2, '#1a2538', .8) +
        arcs + ridge(432, 14, 41, '#3f7a52') + ridge(468, 10, 42, '#25573a');
    },
    nations: function () {
      var r = rng(11), g = '';
      [70, 130, 195].forEach(function (radius) { g += '<circle cx="200" cy="235" r="' + radius + '" fill="none" stroke="#ffd27a" stroke-opacity=".08"/>'; });
      for (var i = 0; i < 12; i++) {
        var a = i * Math.PI / 6 + r() * .3, d = 95 + r() * 85;
        var x = 200 + d * Math.cos(a), y = 235 + d * Math.sin(a) * 1.05;
        g += '<line x1="200" y1="235" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="#ffd27a" stroke-opacity=".22"/>';
        for (var k = 0; k < 5; k++) {
          var b = r() * 6.283, e = 14 + r() * 38, px = x + e * Math.cos(b), py = y + e * Math.sin(b);
          g += '<line x1="' + x.toFixed(1) + '" y1="' + y.toFixed(1) + '" x2="' + px.toFixed(1) + '" y2="' + py.toFixed(1) + '" stroke="#ffd27a" stroke-opacity=".18"/><circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="' + (1.2 + r() * 1.8).toFixed(1) + '" fill="#ffd27a" opacity="' + (.5 + r() * .5).toFixed(2) + '"/>';
        }
        g += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="16" fill="url(#h)"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.6" fill="#fff1c2"/>';
      }
      return '<defs>' + lg('s', [[0, '#040814'], [1, '#13223f']]) + rg('h', [[0, '#ffd27a', .6], [1, '#ffd27a', 0]], .5, .5, .5) + '</defs>' + bg('s') + stars(70, 2, 480, .4, 1, '#fff', .2) + g +
        '<circle cx="200" cy="235" r="44" fill="url(#h)"/><circle cx="200" cy="235" r="6" fill="#fff6d8"/>';
    },
    tower: function () {
      var tiers = [[110, 180, 390, 50, '#4b2e26'], [130, 140, 342, 48, '#563428'], [150, 100, 296, 46, '#613b2d'], [168, 64, 252, 44, '#6c4333'], [182, 36, 212, 40, '#78503c']];
      var t = tiers.map(function (a) { return '<rect x="' + a[0] + '" y="' + a[2] + '" width="' + a[1] + '" height="' + a[3] + '" fill="' + a[4] + '"/><rect x="' + a[0] + '" y="' + a[2] + '" width="' + a[1] + '" height="3" fill="#d9a27a" opacity=".7"/>'; }).join('');
      var r = rng(51), city = '';
      for (var x = 0; x < W; x += 14) { if (x > 90 && x < 300) continue; city += '<rect x="' + x + '" y="' + (425 - r() * 14).toFixed(0) + '" width="' + (8 + r() * 8).toFixed(0) + '" height="30" fill="#3a231c"/>'; }
      return '<defs>' + lg('s', [[0, '#2d3a55'], [.5, '#c9906a'], [1, '#f1c48d']]) + '</defs>' + bg('s') + t +
        '<path d="M190,440 L210,440 L206,212 L194,212Z" fill="#2c1a15" opacity=".35"/>' +
        cloud(200, 205, 1.3, '#f7dcc0', .92) + cloud(100, 250, .9, '#f3cfb0', .7) + cloud(310, 150, 1, '#f3cfb0', .6) + cloud(80, 90, 1.1, '#e0b79a', .5) +
        city + ridge(447, 5, 52, '#2a1912');
    },
    promise: function () {
      var r = rng(6), big = '';
      for (var i = 0; i < 16; i++) {
        var x = (r() * W).toFixed(1), y = (r() * 270).toFixed(1), s = 1.6 + r() * 1.1;
        big += '<circle cx="' + x + '" cy="' + y + '" r="' + (s * 4).toFixed(1) + '" fill="#fff7d6" opacity=".14"/><circle cx="' + x + '" cy="' + y + '" r="' + s.toFixed(1) + '" fill="#fff7d6"/>';
      }
      return '<defs>' + lg('s', [[0, '#03030c'], [.6, '#150f33'], [1, '#3a2450']]) + '</defs>' + bg('s') +
        '<ellipse cx="200" cy="170" rx="270" ry="52" transform="rotate(-28 200 170)" fill="#c9b8ff" opacity=".1"/>' +
        '<ellipse cx="210" cy="180" rx="230" ry="22" transform="rotate(-28 210 180)" fill="#e6dcff" opacity=".08"/>' +
        stars(150, 3, 330, .4, 1.4, '#fff', .35) + big +
        ridge(405, 14, 61, '#291a40') + ridge(440, 12, 62, '#180e2b') + ridge(480, 8, 63, '#0b0617') +
        '<polygon points="92,442 122,410 152,442" fill="#3a2b55"/>' + sun('f', 184, 436, 5, '#ffe2a0', '#ff9a3c', 28);
    },
    desert: function () {
      return '<defs>' + lg('s', [[0, '#e7b178'], [.45, '#f5d9a8'], [1, '#fbe8c4']]) + '</defs>' + bg('s') +
        sun('sn', 255, 175, 38, '#fff7de', '#fff0c0', 150) +
        ridge(325, 20, 71, '#e0b074') + ridge(372, 24, 72, '#c58d50') + ridge(424, 20, 73, '#9d6b3a') + ridge(470, 14, 74, '#6c4526');
    },
    mountain: function () {
      return '<defs>' + lg('s', [[0, '#86acd6'], [.55, '#f0d6b0'], [1, '#f8e7c6']]) + '</defs>' + bg('s') +
        sun('sn', 210, 170, 28, '#fffbea', '#fff0c4', 150) +
        '<path d="M-20,390 L60,310 L110,345 L170,290 L230,355 L300,300 L420,390 L420,500 L-20,500Z" fill="#8da3c6" opacity=".85"/>' +
        '<path d="M-20,440 L100,300 L148,332 L205,128 L255,240 L292,214 L420,440 L420,500 L-20,500Z" fill="#52668c"/>' +
        '<path d="M205,128 L255,240 L224,232 L214,300 L192,252 L181,196Z" fill="#6a82ab"/>' +
        '<path d="M205,128 L233,182 L216,172 L205,194 L194,170 L178,182Z" fill="#f6f8fc"/>' +
        cloud(80, 350, 1.2, '#fcefdc', .85) + cloud(330, 372, 1.3, '#fcefdc', .8) + cloud(210, 330, 1, '#fcefdc', .55) +
        ridge(458, 14, 81, '#243448');
    },
    fire: function () {
      var r = rng(91), em = '';
      for (var i = 0; i < 46; i++) em += '<circle cx="' + (60 + r() * 280).toFixed(0) + '" cy="' + (120 + r() * 300).toFixed(0) + '" r="' + (.8 + r() * 1.8).toFixed(1) + '" fill="#ffb347" opacity="' + (.3 + r() * .7).toFixed(2) + '"/>';
      return '<defs>' + lg('s', [[0, '#06030a'], [.6, '#2b0e0e'], [1, '#6c1d0a']]) + rg('gl', [[0, '#ff8a2a', .65], [1, '#ff8a2a', 0]], .5, .5, .5) + '</defs>' + bg('s') +
        '<circle cx="200" cy="390" r="250" fill="url(#gl)"/>' + em +
        flame(96, 462, 1.0, '#e8481a', '#ffb23c') + flame(312, 464, 1.1, '#e8481a', '#ffb23c') + flame(142, 458, 1.5, '#f2601a', '#ffc44a') +
        flame(262, 458, 1.7, '#f2601a', '#ffc44a') + flame(200, 452, 2.3, '#ff7a1a', '#ffe27a') + ridge(474, 8, 92, '#0b0506');
    },
    sea: function () {
      return '<defs>' + lg('s', [[0, '#17314f'], [.5, '#5a8db3'], [.82, '#f3c88e'], [1, '#f8dba6']]) + lg('w', [[0, '#3c7096'], [1, '#12304a']]) + '</defs>' + bg('s') +
        sun('sn', 210, 312, 34, '#fff4d2', '#ffd79a', 130) +
        '<rect y="316" width="' + W + '" height="' + (H - 316) + '" fill="url(#w)"/>' +
        '<g fill="#ffe3b0"><ellipse cx="210" cy="326" rx="52" ry="3" opacity=".7"/><ellipse cx="210" cy="340" rx="40" ry="2.6" opacity=".5"/><ellipse cx="210" cy="356" rx="30" ry="2.4" opacity=".4"/></g>' +
        wave(352, 5, 40, 0, '#2f628a', .85) + wave(378, 6, 60, 1, '#25496c') +
        '<path d="M82,372 L134,372 L124,386 L92,386Z" fill="#0b1622"/><path d="M107,336 L107,370" stroke="#0b1622" stroke-width="2"/><path d="M107,338 L107,368 L138,368Z" fill="#eadfc2" opacity=".92"/>' +
        wave(410, 8, 80, 2, '#193a58') + wave(452, 10, 70, 3, '#102740') + wave(486, 8, 55, 4, '#0a1a2c');
    },
    river: function () {
      var reeds = '';
      for (var i = 0; i < 7; i++) reeds += '<line x1="' + (130 + i * 5) + '" y1="496" x2="' + (126 + i * 5) + '" y2="' + (462 - (i % 3) * 8) + '"/>';
      return '<defs>' + lg('s', [[0, '#b6dbe6'], [1, '#f9eccb']]) + lg('w', [[0, '#9fd5e2'], [1, '#3f8fb0']]) + '</defs>' + bg('s') +
        sun('sn', 300, 170, 26, '#fffbe8', '#fff0c0', 100) + ridge(296, 18, 111, '#a1ca9d') + ridge(336, 16, 112, '#74ad77') +
        '<path d="M192,332 C204,352 164,372 192,396 C232,428 122,440 158,500 L330,500 C306,452 306,432 262,412 C222,392 252,362 216,332Z" fill="url(#w)"/>' +
        '<path d="M200,352 C190,370 214,382 206,398" stroke="#e6f6fa" stroke-width="2" fill="none" opacity=".7"/>' +
        '<path d="M190,440 C220,452 230,470 214,490" stroke="#e6f6fa" stroke-width="2" fill="none" opacity=".6"/>' +
        tree(52, 430, 1, '#3a4a2a', '#2f6b45') + tree(350, 440, 1.15, '#3a4a2a', '#2a6040') +
        '<g stroke="#3d6a45" stroke-width="2">' + reeds + '</g>';
    },
    pasture: function () {
      return '<defs>' + lg('s', [[0, '#7ebbe6'], [.6, '#d3eaf2'], [1, '#f8f4d8']]) + '</defs>' + bg('s') +
        cloud(90, 84, 1.1, '#ffffff', .92) + cloud(300, 58, 1.3, '#ffffff', .88) + cloud(220, 130, .8, '#ffffff', .7) +
        ridge(300, 20, 121, '#abd48c') + ridge(350, 22, 122, '#80bb6c') + ridge(410, 18, 123, '#58a051') + ridge(466, 14, 124, '#357d40') +
        sheep(120, 392, 1.1) + sheep(172, 408, .9) + sheep(296, 372, .75) + sheep(262, 430, 1.25) + sheep(88, 448, 1.5) + sheep(340, 452, 1.4) +
        '<path d="M360,420 L360,380 Q360,366 374,366" stroke="#4a3320" stroke-width="3" fill="none" stroke-linecap="round"/>';
    },
    bethlehem: function () {
      var r = rng(132), h = '';
      for (var i = 0; i < 10; i++) {
        var x = 10 + i * 38, w = 24 + r() * 10, y = 402 + r() * 16, hh = 500 - y;
        h += '<rect x="' + x + '" y="' + y.toFixed(0) + '" width="' + w.toFixed(0) + '" height="' + hh.toFixed(0) + '" fill="#0a1028"/>';
        if (r() > .25) h += '<rect x="' + (x + 6) + '" y="' + (y + 10).toFixed(0) + '" width="5" height="7" fill="#ffcf6a"/>';
        if (r() > .5) h += '<rect x="' + (x + w - 11).toFixed(0) + '" y="' + (y + 22).toFixed(0) + '" width="5" height="7" fill="#ffcf6a" opacity=".85"/>';
      }
      return '<defs>' + lg('s', [[0, '#040818'], [.7, '#162a5c'], [1, '#3a4b88']]) + '</defs>' + bg('s') + stars(110, 131, 330, .4, 1.2, '#fff', .3) +
        sun('st', 200, 128, 6, '#fff8d6', '#ffe08a', 90) +
        '<path d="M200,38 L206,122 L292,128 L206,134 L200,218 L194,134 L108,128 L194,122Z" fill="#fff4c0" opacity=".92"/>' +
        ridge(412, 10, 132, '#0d1534') + h + ridge(488, 6, 133, '#050816');
    },
    calvary: function () {
      return '<defs>' + lg('s', [[0, '#07070d'], [.45, '#2b1a2a'], [.8, '#8a3b2a'], [1, '#c9703a']]) + '</defs>' + bg('s') +
        sun('sn', 200, 300, 44, '#150a0e', '#d0602a', 190) +
        cloud(70, 120, 1.5, '#0b0810', .95) + cloud(330, 90, 1.6, '#0b0810', .95) + cloud(210, 60, 1.8, '#0e0a14', .9) +
        '<path d="M-20,500 L-20,402 Q120,372 200,362 Q290,372 420,402 L420,500Z" fill="#0a0507"/>' +
        cross(200, 368, 1.5, '#0a0507') + cross(138, 382, 1.1, '#0a0507') + cross(264, 382, 1.1, '#0a0507');
    },
    resurrection: function () {
      return '<defs>' + lg('s', [[0, '#38426f'], [.4, '#d99c8e'], [.75, '#ffd9a2'], [1, '#fff0ca']]) + lg('in', [[0, '#fff7d4'], [1, '#e9aa5c']]) + '</defs>' + bg('s') +
        rays(200, 300, 18, -170, -10, .03, '#fff3c4', .18, .1) + sun('sn', 200, 300, 48, '#fffbe9', '#fff0b4', 230) +
        '<path d="M110,500 L110,376 Q150,336 214,346 Q290,334 330,380 L346,500Z" fill="#6b5a52"/>' +
        '<path d="M170,500 L170,424 Q200,394 230,424 L230,500Z" fill="url(#in)"/>' +
        '<ellipse cx="262" cy="468" rx="30" ry="30" fill="#8d7c70" stroke="#5a4b44" stroke-width="3"/>' +
        ridge(488, 6, 141, '#3d2f26');
    },
    temple: function () {
      var cols = '';
      for (var i = 0; i < 7; i++) {
        var x = 62 + i * 45;
        cols += '<rect x="' + x + '" y="266" width="20" height="144" fill="#efe0b8"/><rect x="' + (x - 3) + '" y="262" width="26" height="8" fill="#d9c18e"/><rect x="' + (x - 3) + '" y="408" width="26" height="8" fill="#c9b17c"/><rect x="' + (x + 14) + '" y="270" width="6" height="138" fill="#c8b07a" opacity=".55"/>';
      }
      return '<defs>' + lg('s', [[0, '#2b2547'], [.5, '#c98b5a'], [1, '#f6d79a']]) + '</defs>' + bg('s') +
        rays(200, 250, 15, -165, -15, .03, '#ffe9a8', .2, .1) + sun('sn', 200, 236, 22, '#fff6d4', '#ffd98a', 180) +
        '<polygon points="52,262 200,188 348,262" fill="#e8d5a8"/><polygon points="76,258 200,196 324,258" fill="#cdb682" opacity=".55"/><rect x="52" y="262" width="296" height="16" fill="#d9c18e"/>' +
        cols + '<rect x="40" y="416" width="320" height="12" fill="#cdb682"/><rect x="26" y="428" width="348" height="12" fill="#bba56f"/><rect x="12" y="440" width="376" height="14" fill="#a58f5a"/><rect y="454" width="' + W + '" height="46" fill="#47372a"/>';
    },
    throne: function () {
      return '<defs>' + rg('b', [[0, '#fffbe8'], [.14, '#ffe08a'], [.42, '#6a3f8e'], [1, '#080a24']], .5, .4, .75) + lg('g', [[0, '#8fe0e8', .55], [1, '#1c4f7c', .9]]) + '</defs>' +
        '<rect width="' + W + '" height="' + H + '" fill="url(#b)"/>' + rays(200, 200, 20, -180, 0, .025, '#fff3c4', .16, .08) + stars(50, 171, 160, .5, 1.3, '#fff', .4) +
        '<g fill="none" stroke-width="5" opacity=".85"><circle cx="200" cy="200" r="100" stroke="#4fd6a0"/><circle cx="200" cy="200" r="112" stroke="#ffd25a"/><circle cx="200" cy="200" r="124" stroke="#8fa8ff"/></g>' +
        '<path d="M174,262 L174,176 Q200,150 226,176 L226,262Z" fill="#2a1650"/><rect x="164" y="236" width="72" height="26" fill="#2a1650"/><rect x="154" y="262" width="92" height="10" fill="#3a2270"/>' +
        '<rect y="372" width="' + W + '" height="128" fill="url(#g)"/>' + wave(380, 4, 70, 0, '#a9eaf0', .35) + wave(412, 5, 90, 1, '#5fb0d0', .3);
    },
    harvest: function () {
      var r = rng(151), w = '';
      for (var i = 0; i < 280; i++) {
        var x = r() * W, y = 352 + r() * 148, h = 24 + r() * 34, t = (r() - .5) * 8, c = r() > .5 ? '#c88a22' : '#e0aa3c';
        w += '<line x1="' + x.toFixed(1) + '" y1="' + y.toFixed(1) + '" x2="' + (x + t).toFixed(1) + '" y2="' + (y - h).toFixed(1) + '" stroke="' + c + '" stroke-width="1.6"/><ellipse cx="' + (x + t).toFixed(1) + '" cy="' + (y - h - 3).toFixed(1) + '" rx="2.2" ry="6" fill="' + c + '"/>';
      }
      return '<defs>' + lg('s', [[0, '#f3bd6c'], [.6, '#fbe0a2'], [1, '#fdf0c8']]) + '</defs>' + bg('s') + sun('sn', 300, 196, 38, '#fffbe6', '#fff0b0', 150) +
        ridge(300, 14, 1
