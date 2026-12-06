import type { RunSummary } from '../game/GameState';
import type { Quality } from '../core/Renderer';

export type Lang = 'tr' | 'en';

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
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  quality: Quality;
  showFps: boolean;
  lang: Lang;
}

interface SaveData {
  version: 1;
  stats: Stats;
  settings: Settings;
}

export interface RecordResult {
  newBestScore: boolean;
  newHighestLevel: boolean;
  newLongestStreak: boolean;
}

const KEY = 'memory-grid:save:v1';

const defaultStats = (): Stats => ({
  bestScore: 0,
  highestLevel: 0,
  lastLevel: 0,
  totalScore: 0,
  gamesPlayed: 0,
  correctTotal: 0,
  wrongTotal: 0,
  longestStreak: 0,
  playTimeSec: 0,
});

const defaultSettings = (): Settings => ({
  sound: true,
  haptics: true,
  quality: 'auto',
  showFps: false,
  lang: (navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en',
});

const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

/**
 * Persistent storage on localStorage. Every read is validated field by field, so a
 * corrupted or hand-edited save can never crash the game. When storage is unavailable
 * (e.g. some private-browsing modes) the game keeps working in memory.
 */
export class SaveManager {
  private data: SaveData;
  private available = true;
  private listeners: Array<() => void> = [];

  constructor() {
    this.data = this.load();
  }

  get stats(): Readonly<Stats> {
    return this.data.stats;
  }

  get settings(): Readonly<Settings> {
    return this.data.settings;
  }

  get storageAvailable(): boolean {
    return this.available;
  }

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private load(): SaveData {
    let raw: unknown = null;
    try {
      const txt = localStorage.getItem(KEY);
      raw = txt ? JSON.parse(txt) : null;
    } catch {
      // Unavailable storage or corrupt JSON: fall back to defaults.
      this.available = this.probe();
    }
    const ds = defaultStats();
    const dset = defaultSettings();
    const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<SaveData>;
    const s = (r.stats ?? {}) as Partial<Stats>;
    const st = (r.settings ?? {}) as Partial<Settings>;
    return {
      version: 1,
      stats: {
        bestScore: num(s.bestScore, ds.bestScore),
        highestLevel: num(s.highestLevel, ds.highestLevel),
        lastLevel: num(s.lastLevel, ds.lastLevel),
        totalScore: num(s.totalScore, ds.totalScore),
        gamesPlayed: num(s.gamesPlayed, ds.gamesPlayed),
        correctTotal: num(s.correctTotal, ds.correctTotal),
        wrongTotal: num(s.wrongTotal, ds.wrongTotal),
        longestStreak: num(s.longestStreak, ds.longestStreak),
        playTimeSec: num(s.playTimeSec, ds.playTimeSec),
      },
      settings: {
        sound: bool(st.sound, dset.sound),
        haptics: bool(st.haptics, dset.haptics),
        quality: st.quality === 'high' || st.quality === 'low' || st.quality === 'auto' ? st.quality : dset.quality,
        showFps: bool(st.showFps, dset.showFps),
        lang: st.lang === 'tr' || st.lang === 'en' ? st.lang : dset.lang,
      },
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
      this.available = false;
    }
  }

  recordRun(run: RunSummary): RecordResult {
    const s = this.data.stats;
    const result: RecordResult = {
      newBestScore: run.score > s.bestScore && run.score > 0,
      newHighestLevel: run.level > s.highestLevel,
      newLongestStreak: run.bestStreak > s.longestStreak,
    };
    s.bestScore = Math.max(s.bestScore, run.score);
    s.highestLevel = Math.max(s.highestLevel, run.level);
    s.lastLevel = run.level;
    s.totalScore += run.score;
    s.gamesPlayed += 1;
    s.correctTotal += run.correct;
    s.wrongTotal += run.wrong;
    s.longestStreak = Math.max(s.longestStreak, run.bestStreak);
    s.playTimeSec += Math.max(0, Math.round(run.durationSec));
    this.persist();
    this.emit();
    return result;
  }

  updateSettings(patch: Partial<Settings>): void {
    Object.assign(this.data.settings, patch);
    this.persist();
    this.emit();
  }

  resetStats(): void {
    this.data.stats = defaultStats();
    this.persist();
    this.emit();
  }
}
