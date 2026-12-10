/* Style map  ->  CSS.
   styles[id] = { desktop:{prop:value}, tablet:{...}, mobile:{...}, hide:{desktop,tablet,mobile}, custom:'decls' } */

export const DEVICES = {
  desktop: { label: 'Desktop', width: null },
  tablet: { label: 'Tablet', width: 820, media: '@media (max-width: 1024px)' },
  mobile: { label: 'Mobile', width: 390, media: '@media (max-width: 767px)' }
};

const HIDE_MEDIA = {
  desktop: '@media (min-width: 1025px)',
  tablet: '@media (min-width: 768px) and (max-width: 1024px)',
  mobile: '@media (max-width: 767px)'
};

// Two :not(#id) clauses lift specificity above the site's own class and
// single-id rules, while JavaScript inline styles still win.
export function selectorFor(id) {
  const safe = String(id).replace(/[^a-zA-Z0-9_-]/g, '');
  return `html body [data-de="${safe}"]:not(#de_a):not(#de_b), html body[data-de="${safe}"]:not(#de_a):not(#de_b)`;
}

const kebab = prop => prop.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
const clean = v => String(v).replace(/[{}<>]/g, '');

function declarations(map) {
  return Object.entries(map || {})
    .filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => `${kebab(k)}:${clean(v)} !important`)
    .join(';');
}

export function generateCss(styles, { editMode = false } = {}) {
  const base = [];
  const tablet = [];
  const mobile = [];
  const hidden = { desktop: [], tablet: [], mobile: [] };

  for (const [id, entry] of Object.entries(styles || {})) {
    const sel = selectorFor(id);
    const d = declarations(entry.desktop);
    if (d) base.push(`${sel}{${d}}`);
    if (entry.custom) base.push(`${sel}{${clean(entry.custom)}}`);
    const t = declarations(entry.tablet);
    if (t) tablet.push(`${sel}{${t}}`);
    const m = declarations(entry.mobile);
    if (m) mobile.push(`${sel}{${m}}`);
    for (const dev of Object.keys(hidden)) {
      if (entry.hide?.[dev]) hidden[dev].push(sel);
    }
  }

  let css = base.join('\n');
  if (tablet.length) css += `\n${DEVICES.tablet.media}{${tablet.join('\n')}}`;
  if (mobile.length) css += `\n${DEVICES.mobile.media}{${mobile.join('\n')}}`;
  for (const [dev, sels] of Object.entries(hidden)) {
    if (!sels.length) continue;
    const rule = editMode
      ? 'opacity:.35!important;outline:1px dashed #9a8b7d!important'
      : 'display:none!important';
    css += `\n${HIDE_MEDIA[dev]}{${sels.join(',')}{${rule}}}`;
  }
  return css;
}

/* Control definitions for the Style tab. */
export const FONT_OPTIONS = [
  ['', 'Default'], ["'Ranade', sans-serif", 'Ranade (site font)'], ["Georgia, serif", 'Georgia'],
  ["'Inter', sans-serif", 'Inter'], ["'Poppins', sans-serif", 'Poppins'], ["'Montserrat', sans-serif", 'Montserrat'],
  ["'DM Sans', sans-serif", 'DM Sans'], ["'Lora', serif", 'Lora'], ["'Merriweather', serif", 'Merriweather'],
  ["'Playfair Display', serif", 'Playfair Display'], ["system-ui, sans-serif", 'System UI']
];
export const GOOGLE_FONTS = ['Inter', 'Poppins', 'Montserrat', 'DM Sans', 'Lora', 'Merriweather', 'Playfair Display'];
export const GOOGLE_FONTS_IMPORT =
  "@import url('https://fonts.googleapis.com/css2?" +
  GOOGLE_FONTS.map(f => 'family=' + f.replace(/ /g, '+') + ':wght@300;400;500;600;700;800').join('&') +
  "&display=swap');";

export const STYLE_GROUPS = [
  {
    title: 'Typography',
    controls: [
      { prop: 'fontFamily', label: 'Font', type: 'select', options: FONT_OPTIONS },
      { prop: 'fontSize', label: 'Size', type: 'unit', placeholder: '16px' },
      { prop: 'fontWeight', label: 'Weight', type: 'select', options: [['', 'Default'], ['300', 'Light'], ['400', 'Regular'], ['500', 'Medium'], ['600', 'Semi-bold'], ['700', 'Bold'], ['800', 'Extra bold'], ['900', 'Black']] },
      { prop: 'lineHeight', label: 'Line height', type: 'unit', placeholder: '1.5' },
      { prop: 'letterSpacing', label: 'Letter spacing', type: 'unit', placeholder: '0px' },
      { prop: 'color', label: 'Text colour', type: 'color' },
      { prop: 'textAlign', label: 'Alignment', type: 'segment', options: [['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['justify', 'Justify']] },
      { prop: 'textTransform', label: 'Transform', type: 'select', options: [['', 'Default'], ['none', 'None'], ['uppercase', 'UPPERCASE'], ['lowercase', 'lowercase'], ['capitalize', 'Capitalise']] },
      { prop: 'fontStyle', label: 'Style', type: 'select', options: [['', 'Default'], ['normal', 'Normal'], ['italic', 'Italic']] },
      { prop: 'textDecoration', label: 'Decoration', type: 'select', options: [['', 'Default'], ['none', 'None'], ['underline', 'Underline'], ['line-through', 'Strike-through']] }
    ]
  },
  {
    title: 'Background',
    controls: [
      { prop: 'backgroundColor', label: 'Colour', type: 'color' },
      { prop: 'backgroundImage', label: 'Image', type: 'bgimage' },
      { prop: 'backgroundSize', label: 'Size', type: 'select', options: [['', 'Default'], ['cover', 'Cover'], ['contain', 'Contain'], ['auto', 'Original']] },
      { prop: 'backgroundPosition', label: 'Position', type: 'select', options: [['', 'Default'], ['center', 'Centre'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']] },
      { prop: 'backgroundRepeat', label: 'Repeat', type: 'select', options: [['', 'Default'], ['no-repeat', 'No repeat'], ['repeat', 'Repeat']] }
    ]
  },
  {
    title: 'Spacing',
    controls: [
      { prop: 'margin', label: 'Margin', type: 'box' },
      { prop: 'padding', label: 'Padding', type: 'box' }
    ]
  },
  {
    title: 'Size',
    controls: [
      { prop: 'width', label: 'Width', type: 'unit', placeholder: 'auto' },
      { prop: 'maxWidth', label: 'Max width', type: 'unit', placeholder: 'none' },
      { prop: 'minWidth', label: 'Min width', type: 'unit', placeholder: '0' },
      { prop: 'height', label: 'Height', type: 'unit', placeholder: 'auto' },
      { prop: 'minHeight', label: 'Min height', type: 'unit', placeholder: '0' },
      { prop: 'objectFit', label: 'Image fit', type: 'select', options: [['', 'Default'], ['cover', 'Cover'], ['contain', 'Contain'], ['fill', 'Stretch']] }
    ]
  },
  {
    title: 'Layout',
    controls: [
      { prop: 'display', label: 'Display', type: 'select', options: [['', 'Default'], ['block', 'Block'], ['flex', 'Flex (row/column)'], ['grid', 'Grid'], ['inline-block', 'Inline block'], ['inline-flex', 'Inline flex']] },
      { prop: 'flexDirection', label: 'Direction', type: 'segment', options: [['row', 'Row'], ['column', 'Column'], ['row-reverse', 'Row rev'], ['column-reverse', 'Col rev']] },
      { prop: 'justifyContent', label: 'Justify', type: 'select', options: [['', 'Default'], ['flex-start', 'Start'], ['center', 'Centre'], ['flex-end', 'End'], ['space-between', 'Space between'], ['space-around', 'Space around'], ['space-evenly', 'Space evenly']] },
      { prop: 'alignItems', label: 'Align items', type: 'select', options: [['', 'Default'], ['flex-start', 'Start'], ['center', 'Centre'], ['flex-end', 'End'], ['stretch', 'Stretch'], ['baseline', 'Baseline']] },
      { prop: 'flexWrap', label: 'Wrap', type: 'select', options: [['', 'Default'], ['nowrap', 'No wrap'], ['wrap', 'Wrap']] },
      { prop: 'gap', label: 'Gap', type: 'unit', placeholder: '0px' },
      { prop: 'gridTemplateColumns', label: 'Grid columns', type: 'text', placeholder: 'repeat(3, 1fr)' },
      { prop: 'flex', label: 'Flex (child)', type: 'text', placeholder: '1 1 0' },
      { prop: 'alignSelf', label: 'Align self', type: 'select', options: [['', 'Default'], ['flex-start', 'Start'], ['center', 'Centre'], ['flex-end', 'End'], ['stretch', 'Stretch']] },
      { prop: 'order', label: 'Order', type: 'text', placeholder: '0' }
    ]
  },
  {
    title: 'Border',
    controls: [
      { prop: 'borderWidth', label: 'Width', type: 'unit', placeholder: '0px' },
      { prop: 'borderStyle', label: 'Style', type: 'select', options: [['', 'Default'], ['none', 'None'], ['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted'], ['double', 'Double']] },
      { prop: 'borderColor', label: 'Colour', type: 'color' },
      { prop: 'borderRadius', label: 'Radius', type: 'unit', placeholder: '0px' }
    ]
  },
  {
    title: 'Effects',
    controls: [
      { prop: 'boxShadow', label: 'Shadow', type: 'select', options: [['', 'Default'], ['none', 'None'], ['0 1px 3px rgba(0,0,0,.12)', 'Subtle'], ['0 8px 24px rgba(40,20,8,.12)', 'Medium'], ['0 20px 50px rgba(40,20,8,.22)', 'Large']] },
      { prop: 'opacity', label: 'Opacity', type: 'text', placeholder: '1' },
      { prop: 'position', label: 'Position', type: 'select', options: [['', 'Default'], ['static', 'Static'], ['relative', 'Relative'], ['absolute', 'Absolute'], ['sticky', 'Sticky']] },
      { prop: 'top', label: 'Top', type: 'unit' },
      { prop: 'zIndex', label: 'Z-index', type: 'text' },
      { prop: 'overflow', label: 'Overflow', type: 'select', options: [['', 'Default'], ['visible', 'Visible'], ['hidden', 'Hidden'], ['auto', 'Scroll']] },
      { prop: 'transform', label: 'Transform', type: 'text', placeholder: 'rotate(0deg)' }
    ]
  }
];

/* Global site variables found in :root rules of the page's stylesheets. */
export function readRootVariables(doc) {
  const vars = {};
  for (const sheet of Array.from(doc.styleSheets)) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of Array.from(rules || [])) {
      if (rule.selectorText !== ':root' || !rule.style) continue;
      for (let i = 0; i < rule.style.length; i++) {
        const name = rule.style[i];
        if (name.startsWith('--') && !(name in vars)) vars[name] = rule.style.getPropertyValue(name).trim();
      }
    }
  }
  return vars;
}

export function generateGlobalCss({ vars = {}, fonts = {} }) {
  let css = '';
  const usesGoogle = Object.values(fonts).some(f => f && GOOGLE_FONTS.some(g => f.includes(g)));
  if (usesGoogle) css += GOOGLE_FONTS_IMPORT + '\n';
  const decl = Object.entries(vars).filter(([k, v]) => k.startsWith('--') && v).map(([k, v]) => `${k}:${clean(v)}`).join(';');
  if (decl) css += `:root:root{${decl}}\n`;
  if (fonts.body) css += `html body,html body p,html body span,html body a,html body li,html body button,html body input,html body label,html body small{font-family:${clean(fonts.body)}!important}\n`;
  if (fonts.heading) css += `html body h1,html body h2,html body h3,html body h4,html body h5,html body h6{font-family:${clean(fonts.heading)}!important}\n`;
  return css;
}

export const isColor = value => /^(#|rgb|hsl)/i.test(String(value).trim());

export function toHex(value) {
  const v = String(value || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + v.slice(1).split('').map(c => c + c).join('');
  const m = v.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (m) return '#' + [m[1], m[2], m[3]].map(n => Number(n).toString(16).padStart(2, '0')).join('');
  return '#000000';
}
