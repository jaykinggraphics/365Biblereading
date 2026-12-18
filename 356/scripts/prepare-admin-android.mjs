import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'android-admin-web');

const ROOT_FILES = [
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
];

const SHARED_CSS_FILES = [
  'css/daily-verse-poster.css',
  'css/christmas.css',
];

const SHARED_JS_FILES = [
  'js/route-persist.js',
  'js/verse-background.js',
  'js/features/daily-verse-poster.js',
  'js/christmas.js',
  'js/bible/floating-widget.js',
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const adminSrc = path.join(rootDir, 'admin');
const adminDest = path.join(outDir, 'admin');
if (fs.existsSync(adminSrc)) {
  fs.cpSync(adminSrc, adminDest, { recursive: true });
}

const adminOfflineSrc = path.join(rootDir, 'admin', 'offline.html');
if (fs.existsSync(adminOfflineSrc)) {
  fs.copyFileSync(adminOfflineSrc, path.join(outDir, 'offline.html'));
}

const rootRedirectHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="refresh" content="0; url=./admin/index.html" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Daily Word Admin</title>
    <script>window.location.replace('./admin/index.html');</script>
  </head>
  <body></body>
</html>
`;
fs.writeFileSync(path.join(outDir, 'index.html'), rootRedirectHtml, 'utf8');

for (const relPath of [...ROOT_FILES, ...SHARED_CSS_FILES, ...SHARED_JS_FILES]) {
  const src = path.join(rootDir, relPath);
  const dest = path.join(outDir, relPath);
  if (fs.existsSync(src)) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

console.log(`Prepared Daily Word Admin Android bundle in ${outDir}`);
