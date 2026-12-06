import { Container } from 'pixi.js';
import { gsap } from 'gsap';
import type { AssetManager } from '../core/AssetManager';
import { Tile, type TileLayers } from './Tile';
import { TileAnimations } from './TileAnimations';

export const GRID_COLS = 4;
export const GRID_SIZE = GRID_COLS * GRID_COLS;
/** Gap between tiles relative to tile size. */
const GAP_RATIO = 0.13;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Owns the 16 tiles, their layout and the 2.5D "camera". The camera is a point in
 * grid-local space the viewer looks from; moving it shifts every tile's top face and
 * reveals different sides, which gives the board real parallax depth.
 */
export class GridManager {
  readonly root = new Container();
  readonly tiles: Tile[] = [];
  readonly layers: TileLayers;
  cell = 64;
  gap = 8;
  /** Camera position in normalised grid units (0,0 = centre). */
  readonly camera = { x: 0, y: 0 };
  private cameraDirty = true;
  private inputEnabled = true;
  onTileTap: ((index: number) => void) | null = null;
  /** Placement tween state: x, y, size. */
  private readonly placement = { x: 0, y: 0, size: 100 };
  private placementTween: gsap.core.Tween | null = null;
  private placed = false;

  constructor(private readonly assets: AssetManager) {
    this.root.label = 'grid';
    const make = (label: string): Container => {
      const c = new Container();
      c.label = label;
      this.root.addChild(c);
      return c;
    };
    this.layers = {
      shadow: make('shadows'),
      halo: make('halos'),
      body: make('bodies'),
      glow: make('glows'),
      hit: make('hit'),
    };
    this.layers.hit.eventMode = 'static';
    for (let i = 0; i < GRID_SIZE; i++) {
      const t = new Tile(i, this.layers);
      t.onTap = (tile) => {
        if (this.inputEnabled) this.onTileTap?.(tile.index);
      };
      this.tiles.push(t);
    }
  }

  /** Logical size of the full grid at scale 1. */
  get extent(): number {
    return this.cell * GRID_COLS + this.gap * (GRID_COLS - 1);
  }

  /** Enables/disables pointer interaction on the tiles (hard lock: events are not even dispatched). */
  setInput(enabled: boolean): void {
    this.inputEnabled = enabled;
    this.layers.hit.interactiveChildren = enabled;
    for (const t of this.tiles) t.hit.cursor = enabled ? 'pointer' : 'default';
  }

  setCamera(x: number, y: number): void {
    if (x === this.camera.x && y === this.camera.y) return;
    this.camera.x = x;
    this.camera.y = y;
    this.cameraDirty = true;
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
      t.home.x = origin + col * step;
      t.home.y = origin + row * step;
      t.applyTextures(tex, this.cell, this.gap);
    }
    this.cameraDirty = true;
  }

  /** Cell size that fits a square grid into the given box. */
  static cellFor(box: number): number {
    return box / (GRID_COLS + GAP_RATIO * (GRID_COLS - 1));
  }

  /**
   * Place the grid so that it fills `rect` (centred, uniform scale).
   * With `duration` > 0 it glides there (used for menu ⇄ game transitions).
   */
  place(rect: Rect, duration = 0): void {
    const target = {
      x: rect.x + rect.w / 2,
      y: rect.y + rect.h / 2,
      size: Math.max(10, Math.min(rect.w, rect.h)),
    };
    this.placementTween?.kill();
    if (duration <= 0 || !this.placed) {
      Object.assign(this.placement, target);
      this.applyPlacement();
      this.placed = true;
      return;
    }
    this.placementTween = gsap.to(this.placement, {
      ...target,
      duration,
      ease: 'power3.inOut',
      onUpdate: () => this.applyPlacement(),
    });
  }

  private applyPlacement(): void {
    this.root.position.set(this.placement.x, this.placement.y);
    this.root.scale.set(this.placement.size / this.extent);
  }

  /** True while the board glides between layouts. */
  get isMoving(): boolean {
    return this.placementTween !== null && this.placementTween.isActive();
  }

  /** Per-frame: push dirty tile state into sprites. Returns true if anything visible changed. */
  update(): boolean {
    let changed = this.cameraDirty;
    if (this.cameraDirty) {
      this.cameraDirty = false;
      const half = this.extent / 2;
      for (const t of this.tiles) {
        t.view.x = t.home.x / half - this.camera.x;
        t.view.y = t.home.y / half - this.camera.y;
        t.dirty = true;
      }
    }
    for (let i = 0; i < this.tiles.length; i++) {
      const t = this.tiles[i];
      if (t.dirty) {
        changed = true;
        t.update();
      }
    }
    return changed || this.isMoving;
  }

  resetAll(): void {
    for (const t of this.tiles) TileAnimations.reset(t);
  }

  /** Centre of a tile in screen (stage) coordinates. */
  tileScreenPos(index: number): { x: number; y: number } {
    const t = this.tiles[index];
    const sc = this.root.scale.x;
    return { x: this.root.x + t.home.x * sc, y: this.root.y + t.home.y * sc };
  }

  get screenScale(): number {
    return this.root.scale.x;
  }
}
