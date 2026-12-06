// Inline the favicon and give the single-file build a friendly name.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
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
