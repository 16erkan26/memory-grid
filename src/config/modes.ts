import { GRID_SIZE } from '../grid/GridManager';

export type ModeId = 'classic' | 'reverse' | 'timed' | 'endless' | 'visual' | 'daily';

export const MODE_ORDER: ModeId[] = ['classic', 'reverse', 'timed', 'endless', 'visual', 'daily'];

export interface LevelConfig {
  level: number;
  /** Tiles shown in this level. */
  count: number;
  /** How long each tile (or, in Visual mode, the whole pattern) stays visible (seconds). */
  show: number;
  /** Pause between one tile closing and the next opening (seconds). */
  gap: number;
  /** Input time limit in seconds (Timed mode), 0 = none. */
  timeLimit: number;
}

export interface ModeDef {
  id: ModeId;
  /** Lives per run. */
  lives: number;
  /** A run can be left and continued later from the menu. */
  resumable: boolean;
  /** forward: repeat in order · reverse: repeat backwards · set: any order (positions only). */
  order: 'forward' | 'reverse' | 'set';
  /** fresh: new sequence every level · cumulative: previous sequence + one tile · seeded: date-based. */
  sequence: 'fresh' | 'cumulative' | 'seeded';
  /** Score multiplier for correct picks. */
  multiplier: number;
  /** Last level of a finite mode (the run is won after it), 0 = endless progression. */
  finalLevel: number;
  /** Tiles shown simultaneously instead of one after another. */
  simultaneous: boolean;
}

export const MODES: Record<ModeId, ModeDef> = {
  classic: { id: 'classic', lives: 3, resumable: true, order: 'forward', sequence: 'fresh', multiplier: 1, finalLevel: 0, simultaneous: false },
  reverse: { id: 'reverse', lives: 3, resumable: true, order: 'reverse', sequence: 'fresh', multiplier: 1.25, finalLevel: 0, simultaneous: false },
  timed: { id: 'timed', lives: 3, resumable: true, order: 'forward', sequence: 'fresh', multiplier: 1, finalLevel: 0, simultaneous: false },
  endless: { id: 'endless', lives: 1, resumable: false, order: 'forward', sequence: 'cumulative', multiplier: 1, finalLevel: 0, simultaneous: false },
  visual: { id: 'visual', lives: 3, resumable: true, order: 'set', sequence: 'fresh', multiplier: 1, finalLevel: 0, simultaneous: true },
  daily: { id: 'daily', lives: 3, resumable: false, order: 'forward', sequence: 'seeded', multiplier: 1, finalLevel: 6, simultaneous: false },
};

export function isModeId(v: unknown): v is ModeId {
  return typeof v === 'string' && v in MODES;
}

/** The original difficulty curve: level 1 = 3 tiles, +1 per level, 500 ms per tile up to level 5. */
function classicCurve(level: number): { count: number; show: number; gap: number } {
  const lv = Math.max(1, Math.floor(level));
  const count = Math.min(GRID_SIZE, 3 + lv - 1);
  const over = Math.max(0, lv - 5);
  const show = Math.max(0.3, 0.5 - over * 0.018);
  const gap = Math.max(0.14, 0.24 - over * 0.008);
  return { count, show, gap };
}

/** Difficulty for every mode. Classic, Reverse and Daily keep the original curve unchanged. */
export function levelConfig(mode: ModeId, level: number): LevelConfig {
  const lv = Math.max(1, Math.floor(level));
  switch (mode) {
    case 'timed': {
      const c = classicCurve(lv);
      // Generous at first (≈0.9 s per tile + 1.5 s), tightening to 0.55 s per tile.
      const perTile = Math.max(0.55, 0.9 - 0.025 * (lv - 1));
      return { level: lv, ...c, timeLimit: Math.round((1.5 + c.count * perTile) * 10) / 10 };
    }
    case 'endless': {
      // Cumulative sequence: level 1 = 3 tiles, every level adds one; playback speeds up gently.
      const count = 2 + lv;
      const show = Math.max(0.28, 0.5 - 0.01 * (lv - 1));
      const gap = Math.max(0.12, 0.24 - 0.006 * (lv - 1));
      return { level: lv, count, show, gap, timeLimit: 0 };
    }
    case 'visual': {
      // Whole pattern flashes at once. Up to 12 tiles, then the display time shrinks.
      const count = Math.min(12, 2 + lv);
      const show = Math.max(0.7, 1 + 0.1 * count - 0.04 * (lv - 1));
      return { level: lv, count, show, gap: 0, timeLimit: 0 };
    }
    default:
      return { level: lv, ...classicCurve(lv), timeLimit: 0 };
  }
}

// ------------------------------------------------------------------------------------
// Dates and deterministic randomness (Daily Challenge)
// ------------------------------------------------------------------------------------

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDayKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(k: string, n: number): string {
  const d = parseDayKey(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Monday of the week containing the given day, as YYYY-MM-DD. */
export function weekKey(d: Date = new Date()): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - dow);
  return dayKey(x);
}

/** FNV-1a 32-bit hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32: small, fast, deterministic PRNG returning [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed of a daily challenge level: the same for everyone on the same calendar day. */
export function dailySeed(day: string, level: number): number {
  return hashString(`memory-grid/daily/${day}/${level}`);
}
