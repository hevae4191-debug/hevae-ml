import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');

const files = [
  'index.html',
  'etudes-russie.html',
  'voyage-tourisme.html',
  'a-propos.html',
  'contact.html',
  'app.html',
  'admin.html',
  'cgu.html',
  'confidentialite.html',
  'mentions-legales.html',
  'styles.css',
  'public-v71.css',
  'public-v72.css',
  'public-v74.css',
  'public-v741.css',
  'public-v743.css',
  'public-v744.css',
  'site-public-v2.css',
  'site-public-v2.js',
  'site-public-v26.css',
  'site-public-v26.js',
  'app.css',
  'app-theme.css',
  'admin.css',
  'heva-extras.js',
  'public-v71.js',
  'public-v72.js',
  'public-v74.js',
  'public-v741.js',
  'public-v744.js',
  'app.js',
  'admin.js',
  'supabase-config.js',
  'manifest.json',
  'robots.txt',
  'sitemap.xml',
  '_headers',
  'VERSION'
];

await fs.rm(dist, { recursive: true, force: true });
await fs.mkdir(dist, { recursive: true });

for (const rel of files) {
  await fs.copyFile(path.join(root, rel), path.join(dist, rel));
}

for (const dir of ['Image', 'supabase-emails']) {
  await fs.cp(path.join(root, dir), path.join(dist, dir), { recursive: true });
}

console.log('HEVAE public build complete -> ' + path.relative(root, dist));