import './styles/main.css';
import { Game } from './core/Game';

const game = new Game();
const host = document.getElementById('stage-host')!;
const ui = document.getElementById('ui')!;
ui.innerHTML = '<div class="screen"><div class="slot" id="slot"></div></div>';
game.start(host, document.getElementById('slot')!).then(() => {
  document.getElementById('boot')?.remove();
});
if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
