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
  logo = 'assets/logo1.png'
} = {}) {
  const wrapper = document.createElement('div');
  wrapper.className = `${full ? 'daily-poster-full' : 'daily-verse-preview'} daily-poster-${appearance === 'light' ? 'light' : 'dark'}`;
  wrapper.style.setProperty('--daily-poster-background', background);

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

  const label = document.createElement('span');
  label.className = 'daily-poster-label';
  label.textContent = 'VERSE OF THE DAY';

  verseArea.append(quote, referenceText, label);
  wrapper.append(brand, verseArea);
  return wrapper;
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


window.createDailyVersePoster = createDailyVersePoster;
window.createDailyVerseActions = createDailyVerseActions;
