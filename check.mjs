import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const htmlFiles = ['index.html', 'etudes.html', 'destinations.html', 'tourisme.html', 'espace-etudiant.html', 'contact.html', 'a-propos.html', 'app.html', 'admin.html', 'cgu.html', 'confidentialite.html', 'mentions-legales.html'];
const jsFiles = ['heva-extras.js', 'public-v71.js', 'public-v72.js', 'public-v74.js', 'public-v741.js', 'public-v744.js', 'hevae-motion.js', 'hv2.js', 'app.js', 'admin.js'];

const required = [
  'index.html', 'a-propos.html', 'app.html', 'admin.html',
  'styles.css', 'public-v72.css', 'public-v74.css', 'public-v741.css', 'public-v743.css', 'public-v744.css', 'hevae-design.css', 'hv2.css', 'app.css', 'app-theme.css', 'admin.css',
  'heva-extras.js', 'public-v71.js', 'public-v72.js', 'app.js', 'admin.js', 'supabase-config.js',
  'manifest.json', 'robots.txt', 'sitemap.xml', '_headers', 'Image/logo.JPG', 'Image/logo-hd.webp', 'Image/MMD.png', 'Image/heva-billets-mark.JPG'
];

let failures = 0;
function fail(message) { console.error(`✖ ${message}`); failures++; }
function pass(message) { console.log(`✔ ${message}`); }

for (const rel of required) {
  try { await fs.access(path.join(root, rel)); pass(`asset ${rel}`); }
  catch { fail(`missing asset ${rel}`); }
}

for (const rel of jsFiles) {
  const result = await import('node:child_process').then(({ execFileSync }) => {
    try { execFileSync(process.execPath, ['--check', path.join(root, rel)], { stdio: 'pipe' }); return true; }
    catch { return false; }
  });
  if (result) pass(`syntax ${rel}`); else fail(`syntax ${rel}`);
}

for (const rel of htmlFiles) {
  const html = await fs.readFile(path.join(root, rel), 'utf8');
  const srcs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m => m[1]);
  for (const ref of srcs) {
    if (!ref || /^(https?:|mailto:|tel:|#|data:|javascript:)/i.test(ref)) continue;
    const clean = ref.split('?')[0].split('#')[0];
    if (!clean) continue;
    try { await fs.access(path.join(root, clean)); }
    catch { fail(`${rel} references missing local asset: ${clean}`); }
  }
}

for (const rel of htmlFiles) {
  const html = await fs.readFile(path.join(root, rel), 'utf8');
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m => m[1]);
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  for (const [id, count] of counts) if (count > 1) fail(`${rel} duplicate id #${id}`);
}

const runtime = await fs.readFile(path.join(root, 'supabase-config.js'), 'utf8');
const keyLine = runtime.match(/publishableKey\s*:\s*"([^"]+)"/i)?.[1] || '';
if (/^sb_secret_/i.test(keyLine) || /service_role/i.test(keyLine) || /-----BEGIN PRIVATE KEY-----/i.test(keyLine)) fail('secret key material detected in public Supabase config');
else if (/^sb_publishable_/i.test(keyLine)) pass('Supabase publishable key detected; no server secret detected');
else fail('Supabase publishable key is missing or has an unexpected format');

if (failures) {
  console.error(`\nHEVAE checks failed: ${failures}`);
  process.exit(1);
}
console.log('\nHEVAE checks passed.');
