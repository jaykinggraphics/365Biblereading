/* Elements that can be dragged from the Elements panel onto a page.
   Each build() returns an HTML string; data-de ids are assigned after insertion,
   and `styles` uses data-w="key" markers to attach default desktop/mobile styles. */

const ICONS = {
  section: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  heading: '<path d="M6 4v16M18 4v16M6 12h12"/>',
  text: '<path d="M4 6h16M4 10h16M4 14h10M4 18h13"/>',
  button: '<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M9 12h6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  spacer: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
  divider: '<path d="M3 12h18"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  quote: '<path d="M7 7h4v6H5V9a2 2 0 0 1 2-2zM15 7h4v6h-6V9a2 2 0 0 1 2-2zM5 13c0 3 2 4 4 4M13 13c0 3 2 4 4 4"/>',
  card: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 13h8M8 17h5"/><rect x="7" y="6" width="10" height="4" rx="1"/>',
  html: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>'
};

export const icon = (name, size = 20) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

const column = '<div data-w="col"></div>';

export const WIDGETS = [
  { type: 'section', label: 'Section', group: 'Layout',
    build: () => '<section data-w="section"><div data-w="inner"><h2 data-w="h">New section</h2><p>Write something about this section.</p></div></section>',
    styles: {
      section: { desktop: { padding: '64px 24px' }, mobile: { padding: '40px 18px' } },
      inner: { desktop: { maxWidth: '1100px', margin: '0px auto', display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '60px' } },
      h: { desktop: { margin: '0px' } }
    } },
  { type: 'columns2', icon: 'columns', label: '2 Columns', group: 'Layout',
    build: () => `<div data-w="row">${column}${column}</div>`,
    styles: { row: { desktop: { display: 'flex', gap: '24px' }, mobile: { flexDirection: 'column' } }, col: { desktop: { flex: '1 1 0', minHeight: '80px', display: 'flex', flexDirection: 'column', gap: '12px' } } } },
  { type: 'columns3', icon: 'columns', label: '3 Columns', group: 'Layout',
    build: () => `<div data-w="row">${column}${column}${column}</div>`,
    styles: { row: { desktop: { display: 'flex', gap: '24px' }, tablet: { flexWrap: 'wrap' }, mobile: { flexDirection: 'column' } }, col: { desktop: { flex: '1 1 0', minHeight: '80px', display: 'flex', flexDirection: 'column', gap: '12px' } } } },
  { type: 'columns4', icon: 'columns', label: '4 Columns', group: 'Layout',
    build: () => `<div data-w="row">${column}${column}${column}${column}</div>`,
    styles: { row: { desktop: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }, tablet: { gridTemplateColumns: 'repeat(2, 1fr)' }, mobile: { gridTemplateColumns: '1fr' } }, col: { desktop: { minHeight: '80px', display: 'flex', flexDirection: 'column', gap: '12px' } } } },
  { type: 'spacer', label: 'Spacer', group: 'Layout', build: () => '<div data-w="s" aria-hidden="true"></div>', styles: { s: { desktop: { height: '40px' } } } },
  { type: 'divider', label: 'Divider', group: 'Layout', build: () => '<hr data-w="hr">', styles: { hr: { desktop: { borderWidth: '1px 0px 0px 0px', borderStyle: 'solid', borderColor: 'rgba(120,85,55,.25)', margin: '24px 0px' } } } },

  { type: 'heading', label: 'Heading', group: 'Basic', build: () => '<h2>Add your heading</h2>' },
  { type: 'text', label: 'Text', group: 'Basic', build: () => '<p data-w="p">Add your text here. Double-click to edit it directly on the page.</p>', styles: { p: { desktop: { lineHeight: '1.6' } } } },
  { type: 'button', label: 'Button', group: 'Basic',
    build: () => '<a href="#" data-w="btn">Click here</a>',
    styles: { btn: { desktop: { display: 'inline-block', padding: '13px 22px', borderRadius: '12px', backgroundColor: '#873b13', color: '#fffaf2', fontWeight: '800', textDecoration: 'none', textAlign: 'center' } } } },
  { type: 'link', label: 'Link', group: 'Basic', build: () => '<a href="#">Text link</a>' },
  { type: 'image', label: 'Image', group: 'Basic',
    build: root => `<img src="${root}assets/builder/default-image.png" alt="Describe this image" data-w="img">`,
    styles: { img: { desktop: { display: 'block', width: '100%', maxWidth: '100%', height: 'auto', borderRadius: '16px', objectFit: 'cover' } } } },
  { type: 'video', label: 'Video', group: 'Basic',
    build: () => '<div data-w="v" data-de-video><iframe data-w="vf" src="https://www.youtube-nocookie.com/embed/" title="Video" loading="lazy" allowfullscreen allow="accelerometer; encrypted-media; picture-in-picture"></iframe></div>',
    styles: { v: { desktop: { position: 'relative', width: '100%', borderRadius: '16px', overflow: 'hidden', backgroundColor: '#1a0d08', aspectRatio: '16 / 9' } }, vf: { desktop: { position: 'absolute', top: '0px', width: '100%', height: '100%', borderWidth: '0px' } } } },
  { type: 'list', label: 'List', group: 'Basic', build: () => '<ul data-w="ul"><li>First item</li><li>Second item</li><li>Third item</li></ul>', styles: { ul: { desktop: { lineHeight: '1.8', padding: '0px 0px 0px 20px' } } } },
  { type: 'quote', label: 'Quote', group: 'Basic',
    build: () => '<blockquote data-w="q"><p>Thy word is a lamp unto my feet, and a light unto my path.</p><cite>Psalm 119:105</cite></blockquote>',
    styles: { q: { desktop: { margin: '0px', padding: '8px 0px 8px 20px', borderWidth: '0px 0px 0px 3px', borderStyle: 'solid', borderColor: '#873b13', fontSize: '18px', lineHeight: '1.6' } } } },
  { type: 'card', label: 'Card', group: 'Basic',
    build: () => '<div data-w="card"><h3 data-w="ch">Card title</h3><p data-w="cp">A short description for this card.</p><a href="#" data-w="cl">Learn more</a></div>',
    styles: {
      card: { desktop: { padding: '24px', borderRadius: '20px', borderWidth: '1px', borderStyle: 'solid', borderColor: 'rgba(120,85,55,.18)', backgroundColor: '#fffdfa', boxShadow: '0 8px 24px rgba(40,20,8,.12)', display: 'flex', flexDirection: 'column', gap: '10px' } },
      ch: { desktop: { margin: '0px' } }, cp: { desktop: { margin: '0px', lineHeight: '1.6' } }, cl: { desktop: { fontWeight: '700', color: '#873b13' } }
    } },
  { type: 'html', label: 'Custom HTML', group: 'Advanced', build: () => '<div data-de-html><p>Custom HTML block. Edit it in the Content tab.</p></div>' }
];

export const getWidget = type => WIDGETS.find(w => w.type === type);
