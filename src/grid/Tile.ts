import { Container, Rectangle, Sprite } from 'pixi.js';
import type { TileTextures } from '../core/AssetManager';

/** Stage-1 prototype tile: a flat textured face with a hit area covering the whole cell. */
export class Tile extends Container {
  readonly index: number;
  private readonly face = new Sprite();
  onTap: ((t: Tile) => void) | null = null;

  constructor(index: number) {
    super();
    this.index = index;
    this.face.anchor.set(0.5);
    this.addChild(this.face);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerdown', () => this.onTap?.(this));
  }

  applyTextures(tex: TileTextures, cell: number, gap: number): void {
    this.face.texture = tex.face;
    const half = (cell + gap) / 2;
    this.hitArea = new Rectangle(-half, -half, half * 2, half * 2);
  }
}
