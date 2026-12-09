import { addDays, dayKey, MODE_ORDER, MODES, parseDayKey, weekKey, type ModeId } from '../config/modes';
import type { DayActivity, GameRecord, SaveManager } from '../storage/SaveManager';

/** Everything below is derived from recorded games only: no value is ever invented. */
export interface PeriodSummary {
  games: number;
  timeSec: number;
  bestScore: number;
  highestLevel: number;
  correct: number;
  wrong: number;
  accuracy: number | null;
  longestStreak: number;
  avgReactionMs: number | null;
  activeDays: number;
}

const EMPTY_DAY: DayActivity = { g: 0, c: 0, w: 0, s: 0, t: 0, l: 0, lc: 0 };

/** `days` = null → all time (from the lifetime totals, which include migrated v1 games). */
export function periodSummary(save: SaveManager, days: number | null, now = new Date()): PeriodSummary {
  if (days === null) {
    const s = save.stats;
    const picks = s.correctTotal + s.wrongTotal;
    return {
      games: s.gamesPlayed,
      timeSec: s.playTimeSec,
      bestScore: s.bestScore,
      highestLevel: s.highestLevel,
      correct: s.correctTotal,
      wrong: s.wrongTotal,
      accuracy: picks ? s.correctTotal / picks : null,
      longestStreak: s.longestStreak,
      avgReactionMs: s.reactionCount ? s.reactionSumMs / s.reactionCount : null,
      activeDays: Object.values(save.activity).filter((a) => a.g > 0).length,
    };
  }
  const from = parseDayKey(addDays(dayKey(now), -(days - 1))).getTime();
  const recs = save.history.filter((r) => r.t >= from);
  return summarise(recs, new Set(recs.map((r) => dayKey(new Date(r.t)))).size);
}

export function summarise(recs: readonly GameRecord[], activeDays: number): PeriodSummary {
  let c = 0;
  let w = 0;
  let rs = 0;
  let rc = 0;
  let t = 0;
  let best = 0;
  let lvl = 0;
  let bs = 0;
  for (const r of recs) {
    c += r.c;
    w += r.w;
    rs += r.rs;
    rc += r.rc;
    t += r.d;
    // Casual modes (Relax, Practice) never set records.
    if (!MODES[r.m]?.casual) {
      best = Math.max(best, r.s);
      lvl = Math.max(lvl, r.l);
    }
    bs = Math.max(bs, r.bs);
  }
  return {
    games: recs.length,
    timeSec: t,
    bestScore: best,
    highestLevel: lvl,
    correct: c,
    wrong: w,
    accuracy: c + w ? c / (c + w) : null,
    longestStreak: bs,
    avgReactionMs: rc ? rs / rc : null,
    activeDays,
  };
}

export interface DayPoint {
  key: string;
  date: Date;
  a: DayActivity;
}

/** The last `n` calendar days, oldest first, with their activity (zeros when none). */
export function lastDays(save: SaveManager, n: number, now = new Date()): DayPoint[] {
  const today = dayKey(now);
  return Array.from({ length: n }, (_, i) => {
    const key = addDays(today, i - (n - 1));
    return { key, date: parseDayKey(key), a: save.activity[key] ?? EMPTY_DAY };
  });
}

/** `weeks` columns × 7 rows (Mon → Sun) ending with the current week. */
export function calendarWeeks(save: SaveManager, weeks: number, now = new Date()): Array<Array<DayPoint & { future: boolean }>> {
  const today = dayKey(now);
  const start = addDays(weekKey(now), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, c) =>
    Array.from({ length: 7 }, (_, r) => {
      const key = addDays(start, c * 7 + r);
      return { key, date: parseDayKey(key), a: save.activity[key] ?? EMPTY_DAY, future: key > today };
    }),
  );
}

export interface ModeRow {
  mode: ModeId;
  best: number;
  games: number;
  accuracy: number | null;
  highestLevel: number;
}

export function modeRows(save: SaveManager): ModeRow[] {
  return MODE_ORDER.map((m) => {
    const s = save.modeStats(m);
    return { mode: m, best: s.best, games: s.games, accuracy: s.correct + s.wrong ? s.correct / (s.correct + s.wrong) : null, highestLevel: s.highestLevel };
  });
}
