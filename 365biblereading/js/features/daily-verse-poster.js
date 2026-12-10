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

window.createDailyVersePoster = createDailyVersePoster;
