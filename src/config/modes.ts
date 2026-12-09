export type ModeId = 'classic' | 'reverse' | 'timed' | 'endless' | 'visual' | 'daily' | 'mirror' | 'color' | 'grow' | 'relax' | 'practice' | 'precision' | 'ghost' | 'deep' | 'zen';

export const MODE_ORDER: ModeId[] = ['classic', 'precision', 'ghost', 'zen', 'reverse', 'timed', 'endless', 'visual', 'daily', 'mirror', 'color', 'grow', 'deep', 'relax', 'practice'];

/** Board sizes (tiles per side) the game supports. */
export const MIN_GRID = 2;
export const MAX_GRID = 6;
export const GRID_SIZES = [2, 3, 4, 5, 6] as const;
export type GridSize = (typeof GRID_SIZES)[number];

/** Practice area: everything the player can choose. */
export interface PracticeConfig {
  size: GridSize;
  /** Tiles in the first round. */
  length: number;
  speed: 'slow' | 'normal' | 'fast';
  order: 'forward' | 'reverse' | 'mirror';
  /** Every cleared round adds one tile. */
  grow: boolean;
  /** Show the tiles the player misses most often more often. */
  focus: boolean;
}

export const defaultPractice = (): PracticeConfig => ({ size: 3, length: 3, speed: 'normal', order: 'forward', grow: true, focus: false });

/** Longest practice sequence for a board (tiles may repeat, never twice in a row). */
export const practiceMaxLength = (size: number): number => Math.min(16, Math.max(4, size * size));

/** The four colours of the Colour mode: blue / orange / pink / yellow (distinct for most colour-vision types). */
export const COLOR_SET = [0x4c8dff, 0xffa24c, 0xff5fa2, 0xffe15c] as const;
export const COLOR_KEYS = ['blue', 'orange', 'pink', 'yellow'] as const;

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
  /** Board size (tiles per side). */
  size: number;
  /** Colour mode: number of colours in play. */
  colors?: number;
}

export interface ModeDef {
  id: ModeId;
  /** Lives per run; 0 = unlimited (the run ends when the player stops it). */
  lives: number;
  /** A run can be left and continued later from the menu. */
  resumable: boolean;
  /**
   * forward: repeat in order · reverse: repeat backwards · set: any order (positions only)
   * mirror: repeat in order on the horizontally mirrored tiles · color: only the tiles of one colour, in order.
   */
  order: 'forward' | 'reverse' | 'set' | 'mirror' | 'color';
  /** fresh: new sequence every level · cumulative: previous sequence + one tile · seeded: date-based. */
  sequence: 'fresh' | 'cumulative' | 'seeded';
  /** Score multiplier for correct picks. */
  multiplier: number;
  /** Last level of a finite mode (the run is won after it), 0 = endless progression. */
  finalLevel: number;
  /** Tiles shown simultaneously instead of one after another. */
  simultaneous: boolean;
  /** Casual modes (Relax, Practice, Zen) never count towards global records. */
  casual?: boolean;
  /** Precision: seconds allowed for every single tap (the clock restarts after each correct tap). */
  tapLimit?: number;
  /** Ghost: the sequence is shown once; during recall the board dims and a mistake brings a new sequence. */
  ghost?: boolean;
  /** Zen: sequence length adapts to the player (+1 after a clear, −1 after a mistake). */
  adaptive?: boolean;
  /** Chapter needed to play this mode (0 = always open). */
  chapter?: number;
}

export const MODES: Record<ModeId, ModeDef> = {
  classic: { id: 'classic', lives: 3, resumable: true, order: 'forward', sequence: 'fresh', multiplier: 1, finalLevel: 0, simultaneous: false },
  reverse: { id: 'reverse', lives: 3, resumable: true, order: 'reverse', sequence: 'fresh', multiplier: 1.25, finalLevel: 0, simultaneous: false },
  timed: { id: 'timed', lives: 3, resumable: true, order: 'forward', sequence: 'fresh', multiplier: 1, finalLevel: 0, simultaneous: false },
  endless: { id: 'endless', lives: 1, resumable: false, order: 'forward', sequence: 'cumulative', multiplier: 1, finalLevel: 0, simultaneous: false },
  visual: { id: 'visual', lives: 3, resumable: true, order: 'set', sequence: 'fresh', multiplier: 1, finalLevel: 0, simultaneous: true },
  daily: { id: 'daily', lives: 3, resumable: false, order: 'forward', sequence: 'seeded', multiplier: 1, finalLevel: 6, simultaneous: false },
  mirror: { id: 'mirror', lives: 3, resumable: true, order: 'mirror', sequence: 'fresh', multiplier: 1.25, finalLevel: 0, simultaneous: false },
  color: { id: 'color', lives: 3, resumable: true, order: 'color', sequence: 'fresh', multiplier: 1.2, finalLevel: 0, simultaneous: false },
  grow: { id: 'grow', lives: 3, resumable: true, order: 'forward', sequence: 'fresh', multiplier: 1, finalLevel: 0, simultaneous: false },
  relax: { id: 'relax', lives: 0, resumable: false, order: 'forward', sequence: 'fresh', multiplier: 0.5, finalLevel: 0, simultaneous: false, casual: true },
  practice: { id: 'practice', lives: 0, resumable: false, order: 'forward', sequence: 'fresh', multiplier: 0.5, finalLevel: 0, simultaneous: false, casual: true },
  precision: { id: 'precision', lives: 3, resumable: true, order: 'forward', sequence: 'fresh', multiplier: 1.3, finalLevel: 0, simultaneous: false, tapLimit: 3 },
  ghost: { id: 'ghost', lives: 3, resumable: true, order: 'forward', sequence: 'fresh', multiplier: 1.3, finalLevel: 0, simultaneous: false, ghost: true },
  deep: { id: 'deep', lives: 3, resumable: true, order: 'reverse', sequence: 'fresh', multiplier: 1.6, finalLevel: 0, simultaneous: false, ghost: true, chapter: 4 },
  zen: { id: 'zen', lives: 0, resumable: false, order: 'forward', sequence: 'fresh', multiplier: 0.5, finalLevel: 0, simultaneous: false, casual: true, adaptive: true },
};

/**
 * Stage progression of Precision, Ghost and Deep Ghost:
 * rounds 1–3 on 2×2 (2→4 tiles), 4–6 on 3×3 (4→6), 7–9 on 4×4 (5→7), 10+ on 5×5 (+1 per round, max 12).
 */
export function stageStep(level: number): { size: number; count: number } {
  const lv = Math.max(1, Math.floor(level));
  if (lv <= 3) return { size: 2, count: 1 + lv };
  if (lv <= 6) return { size: 3, count: lv };
  if (lv <= 9) return { size: 4, count: lv - 2 };
  return { size: 5, count: Math.min(12, lv - 2) };
}

/** Zen: board size for an adaptive sequence length (6×6 only after the last chapter). */
export function zenSize(length: number, endgame: boolean): number {
  if (length <= 3) return 2;
  if (length <= 5) return 3;
  if (length <= 7) return 4;
  if (length <= 10 || !endgame) return 5;
  return 6;
}
export const ZEN_MIN = 2;
export const zenMax = (endgame: boolean): number => (endgame ? 14 : 12);

/** Grid Journey (grow): board size and tiles per level — 2×2 → 3×3 → 4×4 → 5×5 → 6×6. */
const GROW_TABLE: Array<[number, number]> = [
  [2, 2], [2, 3], [3, 3], [3, 4], [3, 5], [4, 5], [4, 6], [4, 7], [5, 7], [5, 8], [5, 9], [6, 9],
];
export function growStep(level: number): { size: number; count: number } {
  const lv = Math.max(1, Math.floor(level));
  if (lv <= GROW_TABLE.length) {
    const [size, count] = GROW_TABLE[lv - 1];
    return { size, count };
  }
  return { size: 6, count: Math.min(36, 9 + lv - GROW_TABLE.length) };
}
/** First Grid Journey level played on each board size. */
export const growLevelForSize = (size: number): number => GROW_TABLE.findIndex(([s]) => s === size) + 1 || GROW_TABLE.length;

export function isModeId(v: unknown): v is ModeId {
  return typeof v === 'string' && v in MODES;
}

/** The original difficulty curve: level 1 = 3 tiles, +1 per level, 500 ms per tile up to level 5. */
function classicCurve(level: number): { count: number; show: number; gap: number } {
  const lv = Math.max(1, Math.floor(level));
  const count = Math.min(16, 3 + lv - 1);
  const over = Math.max(0, lv - 5);
  const show = Math.max(0.3, 0.5 - over * 0.018);
  const gap = Math.max(0.14, 0.24 - over * 0.008);
  return { count, show, gap };
}

/** Difficulty for every mode. Classic, Reverse and Daily keep the original curve unchanged (4×4). */
export function levelConfig(mode: ModeId, level: number, practice: PracticeConfig = defaultPractice(), zen = { length: 3, endgame: false }): LevelConfig {
  const lv = Math.max(1, Math.floor(level));
  switch (mode) {
    case 'timed': {
      const c = classicCurve(lv);
      // Generous at first (≈0.9 s per tile + 1.5 s), tightening to 0.55 s per tile.
      const perTile = Math.max(0.55, 0.9 - 0.025 * (lv - 1));
      return { level: lv, ...c, timeLimit: Math.round((1.5 + c.count * perTile) * 10) / 10, size: 4 };
    }
    case 'endless': {
      // Cumulative sequence: level 1 = 3 tiles, every level adds one; playback speeds up gently.
      const count = 2 + lv;
      const show = Math.max(0.28, 0.5 - 0.01 * (lv - 1));
      const gap = Math.max(0.12, 0.24 - 0.006 * (lv - 1));
      return { level: lv, count, show, gap, timeLimit: 0, size: 4 };
    }
    case 'visual': {
      // Whole pattern flashes at once. Up to 12 tiles, then the display time shrinks.
      const count = Math.min(12, 2 + lv);
      const show = Math.max(0.7, 1 + 0.1 * count - 0.04 * (lv - 1));
      return { level: lv, count, show, gap: 0, timeLimit: 0, size: 4 };
    }
    case 'color': {
      // More tiles and more colours as levels go by; a little more time to read colours.
      const count = Math.min(12, 3 + lv);
      const colors = lv <= 3 ? 2 : lv <= 7 ? 3 : 4;
      const c = classicCurve(lv);
      return { level: lv, count, show: c.show + 0.08, gap: c.gap + 0.04, timeLimit: 0, size: 4, colors };
    }
    case 'grow': {
      const g = growStep(lv);
      const c = classicCurve(lv);
      return { level: lv, count: g.count, show: c.show, gap: c.gap, timeLimit: 0, size: g.size };
    }
    case 'precision':
    case 'ghost':
    case 'deep': {
      const g = stageStep(lv);
      const c = classicCurve(lv);
      // Ghost modes get a slightly longer look: the sequence is never shown again.
      const extra = mode === 'precision' ? 0 : 0.06;
      return { level: lv, count: g.count, show: c.show + extra, gap: c.gap, timeLimit: mode === 'precision' ? 3 : 0, size: g.size };
    }
    case 'zen': {
      const len = Math.max(ZEN_MIN, Math.min(zenMax(zen.endgame), Math.floor(zen.length)));
      // Calm, unhurried playback.
      return { level: lv, count: len, show: 0.62, gap: 0.3, timeLimit: 0, size: zenSize(len, zen.endgame) };
    }
    case 'practice': {
      const p = practice;
      const count = Math.min(practiceMaxLength(p.size), p.length + (p.grow ? lv - 1 : 0));
      const speed = p.speed === 'slow' ? [0.85, 0.38] : p.speed === 'fast' ? [0.34, 0.14] : [0.5, 0.24];
      return { level: lv, count, show: speed[0], gap: speed[1], timeLimit: 0, size: p.size };
    }
    default:
      return { level: lv, ...classicCurve(lv), timeLimit: 0, size: 4 };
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
