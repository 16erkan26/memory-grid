// Inline the favicon and give the single-file build a friendly name.
import { readFileSync, writeFileSync, rmSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
const out = 'dist-single/dev.html';
let html = readFileSync(out, 'utf8');
const svg = readFileSync('public/favicon.svg', 'utf8');
html = html.replace('href="./favicon.svg"', `href="data:image/svg+xml,${encodeURIComponent(svg)}"`);
rmSync(out);

// Version header and title (Settings → About shows the same number).
const version = /APP_VERSION = '([^']+)'/.exec(readFileSync('src/config/version.ts', 'utf8'))[1];
const major = version.split('.')[0];
const header = `<!--
  ZİHİN OYUNLARI v${version}
  One self-contained, offline file: PixiJS 8 (WebGL 2), GSAP, procedural Web Audio, no network requests.

  Changelog vs. v1 (the original single-file build):
   - Liquid Glass Dark: six-layer glass material (backdrop blur + saturate, cursor-tracked specular,
     mask-gradient rim, inner + outer shadow, feTurbulence grain), palette tokens, 3 % background grain.
   - Motion language: settle / spring / breathe curves everywhere (CSS + GSAP), 40 px sheet rise
     (320 ms open / 220 ms close), rolling score digits, level-up bloom + board tilt, 80 ms
     chromatic-aberration pulse on mistakes, splash wordmark.
   - New mode: Zen (adaptive length, no fail; 2x2 -> 6x6).
   - Chapters: Signal, Echo, Refraction, Depth, Silence (0 / 30 / 80 / 160 / 300 cleared rounds):
     ambient light tint, one ambient sound layer each, glass medallion screen; all selectable.
   - v3: Precision / Ghost / Deep Ghost removed; every lock removed (all modes, boards, themes, sounds
     open from the start); new "Modlar" tab next to Home. Saves of removed modes are kept untouched.
   - v4: renamed ZIHIN OYUNLARI; animated 3 s splash artwork; board no longer slides down when a game
     starts; chapter cards selectable without gating; lighter glass (blur only on panels) for speed.
   - v5: home redesigned from the reference image (greeting + XP, daily summary, game-mode carousel,
     missions, quick links, floating 5-tab bar); no board on the home screen; training centre (Modlar tab)
     with categories and the practice area; chapters UI removed; quality levels Auto / High / Balanced /
     Performance; developer FPS panel only with ?dev; static screens render nothing per frame.
   - v6: cover-flow mode strip (centre card full size, neighbours shrink and turn as they slide),
     vertical page scroll works over the strip, frame loop sleeps on static screens, no SVG grain
     layers, auto quality steps down whenever frames fall below 80 % of the refresh rate.
   - v7: centre-focused 3D mode carousel (large mint-framed centre card with play button, side cards
     tucked behind and turned, far cards small and dim), snapping on untransformed slots, arrow keys and
     mouse drag; quick cards (Statistics, Badges, Local Records, Rewards) above today's missions.
   - v8: carousel rebuilt: opaque equal-height cards (no clipped or overlapping text), endless loop,
     outer edges recede; compact top so the carousel sits above the tab bar; install banner removed.
   - v9: carousel moved off native scrolling onto its own touch physics (finger-locked, spring settle,
     fading highlight); full-height shell for iPhone home-screen apps; livelier colours.
   - v10: lighter carousel frames (layers cached, unchanged values skipped, labels fade instead of
     toggling), choice saved just after the strip rests, audio graph built before the first touch.
   - v11: opaque status bar (iOS 26 home-screen apps ended short with black-translucent); sheets
     anchored again and ending above the tab bar, which stays usable and closes them.
   - v12: Android: Back closes an open menu sheet instead of leaving the app; system bar colour
     matches the background; layouts fit 320-399 px phones (header, summary, tab labels).
   - Audio: limiter after the bus compressor, master volume, 55 Hz ambient drone with chapter layers,
     noise + sub-thump mistake, whoosh on sheets; iOS best-effort haptic thump (no Vibration API there).
   - Accessibility: full keyboard play (arrows, Enter / Space, Esc), colour-blind assist marks,
     prefers-contrast, focus management in sheets. Settings: ambient tone, volume, assist, About.
   - Every v1 feature stays: 11 earlier modes, 2x2-6x6 boards, practice, stats, quests, badges, themes.

  Storage: localStorage key "memory-grid:save:v2" (schema 2). New fields are added with defaults
  (settings.music / volume / assist / chapter, profile.rounds / chapterSeen); rounds of older saves
  are seeded from recorded data only. The v1 key "memory-grid:save:v1" is migrated and never deleted.

  Performance notes: render-on-demand (about 30 Hz while static), batched tile layers, no per-frame
  DOM reads, auto quality step-down when frames are missed, full backdrop blur only on panels
  (repeated cards use the same layers without blur), particle pool, at most a few audio voices.
-->`;
html = html.replace(/^<!doctype html>/i, `<!doctype html>\n${header}`);
html = html.replace(/<title>[^<]*<\/title>/, `<title>Zihin Oyunları · v${major}</title>`);
// One self-contained game file, published in three places:
//  dist-single/MemoryGrid.html  (download / double-click)
//  index.html                   (GitHub Pages from the repository root)
//  docs/index.html              (GitHub Pages from /docs)
const named = `dist-single/MemoryGrid_v${major}.html`;
for (const f of [named, 'index.html', 'docs/index.html']) writeFileSync(f, html);
console.log(named, (html.length / 1024).toFixed(0), 'KB');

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
