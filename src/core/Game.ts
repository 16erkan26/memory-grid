import { Container } from 'pixi.js';
import { AssetManager } from './AssetManager';
import { GameLoop } from './GameLoop';
import { Renderer } from './Renderer';
import { GridManager } from '../grid/GridManager';
import { TileAnimations } from '../grid/TileAnimations';
import { Lighting } from '../effects/Lighting';
import { Particles } from '../effects/Particles';

/** Root object: wires renderer, loop, assets and the grid together. */
export class Game {
  readonly renderer = new Renderer();
  readonly loop = new GameLoop();
  readonly assets = new AssetManager();
  grid!: GridManager;
  lighting!: Lighting;
  particles!: Particles;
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

    this.grid.onTileTap = (i) => {
      const t = this.grid.tiles[i];
      TileAnimations.open(t);
      setTimeout(() => TileAnimations.close(t), 500);
    };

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
