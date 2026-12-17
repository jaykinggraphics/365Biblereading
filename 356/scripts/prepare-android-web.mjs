import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'android-web');

const PUBLIC_FILES = [
  'index.html',
  'offline.html',
  'android-only.css',
  'android-only.js',
  'guide.html',
  'bible.html',
  'manifest.webmanifest',
  'sw.js',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png'
];

const PUBLIC_DIRS = [
  'assets',
  'auth',
  'css',
  'data',
  'fonts',
  'js',
  'pages'
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const file of PUBLIC_FILES) {
  const src = path.join(rootDir, file);
  const dest = path.join(outDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
  }
}

for (const dir of PUBLIC_DIRS) {
  const src = path.join(rootDir, dir);
  const dest = path.join(outDir, dir);
  if (fs.existsSync(src)) {
    fs.cpSync(src, dest, { recursive: true });
  }
}

await build({
  entryPoints: [path.join(rootDir, 'js/native-fcm-entry.js')],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2020',
  outfile: path.join(outDir, 'js/native-fcm.js')
});

console.log(`Prepared Android web bundle in ${outDir}, including native Firebase push support`);
