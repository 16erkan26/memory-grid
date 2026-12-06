import { GRID_SIZE } from '../grid/GridManager';

export interface LevelConfig {
  level: number;
  /** Tiles shown in this level. */
  count: number;
  /** How long each tile stays visibly open (seconds). */
  show: number;
  /** Pause between one tile closing and the next opening (seconds). */
  gap: number;
}

/**
 * Difficulty curve.
 * Level 1 shows 3 tiles, and every level adds one (capped at the 16 tiles of the board,
 * since a sequence never repeats a tile). Up to level 5 every tile is visible for exactly
 * 500 ms; after that the display time shortens gently, never below 300 ms.
 */
export class LevelManager {
  static readonly BASE_COUNT = 3;
  static readonly BASE_SHOW = 0.5;
  static readonly MIN_SHOW = 0.3;
  static readonly BASE_GAP = 0.24;
  static readonly MIN_GAP = 0.14;

  static config(level: number): LevelConfig {
    const lv = Math.max(1, Math.floor(level));
    const count = Math.min(GRID_SIZE, LevelManager.BASE_COUNT + lv - 1);
    const over = Math.max(0, lv - 5);
    const show = Math.max(LevelManager.MIN_SHOW, LevelManager.BASE_SHOW - over * 0.018);
    const gap = Math.max(LevelManager.MIN_GAP, LevelManager.BASE_GAP - over * 0.008);
    return { level: lv, count, show, gap };
  }
}
