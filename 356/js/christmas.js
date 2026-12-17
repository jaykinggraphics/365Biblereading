/* ==========================================================================
   DAILY WORD — SITE-WIDE CHRISTMAS BORDERS, TREES & CELEBRATION POP-UP
   ========================================================================== */
(function () {
  if (window.__dwChristmasInitialized) return;
  window.__dwChristmasInitialized = true;

  var TOP_CORNER_SVG = [
    '<svg class="xmas-floral-svg" viewBox="0 0 220 220" aria-hidden="true">',
    '  <g class="xmas-sway-bough">',
    '    <path d="M8 10 C48 22 92 26 146 14" stroke="#245c38" stroke-width="4" fill="none" stroke-linecap="round"/>',
    '    <path d="M12 12 C24 58 26 108 12 158" stroke="#1c4a2d" stroke-width="4" fill="none" stroke-linecap="round"/>',
    '    <path d="M36 16 L60 4 M52 19 L74 34 M86 20 L108 5 M106 18 L126 32 M132 16 L154 7" stroke="#2f7046" stroke-width="3" stroke-linecap="round"/>',
    '    <path d="M18 48 L4 66 M20 68 L36 86 M18 96 L4 114 M17 124 L32 142" stroke="#2a6540" stroke-width="3" stroke-linecap="round"/>',
    '    <path d="M86 24 Q112 8 134 26 Q114 40 86 24 Z" fill="#1e5633"/>',
    '    <path d="M26 78 Q6 106 24 130 Q40 108 26 78 Z" fill="#1b4d2e"/>',
    '    <path d="M44 48 Q74 44 82 70 Q54 76 44 48 Z" fill="#2c6f44"/>',
    '    <path d="M120 18 Q144 6 164 20 Q144 34 120 18 Z" fill="#2c6f44"/>',
    '    <path d="M62 28 Q94 34 106 60 Q76 62 62 28 Z" fill="#d7b15b" opacity="0.88"/>',
    '  </g>',
    '  <g class="xmas-tree-sway" transform="translate(154 58)">',
    '    <rect x="-4" y="18" width="8" height="10" rx="1.5" fill="#6b3b1e"/>',
    '    <polygon points="0,-24 -16,0 16,0" fill="#1e5c36"/>',
    '    <polygon points="0,-13 -21,12 21,12" fill="#22683d"/>',
    '    <polygon points="0,-2 -25,22 25,22" fill="#1a4f2e"/>',
    '    <path class="xmas-tree-star" d="M0 -31 L2 -26 L7 -25 L3 -22 L4 -17 L0 -20 L-4 -17 L-3 -22 L-7 -25 L-2 -26 Z" fill="#f3d26b"/>',
    '    <circle class="xmas-ornament" cx="-7" cy="4" r="2.6" fill="#d12a30"/>',
    '    <circle class="xmas-ornament xmas-ornament--alt" cx="8" cy="10" r="2.5" fill="#f3d26b"/>',
    '    <circle class="xmas-ornament" cx="-10" cy="16" r="2.6" fill="#f3d26b"/>',
    '    <circle class="xmas-ornament xmas-ornament--alt" cx="5" cy="-4" r="2.3" fill="#e63b41"/>',
    '  </g>',
    '  <g class="xmas-flower-bloom" transform="translate(46 46)">',
    '    <path d="M0 -34 C12 -22 14 -8 0 0 C-14 -8 -12 -22 0 -34 Z" fill="#b72429"/>',
    '    <path d="M34 0 C22 12 8 14 0 0 C8 -14 22 -12 34 0 Z" fill="#9f1d22"/>',
    '    <path d="M0 34 C-12 22 -14 8 0 0 C14 8 12 22 0 34 Z" fill="#b72429"/>',
    '    <path d="M-34 0 C-22 -12 -8 -14 0 0 C-8 14 -22 12 -34 0 Z" fill="#9f1d22"/>',
    '    <path d="M24 -24 C22 -8 12 -2 0 0 C2 -12 8 -22 24 -24 Z" fill="#d4363b"/>',
    '    <path d="M24 24 C8 22 2 12 0 0 C12 2 22 8 24 24 Z" fill="#c72d32"/>',
    '    <path d="M-24 24 C-22 8 -12 2 0 0 C-2 12 -8 22 -24 24 Z" fill="#d4363b"/>',
    '    <path d="M-24 -24 C-8 -22 -2 -12 0 0 C-12 -2 -22 -8 -24 -24 Z" fill="#c72d32"/>',
    '    <circle cx="-3" cy="-3" r="3" fill="#f3d47c"/>',
    '    <circle cx="4" cy="-2" r="2.7" fill="#e4b74c"/>',
    '    <circle cx="0" cy="4" r="2.8" fill="#f3d47c"/>',
    '    <circle cx="-4" cy="3" r="2.3" fill="#fff2c2"/>',
    '  </g>',
    '  <g class="xmas-flower-bloom xmas-flower-bloom--sm" transform="translate(106 32) scale(0.58)">',
    '    <path d="M0 -30 C10 -18 10 -6 0 0 C-10 -6 -10 -18 0 -30 Z" fill="#c62c31"/>',
    '    <path d="M30 0 C18 10 6 10 0 0 C6 -10 18 -10 30 0 Z" fill="#a82024"/>',
    '    <path d="M0 30 C-10 18 -10 6 0 0 C10 6 10 18 0 30 Z" fill="#c62c31"/>',
    '    <path d="M-30 0 C-18 -10 -6 -10 0 0 C-6 10 -18 10 -30 0 Z" fill="#a82024"/>',
    '    <circle cx="0" cy="0" r="4.5" fill="#f0ca6d"/>',
    '  </g>',
    '  <circle cx="24" cy="96" r="4.6" fill="#d12a30"/>',
    '  <circle cx="34" cy="102" r="4.2" fill="#a81d22"/>',
    '  <circle cx="29" cy="112" r="4" fill="#e03a40"/>',
    '  <circle cx="144" cy="24" r="4" fill="#d12a30"/>',
    '  <circle cx="152" cy="17" r="3.4" fill="#f0ca6d"/>',
    '</svg>'
  ].join('');

  /* Upright Christmas tree + poinsettia bough for bottom corners */
  var BOTTOM_CORNER_SVG = [
    '<svg class="xmas-floral-svg" viewBox="0 0 220 220" aria-hidden="true">',
    '  <g class="xmas-sway-bough">',
    '    <path d="M8 210 C48 198 92 194 146 206" stroke="#245c38" stroke-width="4" fill="none" stroke-linecap="round"/>',
    '    <path d="M12 208 C24 162 26 112 12 62" stroke="#1c4a2d" stroke-width="4" fill="none" stroke-linecap="round"/>',
    '    <path d="M36 204 L60 216 M52 201 L74 186 M86 200 L108 215 M106 202 L126 188" stroke="#2f7046" stroke-width="3" stroke-linecap="round"/>',
    '    <path d="M18 172 L4 154 M20 152 L36 134 M18 124 L4 106" stroke="#2a6540" stroke-width="3" stroke-linecap="round"/>',
    '    <path d="M86 196 Q112 212 134 194 Q114 180 86 196 Z" fill="#1e5633"/>',
    '    <path d="M26 142 Q6 114 24 90 Q40 112 26 142 Z" fill="#1b4d2e"/>',
    '    <path d="M44 172 Q74 176 82 150 Q54 144 44 172 Z" fill="#2c6f44"/>',
    '    <path d="M62 192 Q94 186 106 160 Q76 158 62 192 Z" fill="#d7b15b" opacity="0.88"/>',
    '  </g>',
    '  <g class="xmas-tree-sway" transform="translate(114 176)">',
    '    <rect x="-5" y="18" width="10" height="12" rx="2" fill="#6b3b1e"/>',
    '    <polygon points="0,-32 -18,-6 18,-6" fill="#1f6138"/>',
    '    <polygon points="0,-20 -24,8 24,8" fill="#257142"/>',
    '    <polygon points="0,-7 -30,22 30,22" fill="#1b5230"/>',
    '    <path class="xmas-tree-star" d="M0 -40 L2.6 -34 L9 -33 L4 -29 L5.5 -23 L0 -26.5 L-5.5 -23 L-4 -29 L-9 -33 L-2.6 -34 Z" fill="#f5d56e"/>',
    '    <circle class="xmas-ornament" cx="-8" cy="-1" r="2.8" fill="#d12a30"/>',
    '    <circle class="xmas-ornament xmas-ornament--alt" cx="10" cy="6" r="2.8" fill="#f5d56e"/>',
    '    <circle class="xmas-ornament" cx="-12" cy="14" r="3" fill="#f5d56e"/>',
    '    <circle class="xmas-ornament xmas-ornament--alt" cx="6" cy="-11" r="2.5" fill="#e63b41"/>',
    '    <circle class="xmas-ornament" cx="2" cy="15" r="2.7" fill="#d12a30"/>',
    '  </g>',
    '  <g class="xmas-flower-bloom" transform="translate(46 174)">',
    '    <path d="M0 -34 C12 -22 14 -8 0 0 C-14 -8 -12 -22 0 -34 Z" fill="#b72429"/>',
    '    <path d="M34 0 C22 12 8 14 0 0 C8 -14 22 -12 34 0 Z" fill="#9f1d22"/>',
    '    <path d="M0 34 C-12 22 -14 8 0 0 C14 8 12 22 0 34 Z" fill="#b72429"/>',
    '    <path d="M-34 0 C-22 -12 -8 -14 0 0 C-8 14 -22 12 -34 0 Z" fill="#9f1d22"/>',
    '    <path d="M24 -24 C22 -8 12 -2 0 0 C2 -12 8 -22 24 -24 Z" fill="#d4363b"/>',
    '    <path d="M24 24 C8 22 2 12 0 0 C12 2 22 8 24 24 Z" fill="#c72d32"/>',
    '    <path d="M-24 24 C-22 8 -12 2 0 0 C-2 12 -8 22 -24 24 Z" fill="#d4363b"/>',
    '    <path d="M-24 -24 C-8 -22 -2 -12 0 0 C-12 -2 -22 -8 -24 -24 Z" fill="#c72d32"/>',
    '    <circle cx="-3" cy="-3" r="3" fill="#f3d47c"/>',
    '    <circle cx="4" cy="-2" r="2.7" fill="#e4b74c"/>',
    '    <circle cx="0" cy="4" r="2.8" fill="#f3d47c"/>',
    '    <circle cx="-4" cy="3" r="2.3" fill="#fff2c2"/>',
    '  </g>',
    '  <g class="xmas-flower-bloom xmas-flower-bloom--sm" transform="translate(32 114) scale(0.56)">',
    '    <path d="M0 -30 C10 -18 10 -6 0 0 C-10 -6 -10 -18 0 -30 Z" fill="#c62c31"/>',
    '    <path d="M30 0 C18 10 6 10 0 0 C6 -10 18 -10 30 0 Z" fill="#a82024"/>',
    '    <path d="M0 30 C-10 18 -10 6 0 0 C10 6 10 18 0 30 Z" fill="#c62c31"/>',
    '    <path d="M-30 0 C-18 -10 -6 -10 0 0 C-6 10 -18 10 -30 0 Z" fill="#a82024"/>',
    '    <circle cx="0" cy="0" r="4.5" fill="#f0ca6d"/>',
    '  </g>',
    '  <circle cx="152" cy="198" r="4.4" fill="#d12a30"/>',
    '  <circle cx="162" cy="193" r="3.8" fill="#a81d22"/>',
    '  <circle cx="170" cy="201" r="3.4" fill="#f0ca6d"/>',
    '</svg>'
  ].join('');

  var SIDE_SPRIG_SVG = [
    '<svg class="xmas-floral-svg" viewBox="0 0 80 140" aria-hidden="true">',
    '  <path d="M6 12 Q28 52 10 128" stroke="#225735" stroke-width="3.2" fill="none" stroke-linecap="round"/>',
    '  <path d="M16 40 Q42 32 48 52 Q24 60 16 40 Z" fill="#2c6f44"/>',
    '  <path d="M18 82 Q44 76 48 98 Q22 104 18 82 Z" fill="#1e5633"/>',
    '  <g transform="translate(28 64) scale(0.45)">',
    '    <path d="M0 -32 C12 -18 12 -6 0 0 C-12 -6 -12 -18 0 -32 Z" fill="#c62c31"/>',
    '    <path d="M32 0 C18 12 6 12 0 0 C6 -12 18 -12 32 0 Z" fill="#a51f24"/>',
    '    <path d="M0 32 C-12 18 -12 6 0 0 C12 6 12 18 0 32 Z" fill="#c62c31"/>',
    '    <path d="M-32 0 C-18 -12 -6 -12 0 0 C-6 12 -18 12 -32 0 Z" fill="#a51f24"/>',
    '    <circle cx="0" cy="0" r="5" fill="#f1cc6e"/>',
    '  </g>',
    '  <g transform="translate(26 112)">',
    '    <polygon points="0,-16 -12,4 12,4" fill="#20633a"/>',
    '    <polygon points="0,-7 -15,12 15,12" fill="#1a4e2e"/>',
    '    <circle cx="0" cy="-18" r="2.2" fill="#f3d26b"/>',
    '    <circle cx="-4" cy="5" r="1.9" fill="#d12a30"/>',
    '  </g>',
    '  <circle cx="26" cy="24" r="3.8" fill="#d12a30"/>',
    '  <circle cx="33" cy="29" r="3.2" fill="#f0ca6d"/>',
    '</svg>'
  ].join('');

  var SANTA_COUPLE_SVG = [
    '<svg class="xmas-couple-svg" viewBox="0 0 340 245" aria-hidden="true">',
    '  <defs>',
    '    <linearGradient id="xmasCoupleCoat" x1="0%" y1="0%" x2="0%" y2="100%">',
    '      <stop offset="0%" stop-color="#d23035"/>',
    '      <stop offset="100%" stop-color="#961c20"/>',
    '    </linearGradient>',
    '    <linearGradient id="xmasMrsGown" x1="0%" y1="0%" x2="0%" y2="100%">',
    '      <stop offset="0%" stop-color="#c6272d"/>',
    '      <stop offset="100%" stop-color="#87171b"/>',
    '    </linearGradient>',
    '    <linearGradient id="xmasHatTone" x1="0%" y1="0%" x2="100%" y2="100%">',
    '      <stop offset="0%" stop-color="#dc383d"/>',
    '      <stop offset="100%" stop-color="#9c1b20"/>',
    '    </linearGradient>',
    '  </defs>',
    '',
    '  <!-- Festive Wreath Arch & Mini Christmas Trees Backdrop -->',
    '  <ellipse cx="170" cy="128" rx="140" ry="102" fill="#f4ebdc" stroke="#d5bc89" stroke-width="2.5"/>',
    '  <ellipse cx="170" cy="128" rx="133" ry="95" fill="none" stroke="#225735" stroke-width="8" stroke-dasharray="14 8" stroke-linecap="round" opacity="0.2"/>',
    '',
    '  <g transform="translate(56 178)">',
    '    <polygon points="0,-38 -15,-12 15,-12" fill="#1e5c36"/>',
    '    <polygon points="0,-24 -20,4 20,4" fill="#1a4f2e"/>',
    '    <circle cx="0" cy="-41" r="3" fill="#f3d26b"/>',
    '    <circle cx="-6" cy="-4" r="2.4" fill="#d12a30"/>',
    '    <circle cx="7" cy="-12" r="2.2" fill="#f3d26b"/>',
    '  </g>',
    '  <g transform="translate(284 178)">',
    '    <polygon points="0,-38 -15,-12 15,-12" fill="#1e5c36"/>',
    '    <polygon points="0,-24 -20,4 20,4" fill="#1a4f2e"/>',
    '    <circle cx="0" cy="-41" r="3" fill="#f3d26b"/>',
    '    <circle cx="6" cy="-4" r="2.4" fill="#d12a30"/>',
    '    <circle cx="-7" cy="-12" r="2.2" fill="#f3d26b"/>',
    '  </g>',
    '',
    '  <!-- Twinkling Festive Stars -->',
    '  <path class="xmas-star" d="M88 54 L91 61 L98 64 L91 67 L88 74 L85 67 L78 64 L85 61 Z" fill="#d8a84b"/>',
    '  <path class="xmas-star xmas-star--2" d="M252 52 L255 59 L262 62 L255 65 L252 72 L249 65 L242 62 L249 59 Z" fill="#d8a84b"/>',
    '  <path class="xmas-star xmas-star--3" d="M170 40 L172 46 L178 48 L172 50 L170 56 L168 50 L162 48 L168 46 Z" fill="#c72d32"/>',
    '',
    '  <!-- ================= MALE SANTA CLAUS (LEFT) ================= -->',
    '  <g>',
    '    <!-- Outer Waving Arm -->',
    '    <g class="xmas-santa-arm--male">',
    '      <path d="M96 154 C74 142 60 124 54 104" stroke="url(#xmasCoupleCoat)" stroke-width="22" stroke-linecap="round" fill="none"/>',
    '      <ellipse cx="54" cy="104" rx="12" ry="9" transform="rotate(-18 54 104)" fill="#fffaf0"/>',
    '      <g class="xmas-santa-hand--male">',
    '        <ellipse cx="47" cy="89" rx="11" ry="13" transform="rotate(-16 47 89)" fill="#b82328"/>',
    '        <ellipse cx="59" cy="91" rx="5.5" ry="8" transform="rotate(24 59 91)" fill="#9f1d22"/>',
    '      </g>',
    '    </g>',
    '',
    '    <!-- Inner Arm behind Mrs. Claus -->',
    '    <path d="M150 156 C166 166 170 184 162 196" stroke="url(#xmasCoupleCoat)" stroke-width="18" stroke-linecap="round" fill="none"/>',
    '',
    '    <!-- Coat & Belt -->',
    '    <path d="M78 214 C80 166 96 142 124 142 C152 142 168 166 170 214 Z" fill="url(#xmasCoupleCoat)"/>',
    '    <rect x="116" y="148" width="16" height="66" rx="7" fill="#fffaf0"/>',
    '    <path d="M82 188 Q124 195 166 188 L168 199 Q124 206 80 199 Z" fill="#2b1910"/>',
    '    <rect x="113" y="185" width="22" height="16" rx="3.5" fill="none" stroke="#e4b74c" stroke-width="3.2"/>',
    '',
    '    <!-- Head, Ears, Cheeks -->',
    '    <circle cx="124" cy="104" r="30" fill="#f9cfb8"/>',
    '    <circle cx="94" cy="106" r="6" fill="#f4bfa4"/>',
    '    <circle cx="154" cy="106" r="6" fill="#f4bfa4"/>',
    '    <circle cx="105" cy="110" r="6.5" fill="#e67f78" opacity="0.46"/>',
    '    <circle cx="143" cy="110" r="6.5" fill="#e67f78" opacity="0.46"/>',
    '',
    '    <!-- Beard, Mustache & Nose -->',
    '    <path d="M94 111 C91 142 105 162 124 164 C143 162 157 142 154 111 C145 123 134 128 124 128 C114 128 103 123 94 111 Z" fill="#fffaf0"/>',
    '    <path d="M124 115 C113 111 101 116 98 125 C110 128 120 124 124 120 C128 124 138 128 150 125 C147 116 135 111 124 115 Z" fill="#ffffff"/>',
    '    <path d="M117 127 Q124 133 131 127" stroke="#a63c38" stroke-width="2.2" stroke-linecap="round" fill="none"/>',
    '    <ellipse cx="124" cy="111" rx="6.5" ry="5" fill="#e47b71"/>',
    '',
    '    <!-- Twinkling Eyes & Brows -->',
    '    <g class="xmas-santa-eyes">',
    '      <path d="M107 98 Q112 93 117 98" stroke="#2a1911" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
    '      <path d="M131 98 Q136 93 141 98" stroke="#2a1911" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
    '    </g>',
    '    <path d="M104 90 Q112 86 118 90" stroke="#fffaf0" stroke-width="3.6" stroke-linecap="round" fill="none"/>',
    '    <path d="M130 90 Q136 86 144 90" stroke="#fffaf0" stroke-width="3.6" stroke-linecap="round" fill="none"/>',
    '',
    '    <!-- Classic Santa Hat + Bobbing Pom-Pom -->',
    '    <path d="M92 84 C96 52 118 38 144 43 C156 46 164 56 168 68 C158 68 154 75 154 84 Z" fill="url(#xmasHatTone)"/>',
    '    <g class="xmas-santa-pom">',
    '      <path d="M102 58 C90 52 80 58 78 72" stroke="url(#xmasHatTone)" stroke-width="12" stroke-linecap="round" fill="none"/>',
    '      <circle cx="77" cy="76" r="9.5" fill="#fffaf0"/>',
    '    </g>',
    '    <rect x="89" y="76" width="70" height="14" rx="7" fill="#fffaf0"/>',
    '  </g>',
    '',
    '  <!-- ================= FEMALE MRS. CLAUS (RIGHT) ================= -->',
    '  <g>',
    '    <!-- Outer Waving Arm -->',
    '    <g class="xmas-santa-arm--female">',
    '      <path d="M242 154 C264 142 276 124 282 104" stroke="url(#xmasMrsGown)" stroke-width="20" stroke-linecap="round" fill="none"/>',
    '      <ellipse cx="282" cy="104" rx="11" ry="8.5" transform="rotate(18 282 104)" fill="#fffaf0"/>',
    '      <g class="xmas-santa-hand--female">',
    '        <ellipse cx="289" cy="89" rx="10.5" ry="12.5" transform="rotate(16 289 89)" fill="#b82328"/>',
    '        <ellipse cx="277" cy="91" rx="5.2" ry="7.8" transform="rotate(-24 277 91)" fill="#9f1d22"/>',
    '      </g>',
    '    </g>',
    '',
    '    <!-- Inner Arm -->',
    '    <path d="M188 156 C174 166 172 184 180 196" stroke="url(#xmasMrsGown)" stroke-width="17" stroke-linecap="round" fill="none"/>',
    '',
    '    <!-- Festive Gown, Snow Apron & Capelet Collar -->',
    '    <path d="M170 214 C172 164 188 142 214 142 C240 142 256 164 258 214 Z" fill="url(#xmasMrsGown)"/>',
    '    <path d="M188 168 L240 168 L246 214 L182 214 Z" fill="#fffaf0" opacity="0.94"/>',
    '    <path d="M184 144 Q198 166 214 164 Q230 166 244 144 Q214 138 184 144 Z" fill="#fffaf0"/>',
    '    <circle cx="214" cy="153" r="4.5" fill="#e4b74c"/>',
    '',
    '    <!-- Hair Bun Back & Silver Curls -->',
    '    <circle cx="214" cy="60" r="16" fill="#f1ece4"/>',
    '    <circle cx="186" cy="104" r="13" fill="#f6f2ea"/>',
    '    <circle cx="242" cy="104" r="13" fill="#f6f2ea"/>',
    '    <circle cx="214" cy="105" r="28" fill="#fad2bc"/>',
    '    <path d="M186 96 C192 78 214 78 214 88 C214 78 236 78 242 96 C234 86 222 86 214 92 C206 86 194 86 186 96 Z" fill="#f6f2ea"/>',
    '',
    '    <!-- Rosy Cheeks, Warm Smile & Twinkling Eyes -->',
    '    <circle cx="196" cy="112" r="6" fill="#e87e78" opacity="0.46"/>',
    '    <circle cx="232" cy="112" r="6" fill="#e87e78" opacity="0.46"/>',
    '    <ellipse cx="214" cy="109" rx="4.5" ry="3.5" fill="#ea8a7f"/>',
    '    <path d="M204 118 Q214 127 224 118" stroke="#a63c38" stroke-width="2.5" stroke-linecap="round" fill="none"/>',
    '    <g class="xmas-santa-eyes">',
    '      <path d="M198 100 Q203 95 208 100" stroke="#2a1911" stroke-width="2.5" stroke-linecap="round" fill="none"/>',
    '      <path d="M220 100 Q225 95 230 100" stroke="#2a1911" stroke-width="2.5" stroke-linecap="round" fill="none"/>',
    '    </g>',
    '',
    '    <!-- Festive Velvet Bonnet / Cap Trim + Holly Ribbon -->',
    '    <path d="M192 74 Q214 58 236 74 L232 82 Q214 74 196 82 Z" fill="url(#xmasHatTone)"/>',
    '    <path d="M190 77 Q214 68 238 77" stroke="#fffaf0" stroke-width="7" stroke-linecap="round" fill="none"/>',
    '    <path d="M224 68 Q232 58 242 64 Q234 73 224 68 Z" fill="#225735"/>',
    '    <circle cx="226" cy="69" r="3.2" fill="#d12a30"/>',
    '    <circle cx="231" cy="72" r="2.8" fill="#e53d42"/>',
    '  </g>',
    '',
    '  <!-- Bottom Poinsettia Floral Cluster -->',
    '  <g transform="translate(170 218) scale(0.56)">',
    '    <path d="M-44 0 Q-20 -18 0 0 Q-20 18 -44 0 Z" fill="#1e5633"/>',
    '    <path d="M44 0 Q20 -18 0 0 Q20 18 44 0 Z" fill="#1e5633"/>',
    '    <path d="M0 -30 C11 -18 11 -6 0 0 C-11 -6 -11 -18 0 -30 Z" fill="#c62c31"/>',
    '    <path d="M30 0 C18 11 6 11 0 0 C6 -11 18 -11 30 0 Z" fill="#a82024"/>',
    '    <path d="M0 30 C-11 18 -11 6 0 0 C11 6 11 18 0 30 Z" fill="#c62c31"/>',
    '    <path d="M-30 0 C-18 -11 -6 -11 0 0 C-6 11 -18 11 -30 0 Z" fill="#a82024"/>',
    '    <circle cx="0" cy="0" r="5.5" fill="#f0ca6d"/>',
    '  </g>',
    '</svg>'
  ].join('');

  function ensureBorderFrame() {
    if (document.getElementById('xmasBorderFrame') || !document.body) return;

    var frame = document.createElement('div');
    frame.id = 'xmasBorderFrame';
    frame.className = 'xmas-border-frame';
    frame.setAttribute('aria-hidden', 'true');

    frame.innerHTML = [
      '<div class="xmas-edge-garland xmas-edge-garland--left"></div>',
      '<div class="xmas-edge-garland xmas-edge-garland--right"></div>',
      '<div class="xmas-corner xmas-corner--tl">' + TOP_CORNER_SVG + '</div>',
      '<div class="xmas-corner xmas-corner--tr">' + TOP_CORNER_SVG + '</div>',
      '<div class="xmas-corner xmas-corner--bl">' + BOTTOM_CORNER_SVG + '</div>',
      '<div class="xmas-corner xmas-corner--br">' + BOTTOM_CORNER_SVG + '</div>',
      '<div class="xmas-side-sprig xmas-side-sprig--left">' + SIDE_SPRIG_SVG + '</div>',
      '<div class="xmas-side-sprig xmas-side-sprig--right">' + SIDE_SPRIG_SVG + '</div>',
      '<div class="xmas-flurry">',
      '  <span class="xmas-flake xmas-flake--1"></span>',
      '  <span class="xmas-flake xmas-flake--2"></span>',
      '  <span class="xmas-flake xmas-flake--3"></span>',
      '  <span class="xmas-flake xmas-flake--4"></span>',
      '  <span class="xmas-flake xmas-flake--5"></span>',
      '  <span class="xmas-flake xmas-flake--6"></span>',
      '</div>'
    ].join('');

    document.body.appendChild(frame);
  }

  function populateConfetti(layer) {
    if (!layer || layer.childElementCount > 0) return;

    var colors = [
      '#d12a30',
      '#267042',
      '#e6be5a',
      '#fff8e6',
      '#c86d3b',
      '#f2cd6d'
    ];
    var shapes = ['', 'xmas-confetti-piece--ribbon', 'xmas-confetti-piece--dot', 'xmas-confetti-piece--diamond'];
    var frag = document.createDocumentFragment();
    var total = 56;

    for (var i = 0; i < total; i += 1) {
      var piece = document.createElement('span');
      var shapeClass = shapes[i % shapes.length];
      piece.className = 'xmas-confetti-piece' + (shapeClass ? ' ' + shapeClass : '');

      var leftPct = ((i * 1.79 + (i % 5) * 3.1) % 98 + 1).toFixed(2);
      var delaySec = -((i * 0.21) % 4.5).toFixed(2);
      var durSec = (3.4 + (i % 7) * 0.44).toFixed(2);
      var driftPx = (((i % 2 === 0 ? 1 : -1) * (24 + (i % 5) * 14))).toFixed(0);
      var spinDeg = ((i % 2 === 0 ? 1 : -1) * (240 + (i % 4) * 90)).toFixed(0);

      piece.style.setProperty('--x-left', leftPct + '%');
      piece.style.setProperty('--c-delay', delaySec + 's');
      piece.style.setProperty('--c-dur', durSec + 's');
      piece.style.setProperty('--x-drift', driftPx + 'px');
      piece.style.setProperty('--c-spin', spinDeg + 'deg');
      piece.style.setProperty('--c-color', colors[i % colors.length]);
      frag.appendChild(piece);
    }

    layer.appendChild(frag);
  }

  var GREETING_STORAGE_KEY = 'dw-xmas-greeting-last-shown-at';
  var GREETING_FORCE_KEY = 'dw-xmas-greeting-force';
  var GREETING_COOLDOWN_MS = 30 * 60 * 1000;
  var GREETING_AUTO_CLOSE_MS = 5000;
  var greetingAutoCloseTimer = null;

  function scheduleGreetingAfterLogout() {
    try {
      localStorage.setItem(GREETING_FORCE_KEY, '1');
      localStorage.removeItem(GREETING_STORAGE_KEY);
    } catch (_) {}
  }

  function setupLogoutGreetingTrigger() {
    document.addEventListener('click', function (event) {
      var target = event.target && event.target.closest
        ? event.target.closest('#topLogoutButton, #logoutButton, #publicLogoutButton, [data-logout-button]')
        : null;
      if (target) {
        scheduleGreetingAfterLogout();
      }
    }, true);
  }

  function shouldShowGreetingNow() {
    try {
      if (localStorage.getItem(GREETING_FORCE_KEY) === '1') {
        return true;
      }
      var raw = localStorage.getItem(GREETING_STORAGE_KEY);
      if (!raw) return true;
      var lastShownAt = Number(raw);
      var now = Date.now();
      if (!Number.isFinite(lastShownAt) || lastShownAt <= 0 || lastShownAt > now) {
        return true;
      }
      return (now - lastShownAt) >= GREETING_COOLDOWN_MS;
    } catch (_) {
      return true;
    }
  }

  function markGreetingShownNow() {
    try {
      localStorage.removeItem(GREETING_FORCE_KEY);
      localStorage.setItem(GREETING_STORAGE_KEY, String(Date.now()));
    } catch (_) {}
  }

  function closeGreetingModal() {
    if (greetingAutoCloseTimer !== null) {
      window.clearTimeout(greetingAutoCloseTimer);
      greetingAutoCloseTimer = null;
    }
    var modal = document.getElementById('xmasGreetingModal');
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    window.setTimeout(function () {
      if (!modal.classList.contains('is-open')) {
        modal.hidden = true;
        var confetti = modal.querySelector('.xmas-confetti-layer');
        if (confetti) confetti.innerHTML = '';
      }
    }, 360);
  }

  function ensureGreetingModal() {
    if (document.body.dataset.page !== 'landing') return;
    if (document.getElementById('xmasGreetingModal')) return;
    if (!shouldShowGreetingNow()) return;

    var modal = document.createElement('div');
    modal.id = 'xmasGreetingModal';
    modal.className = 'xmas-greeting-modal';
    modal.hidden = true;
    modal.innerHTML = [
      '<div class="xmas-greeting-backdrop" data-xmas-close="true"></div>',
      '<div class="xmas-confetti-layer" id="xmasConfettiLayer" aria-hidden="true"></div>',
      '<section class="xmas-greeting-card" role="dialog" aria-modal="true" aria-labelledby="xmasGreetingTitle">',
      '  <button type="button" class="xmas-greeting-close" id="xmasGreetingClose" aria-label="Close Season\'s Greetings">&times;</button>',
      '  <div class="xmas-greeting-art" aria-hidden="true">' + SANTA_COUPLE_SVG + '</div>',
      '  <div class="xmas-greeting-copy">',
      '    <span class="xmas-greeting-kicker">Christmas at Daily Word</span>',
      '    <h2 id="xmasGreetingTitle" class="xmas-greeting-title">',
      '      <span class="xmas-word">Season&rsquo;s</span>',
      '      <span class="xmas-word">Greetings</span>',
      '    </h2>',
      '    <p class="xmas-greeting-text">',
      '      Wishing you warmth, peace, and the joy of God&rsquo;s Word as you celebrate this wonderful Christmas season.',
      '    </p>',
      '    <div class="xmas-greeting-actions">',
      '      <button type="button" class="xmas-greeting-cta" id="xmasGreetingContinue">Continue to Daily Word</button>',
      '    </div>',
      '  </div>',
      '</section>'
    ].join('');

    document.body.appendChild(modal);

    var closeBtn = document.getElementById('xmasGreetingClose');
    var continueBtn = document.getElementById('xmasGreetingContinue');
    var backdrop = modal.querySelector('[data-xmas-close="true"]');
    var confettiLayer = document.getElementById('xmasConfettiLayer');
    var hasShown = false;

    if (closeBtn) closeBtn.addEventListener('click', closeGreetingModal);
    if (continueBtn) continueBtn.addEventListener('click', closeGreetingModal);
    if (backdrop) backdrop.addEventListener('click', closeGreetingModal);

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !modal.hidden) {
        closeGreetingModal();
      }
    });

    function showGreeting() {
      if (hasShown || !shouldShowGreetingNow()) return;
      var authModal = document.getElementById('exploreCommunityAuthModal');
      if (authModal && !authModal.hidden) return;

      hasShown = true;
      markGreetingShownNow();
      populateConfetti(confettiLayer);
      modal.hidden = false;
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          modal.classList.add('is-open');
          greetingAutoCloseTimer = window.setTimeout(closeGreetingModal, GREETING_AUTO_CLOSE_MS);
        });
      });
    }

    if (window.__dwIntroFinished) {
      window.setTimeout(showGreeting, 140);
    } else {
      window.addEventListener('dw:intro-finished', function () {
        window.setTimeout(showGreeting, 140);
      }, { once: true });
    }
  }

  function initChristmas() {
    setupLogoutGreetingTrigger();
    if (window.__dwPreLaunchLocked || document.documentElement.classList.contains('dw-launch-locked')) {
      return;
    }
    ensureBorderFrame();
    ensureGreetingModal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChristmas);
  } else {
    initChristmas();
  }
})();
