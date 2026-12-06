import { Container } from 'pixi.js';
import { AssetManager } from './AssetManager';
import { GameLoop } from './GameLoop';
import { Renderer } from './Renderer';
import { GridManager } from '../grid/GridManager';
import { Lighting } from '../effects/Lighting';
import { Particles } from '../effects/Particles';
import { GameController } from '../game/GameController';

/** Root object: wires renderer, loop, assets and the grid together. */
export class Game {
  readonly renderer = new Renderer();
  readonly loop = new GameLoop();
  readonly assets = new AssetManager();
  grid!: GridManager;
  lighting!: Lighting;
  particles!: Particles;
  controller!: GameController;
  private host!: HTMLElement;
  private slot!: HTMLElement;

  async start(host: HTMLElement, slot: HTMLElement): Promise<void> {
    this.host = host;
    this.slot = slot;
    await this.renderer.init(host, 'auto');
    const stage = this.renderer.app.stage;
    const world = new Container();
    stage.addChild(world);
    this.lighting = new Lighting(world);
    this.grid = new GridManager(this.assets);
    world.addChild(this.grid.root);
    this.particles = new Particles(this.assets.getParticleTexture());
    world.addChild(this.particles.root);

    const log = (...a: unknown[]): void => console.info(...a);
    this.controller = new GameController(
      this.grid,
      {
        onPhase: (p) => log('phase', p),
        onRoundStart: (cfg) => log('round', cfg.level, cfg.count, cfg.show.toFixed(3)),
        onShowTile: () => {},
        onHideTile: () => {},
        onCorrect: (t, pts) => {
          const p = this.grid.tileScreenPos(t);
          this.particles.burst(p.x, p.y, 0x7ed6a0, 14, 160);
          log('correct', t, pts);
        },
        onWrong: (t, e) => {
          this.lighting.flash(0xf2766b, 1);
          log('wrong', t, 'expected', e);
        },
        onLevelComplete: (b) => {
          this.lighting.flash(0x7ed6a0, 0.8);
          log('levelComplete bonus', b);
        },
        onGameOver: (sum) => log('gameover', JSON.stringify(sum)),
      },
      () => this.loop.time,
    );

    new ResizeObserver(() => this.layout()).observe(host);
    this.layout();

    this.loop.add((dt, time) => {
      this.lighting.update(time);
      this.grid.update();
      this.particles.update(dt);
      this.renderer.render();
    });
    this.loop.start();
  }

  private layout(): void {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    this.renderer.resize(w, h);
    this.lighting.resize(w, h);
    const r = this.slot.getBoundingClientRect();
    const box = Math.min(r.width, r.height);
    this.grid.build(GridManager.cellFor(box), this.renderer.resolution);
    this.grid.place({ x: r.left, y: r.top, w: r.width, h: r.height });
    this.lighting.setFocus(r.left + r.width / 2, r.top + r.height / 2, box * 0.9);
  }
}
