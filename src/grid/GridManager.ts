import { Container } from 'pixi.js';
import type { AssetManager } from '../core/AssetManager';
import { Tile } from './Tile';

export const GRID_COLS = 4;
export const GRID_SIZE = GRID_COLS * GRID_COLS;
/** Gap between tiles relative to tile size. */
const GAP_RATIO = 0.16;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class GridManager {
  readonly root = new Container();
  readonly tiles: Tile[] = [];
  cell = 64;
  gap = 10;
  onTileTap: ((index: number) => void) | null = null;

  constructor(private readonly assets: AssetManager) {
    this.root.label = 'grid';
    for (let i = 0; i < GRID_SIZE; i++) {
      const t = new Tile(i);
      t.onTap = (tile) => this.onTileTap?.(tile.index);
      this.tiles.push(t);
      this.root.addChild(t);
    }
  }

  /** Logical size of the full grid at scale 1. */
  get extent(): number {
    return this.cell * GRID_COLS + this.gap * (GRID_COLS - 1);
  }

  /** Rebuild tile geometry/textures for a given cell size (CSS px). */
  build(cell: number, resolution: number): void {
    this.cell = Math.max(24, Math.round(cell));
    this.gap = Math.round(this.cell * GAP_RATIO);
    const tex = this.assets.getTileTextures(this.cell, resolution);
    const step = this.cell + this.gap;
    const origin = -(this.extent / 2) + this.cell / 2;
    for (const t of this.tiles) {
      const col = t.index % GRID_COLS;
      const row = Math.floor(t.index / GRID_COLS);
      t.position.set(origin + col * step, origin + row * step);
      t.applyTextures(tex, this.cell, this.gap);
    }
  }

  /** Cell size that fits a square grid into the given box. */
  static cellFor(box: number): number {
    return box / (GRID_COLS + GAP_RATIO * (GRID_COLS - 1));
  }

  /** Place the grid so that it fills `rect` (centered, uniform scale). */
  place(rect: Rect): void {
    const size = Math.min(rect.w, rect.h);
    this.root.position.set(rect.x + rect.w / 2, rect.y + rect.h / 2);
    this.root.scale.set(size / this.extent);
  }
}
