import { addDays, dayKey, growLevelForSize, hashString, MODES, mulberry32, weekKey, type ModeId } from '../config/modes';
import { THEMES, type ThemeId } from '../config/themes';
import type { RunSummary } from '../game/GameState';
import type { Effect, Finish, QuestState, SaveManager } from '../storage/SaveManager';
import type { SoundPack } from '../audio/AudioManager';

// =====================================================================================
// Player level
// =====================================================================================

/** XP needed to go from level `l` to `l + 1`. */
export const xpForLevel = (l: number): number => 100 + 50 * (l - 1);

export interface LevelInfo {
  level: number;
  /** XP collected inside the current level. */
  into: number;
  /** XP the current level needs in total. */
  need: number;
}

export function levelFromXp(xp: number): LevelInfo {
  let level = 1;
  let rest = Math.max(0, Math.floor(xp));
  while (rest >= xpForLevel(level)) {
    rest -= xpForLevel(level);
    level++;
  }
  return { level, into: rest, need: xpForLevel(level) };
}

/** XP for a finished game: playing counts, but progress and precision count more. */
export function runXp(run: RunSummary): number {
  const picks = run.correct + run.wrong;
  const accurate = picks >= 10 && run.correct / picks >= 0.9;
  const xp = 10 + run.levelsCleared * 5 + run.correct + (accurate ? 10 : 0) + (run.win ? 25 : 0);
  // Casual modes (unlimited lives) earn half: practice still pays, records stay meaningful.
  return MODES[run.mode].casual ? Math.round(xp / 2) : xp;
}

// =====================================================================================
// Unlockable rewards (themes, tile finish, effects, sound packs)
// =====================================================================================

export type RewardKind = 'theme' | 'finish' | 'effect' | 'sound' | 'grid';
export interface Reward {
  kind: RewardKind;
  id: string;
  level: number;
}

export const REWARDS: Reward[] = [
  ...(Object.values(THEMES).map((t) => ({ kind: 'theme', id: t.id, level: t.unlockLevel })) as Reward[]),
  { kind: 'finish', id: 'glass', level: 1 },
  { kind: 'finish', id: 'solid', level: 2 },
  { kind: 'effect', id: 'glow', level: 1 },
  { kind: 'effect', id: 'minimal', level: 1 },
  { kind: 'effect', id: 'pulse', level: 3 },
  { kind: 'sound', id: 'soft', level: 1 },
  { kind: 'sound', id: 'glass', level: 4 },
  { kind: 'sound', id: 'wood', level: 6 },
  { kind: 'sound', id: 'piano', level: 7 },
  { kind: 'sound', id: 'crystal', level: 9 },
  // Practice boards: 2×2 – 4×4 are open from the start.
  { kind: 'grid', id: '2', level: 1 },
  { kind: 'grid', id: '3', level: 1 },
  { kind: 'grid', id: '4', level: 1 },
  { kind: 'grid', id: '5', level: 3 },
  { kind: 'grid', id: '6', level: 5 },
];

export function rewardLevel(kind: RewardKind, id: ThemeId | Finish | Effect | SoundPack | string): number {
  return REWARDS.find((r) => r.kind === kind && r.id === id)?.level ?? 1;
}

export function isUnlocked(save: SaveManager, kind: RewardKind, id: string): boolean {
  return levelFromXp(save.profile.xp).level >= rewardLevel(kind, id);
}

// =====================================================================================
// Streaks
// =====================================================================================

/** Consecutive days ending today (or yesterday, if today has not been played yet). */
export function streakFrom(has: (day: string) => boolean, today = dayKey()): number {
  let d = has(today) ? today : addDays(today, -1);
  let n = 0;
  while (has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export const dayStreak = (save: SaveManager): number => streakFrom((d) => (save.activity[d]?.g ?? 0) > 0);
export const dailyChallengeStreak = (save: SaveManager): number => streakFrom((d) => save.daily[d]?.done === true);

// =====================================================================================
// Badges
// =====================================================================================

export interface BadgeDef {
  id: string;
  /** progress → [current, target] for the progress bar. */
  progress(save: SaveManager): [number, number];
  xp: number;
}

const highestLevel = (save: SaveManager): number => save.stats.highestLevel;

export const BADGES: BadgeDef[] = [
  { id: 'first_game', xp: 25, progress: (s) => [s.stats.gamesPlayed, 1] },
  { id: 'games_10', xp: 50, progress: (s) => [s.stats.gamesPlayed, 10] },
  { id: 'games_100', xp: 150, progress: (s) => [s.stats.gamesPlayed, 100] },
  { id: 'level_10', xp: 50, progress: (s) => [highestLevel(s), 10] },
  { id: 'level_25', xp: 100, progress: (s) => [highestLevel(s), 25] },
  { id: 'level_50', xp: 200, progress: (s) => [highestLevel(s), 50] },
  { id: 'correct_100', xp: 50, progress: (s) => [s.stats.correctTotal, 100] },
  { id: 'correct_1000', xp: 150, progress: (s) => [s.stats.correctTotal, 1000] },
  { id: 'streak_7', xp: 100, progress: (s) => [Math.max(dayStreak(s), s.stats.bestDayStreak), 7] },
  { id: 'streak_30', xp: 250, progress: (s) => [Math.max(dayStreak(s), s.stats.bestDayStreak), 30] },
  {
    id: 'flawless',
    xp: 75,
    progress: (s) => [Math.min(5, s.history.reduce((m, r) => Math.max(m, r.f), 0)), 5],
  },
  // Set directly when a run beats an existing personal best (see afterRun).
  { id: 'record_breaker', xp: 75, progress: (s) => [s.badges.record_breaker ? 1 : 0, 1] },
  // Grid Journey: reach the 6×6 board.
  { id: 'grid_master', xp: 150, progress: (s) => [Math.min(growLevelForSize(6), s.modeStats('grow').highestLevel), growLevelForSize(6)] },
  // Practice area: 50 rounds cleared.
  { id: 'practice_50', xp: 100, progress: (s) => [s.modeStats('practice').levels, 50] },
];

// =====================================================================================
// Quests
// =====================================================================================

/** What a finished run contributes to quests. */
interface RunFacts {
  run: RunSummary;
  day: string;
  accurate: boolean;
  newRecord: boolean;
  dailyDone: boolean;
}

export interface QuestDef {
  id: string;
  target: number;
  xp: number;
  /** Progress after the run (cumulative unless noted). */
  apply(q: QuestState, f: RunFacts): void;
}

const add = (n: (f: RunFacts) => number) => (q: QuestState, f: RunFacts) => {
  q.p += n(f);
};
const distinct = (v: (f: RunFacts) => string) => (q: QuestState, f: RunFacts) => {
  const x = new Set(q.x ?? []);
  const val = v(f);
  if (val) x.add(val);
  q.x = [...x];
  q.p = x.size;
};

export const DAILY_QUESTS: QuestDef[] = [
  { id: 'd_games3', target: 3, xp: 40, apply: add(() => 1) },
  { id: 'd_levels5', target: 5, xp: 40, apply: add((f) => f.run.levelsCleared) },
  { id: 'd_correct20', target: 20, xp: 40, apply: add((f) => f.run.correct) },
  { id: 'd_acc90', target: 1, xp: 60, apply: add((f) => (f.accurate ? 1 : 0)) },
  { id: 'd_daily', target: 1, xp: 60, apply: add((f) => (f.dailyDone ? 1 : 0)) },
  { id: 'd_modes2', target: 2, xp: 40, apply: distinct((f) => f.run.mode) },
  { id: 'd_record', target: 1, xp: 60, apply: add((f) => (f.newRecord ? 1 : 0)) },
  { id: 'd_practice5', target: 5, xp: 40, apply: add((f) => (f.run.mode === 'practice' ? f.run.levelsCleared : 0)) },
  {
    id: 'd_reach6',
    target: 6,
    xp: 50,
    apply: (q, f) => {
      if (!MODES[f.run.mode].casual) q.p = Math.max(q.p, f.run.level);
    },
  },
];

export const WEEKLY_QUESTS: QuestDef[] = [
  { id: 'w_games15', target: 15, xp: 150, apply: add(() => 1) },
  { id: 'w_levels40', target: 40, xp: 150, apply: add((f) => f.run.levelsCleared) },
  { id: 'w_correct200', target: 200, xp: 150, apply: add((f) => f.run.correct) },
  { id: 'w_days5', target: 5, xp: 200, apply: distinct((f) => f.day) },
  { id: 'w_daily3', target: 3, xp: 200, apply: add((f) => (f.dailyDone ? 1 : 0)) },
  {
    id: 'w_grow5',
    target: 1,
    xp: 150,
    apply: (q, f) => {
      if (f.run.mode === 'grow' && f.run.level >= growLevelForSize(5)) q.p = 1;
    },
  },
  { id: 'w_newmodes3', target: 3, xp: 150, apply: distinct((f) => (['mirror', 'color', 'grow'].includes(f.run.mode) ? f.run.mode : '')) },
];

export const questDef = (id: string): QuestDef | undefined => [...DAILY_QUESTS, ...WEEKLY_QUESTS].find((q) => q.id === id);

/** Deterministic pick of `n` quests for a period key: the same for every player that day. */
function pick(pool: QuestDef[], key: string, n: number): QuestState[] {
  const rng = mulberry32(hashString(`quests/${key}`));
  const ids = pool.map((q) => q.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, n).map((id) => ({ id, p: 0, done: false }));
}

/** Roll the daily / weekly quest sets over when the day or week changed. */
export function refreshQuests(save: SaveManager, now = new Date()): boolean {
  const q = save.quests;
  const d = dayKey(now);
  const w = weekKey(now);
  let changed = false;
  if (q.day !== d || q.daily.length === 0) {
    q.day = d;
    q.daily = pick(DAILY_QUESTS, `d/${d}`, 3);
    changed = true;
  }
  if (q.week !== w || q.weekly.length === 0) {
    q.week = w;
    q.weekly = pick(WEEKLY_QUESTS, `w/${w}`, 2);
    changed = true;
  }
  return changed;
}

// =====================================================================================
// After a run: XP, quests, badges, unlocks
// =====================================================================================

export type ProgressEvent =
  | { k: 'xp'; xp: number }
  | { k: 'quest'; id: string; xp: number }
  | { k: 'badge'; id: string; xp: number }
  | { k: 'level'; level: number }
  | { k: 'unlock'; reward: Reward };

export interface AfterRun {
  xpGained: number;
  events: ProgressEvent[];
  levelBefore: number;
  levelAfter: number;
}

/** Evaluate badges against the current save; unlock what is now truly earned. */
export function evaluateBadges(save: SaveManager, events: ProgressEvent[] | null): number {
  let xp = 0;
  for (const b of BADGES) {
    if (save.badges[b.id]) continue;
    const [cur, target] = b.progress(save);
    if (cur >= target && save.unlockBadge(b.id)) {
      xp += b.xp;
      events?.push({ k: 'badge', id: b.id, xp: b.xp });
    }
  }
  return xp;
}

export function afterRun(save: SaveManager, run: RunSummary, newRecord: boolean, dailyDone: boolean, day: string): AfterRun {
  const events: ProgressEvent[] = [];
  const levelBefore = levelFromXp(save.profile.xp).level;
  refreshQuests(save);

  const picks = run.correct + run.wrong;
  const facts: RunFacts = {
    run,
    day,
    accurate: picks >= 10 && run.correct / picks >= 0.9,
    newRecord,
    dailyDone,
  };

  let xp = runXp(run);
  events.push({ k: 'xp', xp });

  // Quests.
  for (const [list, defs] of [
    [save.quests.daily, DAILY_QUESTS],
    [save.quests.weekly, WEEKLY_QUESTS],
  ] as const) {
    for (const q of list) {
      if (q.done) continue;
      const def = defs.find((d) => d.id === q.id);
      if (!def) continue;
      def.apply(q, facts);
      if (q.p >= def.target) {
        q.p = def.target;
        q.done = true;
        save.quests.completed += 1;
        xp += def.xp;
        events.push({ k: 'quest', id: q.id, xp: def.xp });
        save.pushInbox({ k: 'quest', ref: q.id, xp: def.xp });
      }
    }
  }

  // Streak record and badges.
  save.setBestDayStreak(dayStreak(save));
  if (newRecord && save.unlockBadge('record_breaker')) {
    xp += 75;
    events.push({ k: 'badge', id: 'record_breaker', xp: 75 });
  }
  xp += evaluateBadges(save, events);
  for (const e of events) if (e.k === 'badge') save.pushInbox({ k: 'badge', ref: e.id, xp: e.xp });

  save.addXp(xp);
  const levelAfter = levelFromXp(save.profile.xp).level;
  for (let l = levelBefore + 1; l <= levelAfter; l++) {
    events.push({ k: 'level', level: l });
    save.pushInbox({ k: 'level', ref: String(l) });
    for (const r of REWARDS.filter((r) => r.level === l)) {
      events.push({ k: 'unlock', reward: r });
      save.pushInbox({ k: 'unlock', ref: `${r.kind}:${r.id}` });
    }
  }
  save.commit();
  return { xpGained: xp, events, levelBefore, levelAfter };
}

/**
 * On start: roll quests over, and award badges that existing (e.g. migrated v1) statistics
 * already prove. Those arrive already "seen", so the inbox is not flooded on first start.
 */
export function startup(save: SaveManager): void {
  const changed = refreshQuests(save);
  const events: ProgressEvent[] = [];
  const xp = evaluateBadges(save, events);
  for (const e of events) if (e.k === 'badge') save.pushInbox({ k: 'badge', ref: e.id, xp: e.xp }, true);
  if (xp) save.addXp(xp);
  if (changed || events.length) save.commit();
}

export function modeAccuracy(correct: number, wrong: number): number | null {
  const n = correct + wrong;
  return n > 0 ? correct / n : null;
}

export type { ModeId };
