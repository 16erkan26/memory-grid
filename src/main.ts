import './styles/main.css';
import { Game } from './core/Game';

const host = document.getElementById('stage-host')!;
const ui = document.getElementById('ui')!;
const boot = document.getElementById('boot');

const game = new Game();

game
  .start(host, ui)
  .then(() => {
    boot?.classList.add('done');
    window.setTimeout(() => boot?.remove(), 700);
  })
  .catch((err: unknown) => {
    console.error(err);
    if (boot) {
      boot.classList.add('error');
      boot.textContent = 'WebGL is not available on this device / browser.';
    }
  });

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
