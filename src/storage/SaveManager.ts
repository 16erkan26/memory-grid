import { MAX_LIVES, type RunSummary, type SavedRun } from '../game/GameState';
import type { Quality } from '../core/Renderer';
import { dayKey, defaultPractice, GRID_SIZES, isModeId, MODE_ORDER, MODES, practiceMaxLength, type GridSize, type ModeId, type PracticeConfig } from '../config/modes';
import { isThemeId, type ThemeId } from '../config/themes';
import { chapterFor } from '../config/chapters';
import type { SoundPack } from '../audio/AudioManager';

export type Lang = 'tr' | 'en';
export type Finish = 'glass' | 'solid';
export type Effect = 'glow' | 'pulse' | 'minimal';
export type Intensity = 'high' | 'normal' | 'low';
export type TextSize = 'normal' | 'large';

/** Per-board tile statistics: how often each tile was shown and how often it was missed. */
export interface TileStats {
  shown: number[];
  missed: number[];
}

/** All-time totals across every mode (the v1 fields keep their meaning). */
export interface Stats {
  bestScore: number;
  highestLevel: number;
  lastLevel: number;
  totalScore: number;
  gamesPlayed: number;
  correctTotal: number;
  wrongTotal: number;
  longestStreak: number;
  playTimeSec: number;
  reactionSumMs: number;
  reactionCount: number;
  bestDayStreak: number;
}

/** Per-mode totals: scores of different modes are never mixed. */
export interface ModeStats {
  best: number;
  highestLevel: number;
  lastLevel: number;
  lastScore: number;
  games: number;
  wins: number;
  correct: number;
  wrong: number;
  playTimeSec: number;
  reactionSumMs: number;
  reactionCount: number;
  lastPlayed: number;
  /** Levels cleared in this mode, all games together. */
  levels: number;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  quality: Quality;
  showFps: boolean;
  lang: Lang;
  theme: ThemeId;
  finish: Finish;
  effect: Effect;
  intensity: Intensity;
  reduceMotion: boolean;
  soundPack: SoundPack;
  /** Mode selected on the home screen. */
  mode: ModeId;
  /** After a mistake, the sequence is shown again more slowly. */
  slowReplay: boolean;
  textSize: TextSize;
  practice: PracticeConfig;
  /** The "install the app" card on the home screen was dismissed. */
  installHidden: boolean;
  /** Quiet ambient drone during play. */
  music: boolean;
  /** Master volume 0…1. */
  volume: number;
  /** Colour-blind assist: marks and shapes on lit tiles. */
  assist: boolean;
  /** Chapter whose light is shown (0 = the latest unlocked one). */
  chapter: number;
}

/** One finished game (compact keys keep the history small in localStorage). */
export interface GameRecord {
  /** End time (ms since epoch). */
  t: number;
  m: ModeId;
  s: number;
  l: number;
  lc: number;
  c: number;
  w: number;
  d: number;
  rs: number;
  rc: number;
  f: number;
  /** Longest streak of correct picks in the game. */
  bs: number;
  win: boolean;
}

/** Activity of one calendar day. */
export interface DayActivity {
  g: number;
  c: number;
  w: number;
  s: number;
  t: number;
  /** Highest level reached that day. */
  l: number;
  /** Levels cleared that day. */
  lc: number;
}

export interface DailyResult {
  best: number;
  done: boolean;
  plays: number;
}

export interface QuestState {
  id: string;
  p: number;
  done: boolean;
  /** Distinct values counted by "play N different modes" / "play on N days". */
  x?: string[];
}

export interface Quests {
  day: string;
  daily: QuestState[];
  week: string;
  weekly: QuestState[];
  completed: number;
}

export interface InboxItem {
  id: string;
  k: 'badge' | 'quest' | 'level' | 'unlock';
  ref: string;
  t: number;
  seen: boolean;
  xp?: number;
}

export interface Profile {
  name: string;
  xp: number;
  /** Cumulative cleared rounds (levels completed in any mode): drives chapters. */
  rounds: number;
  /** Highest chapter whose unlock has been celebrated. */
  chapterSeen: number;
}

interface SaveData {
  version: 2;
  createdAt: number;
  stats: Stats;
  modes: Record<ModeId, ModeStats>;
  settings: Settings;
  /** Unfinished runs of resumable modes (continue from the menu). */
  runs: Partial<Record<ModeId, SavedRun>>;
  history: GameRecord[];
  activity: Record<string, DayActivity>;
  daily: Record<string, DailyResult>;
  profile: Profile;
  badges: Record<string, number>;
  quests: Quests;
  inbox: InboxItem[];
  /** Tile statistics per board size ("2" … "6"). */
  tiles: Record<string, TileStats>;
  /**
   * Data of modes that no longer exist (e.g. removed in a later version), carried over
   * untouched so an update never deletes anything the player earned.
   */
  legacy?: { modes: Record<string, unknown>; runs: Record<string, unknown>; history: unknown[] };
}

export interface RecordResult {
  newBestScore: boolean;
  newHighestLevel: boolean;
  newLongestStreak: boolean;
  /** Best score of this mode before the run (for "record breaker"). */
  previousBest: number;
}

const KEY_V1 = 'memory-grid:save:v1';
const KEY = 'memory-grid:save:v2';
const HISTORY_MAX = 400;
const DAYS_MAX = 400;
const INBOX_MAX = 60;

export const defaultStats = (): Stats => ({
  bestScore: 0,
  highestLevel: 0,
  lastLevel: 0,
  totalScore: 0,
  gamesPlayed: 0,
  correctTotal: 0,
  wrongTotal: 0,
  longestStreak: 0,
  playTimeSec: 0,
  reactionSumMs: 0,
  reactionCount: 0,
  bestDayStreak: 0,
});

export const defaultModeStats = (): ModeStats => ({
  best: 0,
  highestLevel: 0,
  lastLevel: 0,
  lastScore: 0,
  games: 0,
  wins: 0,
  correct: 0,
  wrong: 0,
  playTimeSec: 0,
  reactionSumMs: 0,
  reactionCount: 0,
  lastPlayed: 0,
  levels: 0,
});

const prefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const defaultSettings = (): Settings => ({
  sound: true,
  haptics: true,
  quality: 'auto',
  showFps: false,
  lang: (navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en',
  theme: 'obsidian',
  finish: 'glass',
  effect: 'glow',
  intensity: 'normal',
  reduceMotion: prefersReducedMotion(),
  soundPack: 'soft',
  mode: 'classic',
  slowReplay: true,
  textSize: 'normal',
  practice: defaultPractice(),
  installHidden: false,
  music: true,
  volume: 0.8,
  assist: false,
  chapter: 0,
});

/**
 * Profile. Saves from before chapters have no round counter: it is seeded from real
 * recorded data only (levels cleared per mode, or per day when that is larger), and the
 * chapter reached that way counts as already celebrated, so no unlock screen pops up.
 */
function parseProfile(p: Record<string, unknown>, modes: Record<ModeId, ModeStats>, activity: Record<string, DayActivity>): Profile {
  const has = typeof p.rounds === 'number' && Number.isFinite(p.rounds);
  let rounds = Math.max(0, Math.floor(num(p.rounds)));
  if (!has) {
    const byMode = MODE_ORDER.reduce((a, m) => a + (modes[m]?.levels ?? 0), 0);
    const byDay = Object.values(activity).reduce((a, d) => a + d.lc, 0);
    rounds = Math.max(byMode, byDay);
  }
  const seen = has ? Math.max(1, Math.min(5, Math.floor(num(p.chapterSeen, 1)))) : chapterFor(rounds);
  return { name: str(p.name, '', 18), xp: num(p.xp), rounds, chapterSeen: seen };
}

function parsePractice(v: unknown): PracticeConfig {
  const p = obj(v);
  const d = defaultPractice();
  const size = (GRID_SIZES as readonly number[]).includes(p.size as number) ? (p.size as GridSize) : d.size;
  return {
    size,
    length: Math.max(2, Math.min(practiceMaxLength(size), Math.floor(num(p.length, d.length)) || d.length)),
    speed: oneOf(p.speed, ['slow', 'normal', 'fast'] as const, d.speed),
    order: oneOf(p.order, ['forward', 'reverse', 'mirror'] as const, d.order),
    grow: bool(p.grow, d.grow),
    focus: bool(p.focus, d.focus),
  };
}

function parseTiles(v: unknown): Record<string, TileStats> {
  const out: Record<string, TileStats> = {};
  for (const size of GRID_SIZES) {
    const t = obj(obj(v)[String(size)]);
    const n = size * size;
    const arr = (a: unknown): number[] => Array.from({ length: n }, (_, i) => (Array.isArray(a) ? num(a[i]) : 0));
    if (Array.isArray(t.shown)) out[String(size)] = { shown: arr(t.shown), missed: arr(t.missed) };
  }
  return out;
}

// ---- validation helpers: every value read from storage is checked -------------------
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d: string, max = 40): string => (typeof v === 'string' ? v.slice(0, max) : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const isDay = (k: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(k);

function parseStats(v: unknown): Stats {
  const s = obj(v);
  const d = defaultStats();
  const out = {} as Stats;
  for (const k of Object.keys(d) as Array<keyof Stats>) out[k] = num(s[k], d[k]);
  return out;
}

function parseModeStats(v: unknown): ModeStats {
  const s = obj(v);
  const d = defaultModeStats();
  const out = {} as ModeStats;
  for (const k of Object.keys(d) as Array<keyof ModeStats>) out[k] = num(s[k], d[k]);
  return out;
}

function parseRun(v: unknown, fallbackMode: ModeId): SavedRun | null {
  const r = obj(v);
  const mode = isModeId(r.mode) ? r.mode : fallbackMode;
  if (!MODES[mode].resumable) return null;
  const level = num(r.level, 0);
  const lives = num(r.lives, 0);
  if (level < 1 || lives < 1 || lives > Math.max(MAX_LIVES, MODES[mode].lives)) return null;
  return {
    mode,
    level: Math.floor(level),
    lives: Math.floor(lives),
    score: num(r.score),
    correct: num(r.correct),
    wrong: num(r.wrong),
    streak: num(r.streak),
    bestStreak: num(r.bestStreak),
    levelsCleared: num(r.levelsCleared),
    durationSec: num(r.durationSec),
    reactionSumMs: num(r.reactionSumMs),
    reactionCount: num(r.reactionCount),
    bestFlawless: num(r.bestFlawless),
  };
}

function parseRecord(v: unknown): GameRecord | null {
  const r = obj(v);
  if (!isModeId(r.m) || !num(r.t)) return null;
  return {
    t: num(r.t),
    m: r.m,
    s: num(r.s),
    l: num(r.l),
    lc: num(r.lc),
    c: num(r.c),
    w: num(r.w),
    d: num(r.d),
    rs: num(r.rs),
    rc: num(r.rc),
    f: num(r.f),
    bs: num(r.bs),
    win: bool(r.win, false),
  };
}

function parseQuestList(v: unknown): QuestState[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((q) => {
      const o = obj(q);
      if (typeof o.id !== 'string') return null;
      const x = Array.isArray(o.x) ? o.x.filter((e): e is string => typeof e === 'string').slice(0, 14) : undefined;
      return { id: o.id, p: num(o.p), done: bool(o.done, false), ...(x ? { x } : {}) };
    })
    .filter((q): q is QuestState => q !== null)
    .slice(0, 6);
}

/** Keep only the newest `max` day entries of a day-keyed map. */
function trimDays<T>(map: Record<string, T>, max: number): Record<string, T> {
  const keys = Object.keys(map).sort();
  if (keys.length <= max) return map;
  const out: Record<string, T> = {};
  for (const k of keys.slice(-max)) out[k] = map[k];
  return out;
}

/**
 * Persistent storage on localStorage (schema v2).
 *
 * - Every value read is validated field by field, so a corrupted or hand-edited save can
 *   never crash the game.
 * - A v1 save is migrated on first start: its statistics, settings and unfinished run
 *   carry over (all v1 games were Classic games). The v1 entry itself is left untouched.
 * - When storage is unavailable (some private-browsing modes) the game keeps working in
 *   memory and the settings screen says so.
 */
export class SaveManager {
  private data: SaveData;
  private available = true;
  private listeners: Array<() => void> = [];
  /** True when this start migrated a v1 save. */
  readonly migratedFromV1: boolean;

  constructor() {
    const { data, migrated } = this.load();
    this.data = data;
    this.migratedFromV1 = migrated;
    if (migrated) this.persist();
  }

  // ---- read access ------------------------------------------------------------------
  get stats(): Readonly<Stats> {
    return this.data.stats;
  }
  get settings(): Readonly<Settings> {
    return this.data.settings;
  }
  modeStats(m: ModeId): Readonly<ModeStats> {
    return this.data.modes[m];
  }
  get history(): readonly GameRecord[] {
    return this.data.history;
  }
  get activity(): Readonly<Record<string, DayActivity>> {
    return this.data.activity;
  }
  get daily(): Readonly<Record<string, DailyResult>> {
    return this.data.daily;
  }
  get profile(): Readonly<Profile> {
    return this.data.profile;
  }

  /** Remember that a chapter unlock was shown. */
  markChapterSeen(id: number): void {
    if (id <= this.data.profile.chapterSeen) return;
    this.data.profile.chapterSeen = id;
    this.persist();
  }
  get badges(): Readonly<Record<string, number>> {
    return this.data.badges;
  }
  get quests(): Quests {
    return this.data.quests;
  }
  get inbox(): readonly InboxItem[] {
    return this.data.inbox;
  }
  tileStats(size: number): Readonly<TileStats> | null {
    return this.data.tiles[String(size)] ?? null;
  }
  /** Sizes with tile statistics, smallest first. */
  get tileSizes(): number[] {
    return Object.keys(this.data.tiles)
      .map(Number)
      .filter((n) => (this.data.tiles[String(n)]?.shown.some((v) => v > 0) ?? false))
      .sort((a, b) => a - b);
  }
  /** Count shown tiles / a missed tile. Kept in memory; saved with the next write. */
  noteTiles(size: number, shown: readonly number[], missed = -1): void {
    const n = size * size;
    const t = (this.data.tiles[String(size)] ??= { shown: new Array(n).fill(0), missed: new Array(n).fill(0) });
    for (const k of shown) if (k >= 0 && k < n) t.shown[k] += 1;
    if (missed >= 0 && missed < n) t.missed[missed] += 1;
  }
  get createdAt(): number {
    return this.data.createdAt;
  }
  get storageAvailable(): boolean {
    return this.available;
  }

  /** The unfinished run of a mode, if any. */
  run(m: ModeId): Readonly<SavedRun> | null {
    return this.data.runs[m] ?? null;
  }

  // ---- runs -------------------------------------------------------------------------
  saveRun(run: SavedRun): void {
    if (!MODES[run.mode].resumable) return;
    this.data.runs[run.mode] = { ...run };
    this.persist();
  }

  clearRun(m: ModeId): void {
    if (!this.data.runs[m]) return;
    delete this.data.runs[m];
    this.persist();
    this.emit();
  }

  // ---- mutation helpers used by the progression system ------------------------------
  addXp(n: number): void {
    this.data.profile.xp = Math.max(0, Math.round(this.data.profile.xp + n));
  }

  setName(name: string): void {
    const clean = name.replace(/\s+/g, ' ').trim().slice(0, 18);
    this.data.profile.name = clean;
    this.persist();
    this.emit();
  }

  unlockBadge(id: string, at = Date.now()): boolean {
    if (this.data.badges[id]) return false;
    this.data.badges[id] = at;
    return true;
  }

  pushInbox(item: Omit<InboxItem, 'id' | 't' | 'seen'>, seen = false): void {
    const t = Date.now();
    this.data.inbox.unshift({ ...item, id: `${item.k}:${item.ref}:${t}`, t, seen });
    if (this.data.inbox.length > INBOX_MAX) this.data.inbox.length = INBOX_MAX;
  }

  markInboxSeen(): void {
    let changed = false;
    for (const i of this.data.inbox) if (!i.seen) (i.seen = true), (changed = true);
    if (changed) {
      this.persist();
      this.emit();
    }
  }

  setBestDayStreak(n: number): void {
    if (n > this.data.stats.bestDayStreak) this.data.stats.bestDayStreak = n;
  }

  /** Write pending changes and notify listeners. */
  commit(): void {
    this.persist();
    this.emit();
  }

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  // ---- loading & migration ----------------------------------------------------------
  private readRaw(key: string): unknown {
    try {
      const txt = localStorage.getItem(key);
      return txt ? JSON.parse(txt) : null;
    } catch {
      this.available = this.probe();
      return null;
    }
  }

  private load(): { data: SaveData; migrated: boolean } {
    const v2 = this.readRaw(KEY);
    if (v2) return { data: this.parse(v2), migrated: false };
    const v1 = this.readRaw(KEY_V1);
    if (v1) return { data: this.migrateV1(v1), migrated: true };
    return { data: this.parse({}), migrated: false };
  }

  /** v1 → v2: the v1 save only knew Classic games, so its totals seed the Classic mode stats. */
  private migrateV1(raw: unknown): SaveData {
    const r = obj(raw);
    const data = this.parse({ stats: r.stats, settings: r.settings });
    const s = data.stats;
    const c = data.modes.classic;
    c.best = s.bestScore;
    c.highestLevel = s.highestLevel;
    c.lastLevel = s.lastLevel;
    c.games = s.gamesPlayed;
    c.correct = s.correctTotal;
    c.wrong = s.wrongTotal;
    c.playTimeSec = s.playTimeSec;
    const run = parseRun(r.run, 'classic');
    if (run) data.runs.classic = run;
    // Experience for the games already played: the same rates the game uses today
    // (10 per finished game + 1 per correct pick). No badges or history are invented.
    data.profile.xp = s.gamesPlayed * 10 + s.correctTotal;
    return data;
  }

  private parse(raw: unknown): SaveData {
    const r = obj(raw);
    const st = obj(r.settings);
    const ds = defaultSettings();
    const modesRaw = obj(r.modes);
    const modes = {} as Record<ModeId, ModeStats>;
    for (const m of MODE_ORDER) modes[m] = parseModeStats(modesRaw[m]);

    const runs: Partial<Record<ModeId, SavedRun>> = {};
    const runsRaw = obj(r.runs);
    for (const m of MODE_ORDER) {
      const run = runsRaw[m] ? parseRun(runsRaw[m], m) : null;
      if (run && run.mode === m) runs[m] = run;
    }

    const history = Array.isArray(r.history)
      ? r.history.map(parseRecord).filter((x): x is GameRecord => x !== null).slice(-HISTORY_MAX)
      : [];

    // Anything that belongs to a mode this version does not have is kept as it was.
    const old = obj(r.legacy);
    const legacy = { modes: { ...obj(old.modes) }, runs: { ...obj(old.runs) }, history: Array.isArray(old.history) ? [...old.history] : [] };
    for (const [k, v] of Object.entries(modesRaw)) if (!isModeId(k)) legacy.modes[k] = v;
    for (const [k, v] of Object.entries(runsRaw)) if (!isModeId(k)) legacy.runs[k] = v;
    if (Array.isArray(r.history)) for (const e of r.history) if (!isModeId(obj(e).m)) legacy.history.push(e);
    legacy.history = legacy.history.slice(-HISTORY_MAX);

    const activity: Record<string, DayActivity> = {};
    for (const [k, v] of Object.entries(obj(r.activity))) {
      if (!isDay(k)) continue;
      const a = obj(v);
      activity[k] = { g: num(a.g), c: num(a.c), w: num(a.w), s: num(a.s), t: num(a.t), l: num(a.l), lc: num(a.lc) };
    }
    const daily: Record<string, DailyResult> = {};
    for (const [k, v] of Object.entries(obj(r.daily))) {
      if (!isDay(k)) continue;
      const a = obj(v);
      daily[k] = { best: num(a.best), done: bool(a.done, false), plays: num(a.plays) };
    }
    const badges: Record<string, number> = {};
    for (const [k, v] of Object.entries(obj(r.badges))) if (num(v)) badges[k] = num(v);

    const q = obj(r.quests);
    const inbox: InboxItem[] = Array.isArray(r.inbox)
      ? r.inbox
          .map((v) => {
            const o = obj(v);
            const k = oneOf(o.k, ['badge', 'quest', 'level', 'unlock'] as const, 'badge');
            if (typeof o.ref !== 'string') return null;
            return { id: str(o.id, `${k}:${o.ref}`, 80), k, ref: o.ref.slice(0, 40), t: num(o.t), seen: bool(o.seen, true), ...(num(o.xp) ? { xp: num(o.xp) } : {}) };
          })
          .filter((x): x is InboxItem => x !== null)
          .slice(0, INBOX_MAX)
      : [];
    const p = obj(r.profile);

    return {
      version: 2,
      createdAt: num(r.createdAt) || Date.now(),
      stats: parseStats(r.stats),
      modes,
      settings: {
        sound: bool(st.sound, ds.sound),
        haptics: bool(st.haptics, ds.haptics),
        quality: oneOf(st.quality, ['auto', 'high', 'low'] as const, ds.quality),
        showFps: bool(st.showFps, ds.showFps),
        lang: oneOf(st.lang, ['tr', 'en'] as const, ds.lang),
        theme: isThemeId(st.theme) ? st.theme : ds.theme,
        finish: oneOf(st.finish, ['glass', 'solid'] as const, ds.finish),
        effect: oneOf(st.effect, ['glow', 'pulse', 'minimal'] as const, ds.effect),
        intensity: oneOf(st.intensity, ['high', 'normal', 'low'] as const, ds.intensity),
        reduceMotion: bool(st.reduceMotion, ds.reduceMotion),
        soundPack: oneOf(st.soundPack, ['soft', 'glass', 'wood', 'piano', 'crystal'] as const, ds.soundPack),
        mode: isModeId(st.mode) ? st.mode : ds.mode,
        slowReplay: bool(st.slowReplay, ds.slowReplay),
        textSize: oneOf(st.textSize, ['normal', 'large'] as const, ds.textSize),
        practice: parsePractice(st.practice),
        installHidden: bool(st.installHidden, ds.installHidden),
        music: bool(st.music, ds.music),
        volume: Math.max(0, Math.min(1, typeof st.volume === 'number' && Number.isFinite(st.volume) ? st.volume : ds.volume)),
        assist: bool(st.assist, ds.assist),
        chapter: Math.max(0, Math.min(5, Math.floor(num(st.chapter)))),
      },
      runs,
      history,
      activity: trimDays(activity, DAYS_MAX),
      daily: trimDays(daily, DAYS_MAX),
      profile: parseProfile(p, modes, activity),
      badges,
      quests: {
        day: typeof q.day === 'string' && isDay(q.day) ? q.day : '',
        daily: parseQuestList(q.daily),
        week: typeof q.week === 'string' && isDay(q.week) ? q.week : '',
        weekly: parseQuestList(q.weekly),
        completed: num(q.completed),
      },
      inbox,
      tiles: parseTiles(r.tiles),
      ...(Object.keys(legacy.modes).length || Object.keys(legacy.runs).length || legacy.history.length ? { legacy } : {}),
    };
  }

  private probe(): boolean {
    try {
      const k = `${KEY}:probe`;
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  }

  private persist(): void {
    if (!this.available) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Quota: drop the oldest half of the history once and retry before giving up.
      try {
        this.data.history = this.data.history.slice(-Math.floor(HISTORY_MAX / 2));
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch {
        this.available = false;
      }
    }
  }

  // ---- recording a finished run ------------------------------------------------------
  recordRun(run: RunSummary, day = dayKey()): RecordResult {
    const s = this.data.stats;
    const m = this.data.modes[run.mode];
    const result: RecordResult = {
      newBestScore: run.score > m.best && run.score > 0,
      newHighestLevel: run.level > m.highestLevel,
      newLongestStreak: run.bestStreak > s.longestStreak,
      previousBest: m.best,
    };
    const dur = Math.max(0, Math.round(run.durationSec));

    // Global totals. Casual modes (Relax, Practice: unlimited lives, chosen difficulty)
    // add to the totals but never to the global best score / highest level.
    const casual = MODES[run.mode].casual === true;
    if (!casual) {
      s.bestScore = Math.max(s.bestScore, run.score);
      s.highestLevel = Math.max(s.highestLevel, run.level);
      s.lastLevel = run.level;
    }
    s.totalScore += run.score;
    s.gamesPlayed += 1;
    s.correctTotal += run.correct;
    s.wrongTotal += run.wrong;
    s.longestStreak = Math.max(s.longestStreak, run.bestStreak);
    s.playTimeSec += dur;
    s.reactionSumMs += run.reactionSumMs;
    s.reactionCount += run.reactionCount;

    // Mode totals.
    m.best = Math.max(m.best, run.score);
    m.highestLevel = Math.max(m.highestLevel, run.level);
    m.lastLevel = run.level;
    m.lastScore = run.score;
    m.games += 1;
    if (run.win) m.wins += 1;
    m.correct += run.correct;
    m.wrong += run.wrong;
    m.playTimeSec += dur;
    m.reactionSumMs += run.reactionSumMs;
    m.reactionCount += run.reactionCount;
    m.lastPlayed = Date.now();
    m.levels += run.levelsCleared;
    this.data.profile.rounds += run.levelsCleared;

    // History.
    this.data.history.push({
      t: Date.now(),
      m: run.mode,
      s: run.score,
      l: run.level,
      lc: run.levelsCleared,
      c: run.correct,
      w: run.wrong,
      d: dur,
      rs: run.reactionSumMs,
      rc: run.reactionCount,
      f: run.bestFlawless,
      bs: run.bestStreak,
      win: run.win,
    });
    if (this.data.history.length > HISTORY_MAX) this.data.history.splice(0, this.data.history.length - HISTORY_MAX);

    // Day activity.
    const a = (this.data.activity[day] ??= { g: 0, c: 0, w: 0, s: 0, t: 0, l: 0, lc: 0 });
    a.g += 1;
    a.c += run.correct;
    a.w += run.wrong;
    a.s += run.score;
    a.t += dur;
    if (!casual) a.l = Math.max(a.l, run.level);
    a.lc += run.levelsCleared;
    this.data.activity = trimDays(this.data.activity, DAYS_MAX);

    delete this.data.runs[run.mode];
    return result;
  }

  /** Daily Challenge result for a calendar day. */
  recordDaily(day: string, score: number, done: boolean): { firstCompletion: boolean } {
    const d = (this.data.daily[day] ??= { best: 0, done: false, plays: 0 });
    const firstCompletion = done && !d.done;
    d.best = Math.max(d.best, score);
    d.done = d.done || done;
    d.plays += 1;
    this.data.daily = trimDays(this.data.daily, DAYS_MAX);
    return { firstCompletion };
  }

  updateSettings(patch: Partial<Settings>): void {
    Object.assign(this.data.settings, patch);
    this.persist();
    this.emit();
  }

  /** Clears statistics, history and progress. Settings, profile name and runs stay. */
  resetStats(): void {
    this.data.stats = defaultStats();
    for (const m of MODE_ORDER) this.data.modes[m] = defaultModeStats();
    this.data.history = [];
    this.data.activity = {};
    this.data.daily = {};
    this.data.badges = {};
    this.data.profile.xp = 0;
    this.data.profile.rounds = 0;
    this.data.profile.chapterSeen = 1;
    this.data.quests = { day: '', daily: [], week: '', weekly: [], completed: 0 };
    this.data.inbox = [];
    this.data.tiles = {};
    this.persist();
    this.emit();
  }
}
