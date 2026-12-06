import { AssetManager } from './AssetManager';
import { GameLoop } from './GameLoop';
import { Renderer } from './Renderer';
import { GridManager } from '../grid/GridManager';

/** Root object: wires renderer, loop, assets and the grid together. */
export class Game {
  readonly renderer = new Renderer();
  readonly loop = new GameLoop();
  readonly assets = new AssetManager();
  grid!: GridManager;
  private host!: HTMLElement;
  private slot!: HTMLElement;

  async start(host: HTMLElement, slot: HTMLElement): Promise<void> {
    this.host = host;
    this.slot = slot;
    await this.renderer.init(host, 'auto');
    this.grid = new GridManager(this.assets);
    this.renderer.app.stage.addChild(this.grid.root);
    this.grid.onTileTap = (i) => console.info('tap', i);

    new ResizeObserver(() => this.layout()).observe(host);
    this.layout();

    this.loop.add(() => this.renderer.render());
    this.loop.start();
  }

  private layout(): void {
    this.renderer.resize(this.host.clientWidth, this.host.clientHeight);
    const r = this.slot.getBoundingClientRect();
    const box = Math.min(r.width, r.height);
    this.grid.build(GridManager.cellFor(box), this.renderer.resolution);
    this.grid.place({ x: r.left, y: r.top, w: r.width, h: r.height });
  }
}
