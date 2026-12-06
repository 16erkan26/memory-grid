// Inline the favicon and give the single-file build a friendly name.
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
const out = 'dist-single/index.html';
let html = readFileSync(out, 'utf8');
const svg = readFileSync('public/favicon.svg', 'utf8');
html = html.replace('href="./favicon.svg"', `href="data:image/svg+xml,${encodeURIComponent(svg)}"`);
writeFileSync(out, html);
renameSync(out, 'dist-single/MemoryGrid.html');
console.log('dist-single/MemoryGrid.html', (html.length / 1024).toFixed(0), 'KB');
