import { Container } from 'pixi.js';
import { gsap } from 'gsap';
import type { AssetManager } from '../core/AssetManager';
import { Tile, type TileLayers } from './Tile';
import { TileAnimations } from './TileAnimations';
import { BREATHE } from '../ui/motion';

/** Largest board (6×6); tiles beyond the current size stay hidden and inert. */
export const MAX_COLS = 6;
export const MAX_TILES = MAX_COLS * MAX_COLS;
/** Gap between tiles relative to tile size. */
const GAP_RATIO = 0.13;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Owns the tiles of an N×N board (2–6), their layout and the 2.5D "camera". The camera is a point in
 * grid-local space the viewer looks from; moving it shifts every tile's top face and
 * reveals different sides, which gives the board real parallax depth.
 */
export class GridManager {
  readonly root = new Container();
  /** Every tile object (MAX_TILES). Only the first `count` belong to the current board. */
  readonly all: Tile[] = [];
  /** Tiles of the current board, index = row * cols + col. */
  tiles: Tile[] = [];
  /** Tiles per side of the current board. */
  cols = 4;
  readonly layers: TileLayers;
  cell = 64;
  gap = 8;
  /** Camera position in normalised grid units (0,0 = centre). */
  readonly camera = { x: 0, y: 0 };
  private cameraDirty = true;
  private inputEnabled = true;
  onTileTap: ((index: number) => void) | null = null;
  /** Notified when input is enabled / disabled (accessibility layer). */
  onInputChange: ((enabled: boolean) => void) | null = null;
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
    for (let i = 0; i < MAX_TILES; i++) {
      const t = new Tile(i, this.layers);
      t.onTap = (tile) => {
        if (this.inputEnabled && tile.index < this.count) this.onTileTap?.(tile.index);
      };
      this.all.push(t);
    }
    this.applySize();
  }

  /** Number of tiles on the current board. */
  get count(): number {
    return this.cols * this.cols;
  }

  /**
   * Switch the board size. Returns true when it changed (the caller then rebuilds the
   * layout, because the cell size depends on the number of columns).
   */
  setSize(cols: number): boolean {
    const n = Math.max(2, Math.min(MAX_COLS, Math.round(cols)));
    if (n === this.cols) return false;
    this.cols = n;
    this.applySize();
    return true;
  }

  private applySize(): void {
    for (const t of this.all) {
      TileAnimations.reset(t);
      t.setEnabled(t.index < this.count);
    }
    this.tiles = this.all.slice(0, this.count);
    this.cameraDirty = true;
  }

  /** Logical size of the full grid at scale 1. */
  get extent(): number {
    return this.cell * this.cols + this.gap * (this.cols - 1);
  }

  /** Enables/disables pointer interaction on the tiles (hard lock: events are not even dispatched). */
  setInput(enabled: boolean): void {
    this.inputEnabled = enabled;
    this.layers.hit.interactiveChildren = enabled;
    for (const t of this.tiles) t.hit.cursor = enabled ? 'pointer' : 'default';
    this.onInputChange?.(enabled);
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
      const col = t.index % this.cols;
      const row = Math.floor(t.index / this.cols);
      t.home.x = origin + col * step;
      t.home.y = origin + row * step;
      t.applyTextures(tex, this.cell, this.gap);
    }
    this.cameraDirty = true;
  }

  /** Cell size that fits a square grid of `cols` tiles per side into the given box. */
  static cellFor(box: number, cols: number): number {
    return box / (cols + GAP_RATIO * (cols - 1));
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
      ease: BREATHE,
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
