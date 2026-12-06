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
