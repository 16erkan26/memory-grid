// Inline the favicon and give the single-file build a friendly name.
import { readFileSync, writeFileSync, rmSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
const out = 'dist-single/dev.html';
let html = readFileSync(out, 'utf8');
const svg = readFileSync('public/favicon.svg', 'utf8');
html = html.replace('href="./favicon.svg"', `href="data:image/svg+xml,${encodeURIComponent(svg)}"`);
rmSync(out);
// One self-contained game file, published in three places:
//  dist-single/MemoryGrid.html  (download / double-click)
//  index.html                   (GitHub Pages from the repository root)
//  docs/index.html              (GitHub Pages from /docs)
for (const f of ['dist-single/MemoryGrid.html', 'index.html', 'docs/index.html']) writeFileSync(f, html);
console.log('dist-single/MemoryGrid.html', (html.length / 1024).toFixed(0), 'KB');

// Installable-app files (manifest, service worker, icons) next to both published pages.
// The service worker cache is versioned per build so an update replaces the old copy.
const build = Date.now().toString(36);
for (const dir of ['.', 'docs']) {
  mkdirSync(`${dir}/icons`, { recursive: true });
  copyFileSync('public/manifest.webmanifest', `${dir}/manifest.webmanifest`);
  writeFileSync(`${dir}/sw.js`, readFileSync('public/sw.js', 'utf8').replace('__BUILD__', build));
  for (const f of readdirSync('public/icons')) copyFileSync(`public/icons/${f}`, `${dir}/icons/${f}`);
}
console.log('PWA files written to ./ and ./docs (build', build + ')');
