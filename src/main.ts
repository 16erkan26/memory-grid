import './styles/main.css';
import { Game } from './core/Game';

const host = document.getElementById('stage-host')!;
const ui = document.getElementById('ui')!;
const boot = document.getElementById('boot');

const game = new Game();

const bootAt = performance.now();
game
  .start(host, ui)
  .then(() => {
    // Splash: the wordmark gets at least its settle (~0.5 s), never more than it needs.
    const wait = Math.max(0, 520 - (performance.now() - bootAt));
    window.setTimeout(() => {
      boot?.classList.add('done');
      window.setTimeout(() => boot?.remove(), 340);
    }, wait);
  })
  .catch((err: unknown) => {
    console.error(err);
    if (boot) {
      boot.classList.add('error');
      boot.textContent = document.documentElement.lang === 'en' ? 'WebGL is not available on this device / browser.' : 'Bu cihazda / tarayıcıda WebGL kullanılamıyor.';
    }
  });

/**
 * Desktop "visionOS" hover: the specular highlight of a glass surface follows the cursor
 * and the surface tilts up to 4° toward it. One rAF-throttled listener for the whole page.
 */
function setupGlassHover(): void {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const SEL = '.mode-card, .chapter-card, .btn-primary, .card, .hero, .sheet-panel, .result-card';
  let pending: PointerEvent | null = null;
  let last: HTMLElement | null = null;
  const apply = (): void => {
    const e = pending;
    pending = null;
    if (!e) return;
    const el = (e.target as Element | null)?.closest<HTMLElement>(SEL) ?? null;
    if (last && last !== el) {
      last.style.removeProperty('--mx');
      last.style.removeProperty('--my');
      last.style.removeProperty('--rx');
      last.style.removeProperty('--ry');
    }
    last = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    if (document.documentElement.classList.contains('reduce-motion')) return;
    // Only small surfaces tilt; big panels keep still (tilting text blocks reads as wobble).
    if (r.width < 420) {
      el.style.setProperty('--rx', `${((x - 0.5) * 8).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${((0.5 - y) * 8).toFixed(2)}deg`);
    }
  };
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      if (!pending) requestAnimationFrame(apply);
      pending = e;
    },
    { passive: true },
  );
}
setupGlassHover();

if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;

/**
 * Installable app (Chrome / Edge / Android "Install", iOS "Add to Home Screen") and
 * offline play. Only over http(s): a file opened by double-click has no origin to install.
 */
function setupPwa(): void {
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
