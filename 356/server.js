import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { SUPABASE_URL, SUPABASE_KEY } from './js/config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (
    req.path === '/' ||
    req.path === '/index.html' ||
    req.path === '/guide.html' ||
    req.path === '/bible.html' ||
    req.path === '/offline.html' ||
    req.path === '/sw.js' ||
    req.path === '/manifest.webmanifest' ||
    req.path === '/admin' ||
    req.path === '/admin/' ||
    req.path === '/admin/index.html' ||
    req.path === '/admin/offline.html' ||
    req.path === '/admin/admin-sw.js' ||
    req.path === '/admin/admin.webmanifest' ||
    req.path.startsWith('/auth/') ||
    req.path.startsWith('/pages/')
  ) {
    res.setHeader('Cache-Control', 'no-store');
  }

  next();
});

const bibleCache = new Map();
const BIBLE_CACHE_TTL_MS = 10 * 60 * 1000;

app.post('/api/bible', async (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ error: 'Invalid Bible request payload.' });
  }

  const cacheKey = JSON.stringify(payload);
  const cached = bibleCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return res.status(200).json(cached.data);
  }

  try {
    const upstream = await fetch(`${SUPABASE_URL}/functions/v1/bible`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const text = await upstream.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return res.status(502).json({ error: 'The Bible service returned an invalid response.' });
    }

    if (upstream.ok) {
      if (bibleCache.size > 200) bibleCache.clear();
      bibleCache.set(cacheKey, { data, expiresAt: Date.now() + BIBLE_CACHE_TTL_MS });
    }

    return res.status(upstream.status).json(data);
  } catch (error) {
    return res.status(502).json({ error: error?.message || 'Unable to reach Bible service.' });
  }
});

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.get(['/admin', '/admin/'], (req, res) => {
  if (req.path === '/admin') {
    const qsIdx = req.originalUrl.indexOf('?');
    const suffix = qsIdx >= 0 ? req.originalUrl.slice(qsIdx) : '';
    return res.redirect(301, `/admin/${suffix}`);
  }
  return res.sendFile(path.join(__dirname, 'admin', 'index.html'));
});

app.get('/p/:slug', (_req, res) => {
  return res.sendFile(path.join(__dirname, 'page.html'));
});

app.use((req, res, next) => {
  if (
    req.path !== '/sw.js' &&
    req.path !== '/manifest.webmanifest' &&
    req.path !== '/admin/admin-sw.js' &&
    req.path !== '/admin/admin.webmanifest' &&
    (req.path.startsWith('/functions/') ||
      req.path.startsWith('/supabase/') ||
      req.path.startsWith('/android-admin/') ||
      req.path.startsWith('/android-admin-web/') ||
      req.path.startsWith('/scripts/') ||
      /\.(ts|tsx|map|lock|md|env|yml|yaml|sql|mjs|gradle|java|pro)$/i.test(req.path) ||
      req.path === '/server.js' ||
      req.path === '/package.json' ||
      req.path === '/metadata.json' ||
      req.path === '/capacitor.admin.config.json')
  ) {
    return res.status(404).type('text/plain').send('Not found');
  }
  next();
});

app.use(
  express.static(__dirname, {
    extensions: ['html'],
    dotfiles: 'ignore',
    setHeaders: (res, filePath) => {
      if (/\.(png|jpe?g|webp|svg|woff2?|ico)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
      } else if (!res.getHeader('Cache-Control')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

app.get('*', (req, res) => {
  if (/\.[a-z0-9]+$/i.test(req.path)) {
    return res.status(404).type('text/plain').send('Not found');
  }
  if (req.path.startsWith('/admin')) {
    return res.sendFile(path.join(__dirname, 'admin', 'index.html'));
  }
  return res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Daily Word server running at http://0.0.0.0:${PORT}`);
});
