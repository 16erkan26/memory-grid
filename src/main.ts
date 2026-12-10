import './styles/main.css';
import { Game } from './core/Game';

const host = document.getElementById('stage-host')!;
const ui = document.getElementById('ui')!;
const boot = document.getElementById('boot');

fitViewport();
const game = new Game();

game
  .start(host, ui)
  .then(() => {
    // Splash artwork stays at least 3 s from page start (performance.now() counts from navigation).
    const wait = Math.max(0, 3000 - performance.now());
    window.setTimeout(() => {
      boot?.classList.add('done');
      window.setTimeout(() => boot?.remove(), 560);
      // Once the splash is gone, set up audio in the quiet moment before the first touch.
      window.setTimeout(() => game.audio.prepare(), 700);
    }, wait);
  })
  .catch((err: unknown) => {
    console.error(err);
    if (boot) {
      boot.classList.add('error');
      boot.textContent = document.documentElement.lang === 'en' ? 'WebGL is not available on this device / browser.' : 'Bu cihazda / tarayıcıda WebGL kullanılamıyor.';
    }
  });

if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;

/**
 * Offline play (service worker + manifest). The app shows no install banner of its own and
 * stops the browser from showing one. Only over http(s): a file opened directly has no origin.
 */
function setupPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => e.preventDefault());
  if (!/^https?:$/.test(location.protocol)) return;
  const link = (rel: string, href: string): void => {
    const l = document.createElement('link');
    l.rel = rel;
    l.href = href;
    document.head.appendChild(l);
  };
  link('manifest', './manifest.webmanifest');
  link('apple-touch-icon', './icons/apple-touch-icon.png');
  // The service worker is a separate file next to the page; not in the dev server.
  if ('serviceWorker' in navigator && !import.meta.env.DEV) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    });
  }
}
setupPwa();

/**
 * iOS home-screen apps can report a viewport shorter than the screen (a band stays empty at
 * the bottom). There the shell is sized to the screen itself; everywhere else CSS 100% is used.
 */
function fitViewport(): void {
  const nav = navigator as Navigator & { standalone?: boolean };
  const ios = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  if (!ios || !standalone) return;
  const apply = (): void => {
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    const full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    const h = `${Math.max(window.innerHeight, full)}px`;
    const root = document.documentElement.style;
    if (root.getPropertyValue('--app-h') === h) return;
    root.setProperty('--app-h', h);
    window.dispatchEvent(new Event('resize')); // let the renderer and pages re-measure
  };
  apply();
  const later = (): void => {
    requestAnimationFrame(apply);
    window.setTimeout(apply, 300);
  };
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
}
