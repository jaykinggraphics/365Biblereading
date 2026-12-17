import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const rootDir = __dirname;
const adminDir = path.join(__dirname, 'admin');

app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (
    req.path === '/' ||
    req.path === '/index.html' ||
    req.path === '/guide.html' ||
    req.path === '/bible.html' ||
    req.path === '/sw.js' ||
    req.path === '/manifest.webmanifest' ||
    req.path === '/admin' ||
    req.path === '/admin/' ||
    req.path === '/admin/index.html' ||
    req.path === '/admin/admin-sw.js' ||
    req.path.startsWith('/auth/') ||
    req.path.startsWith('/pages/')
  ) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

app.get(['/', '/index.html'], (_req, res) => {
  res.sendFile(path.join(rootDir, 'index.html'));
});

const PUBLIC_ROOT_FILES = [
  '/guide.html',
  '/bible.html',
  '/manifest.webmanifest',
  '/sw.js',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png'
];
for (const filePath of PUBLIC_ROOT_FILES) {
  app.get(filePath, (_req, res) => {
    res.sendFile(path.join(rootDir, filePath.slice(1)));
  });
}

app.get(['/admin', '/admin/'], (_req, res) => {
  res.sendFile(path.join(adminDir, 'index.html'));
});

app.use('/admin', express.static(adminDir, { dotfiles: 'ignore' }));

const PUBLIC_ROOT_DIRS = ['assets', 'auth', 'css', 'data', 'fonts', 'js', 'pages'];
for (const dir of PUBLIC_ROOT_DIRS) {
  app.use(`/${dir}`, express.static(path.join(rootDir, dir), { dotfiles: 'ignore' }));
}

app.get('*', (req, res) => {
  if (/\.(ts|tsx|js|mjs|cjs|json|lock|md|env|map|yml|yaml)$/i.test(req.path)) {
    res.status(404).type('text/plain').send('Not found');
    return;
  }
  if (req.path.startsWith('/admin')) {
    res.sendFile(path.join(adminDir, 'index.html'));
    return;
  }
  res.sendFile(path.join(rootDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Serving 365biblereading on http://0.0.0.0:${PORT}`);
});
