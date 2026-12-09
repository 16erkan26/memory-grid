import type { ModeId } from '../config/modes';

/** High-level phases of a run. Input is only ever accepted in `Input`. */
export const Phase = {
  Idle: 'idle',
  Intro: 'intro',
  Showing: 'showing',
  Input: 'input',
  LevelComplete: 'levelComplete',
  Failed: 'failed',
} as const;
export type Phase = (typeof Phase)[keyof typeof Phase];

/** Lives per run in the classic rules (modes may differ, see config/modes.ts). */
export const MAX_LIVES = 3;

/** Mutable statistics of the current run. */
export interface Session {
  mode: ModeId;
  level: number;
  /** Remaining lives. */
  lives: number;
  maxLives: number;
  score: number;
  correct: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  /** Number of tiles in the current sequence. */
  sequenceLength: number;
  /** How many of the current sequence have been entered correctly. */
  progress: number;
  /** Sum / count of measured reaction times (ms) of this run. */
  reactionSumMs: number;
  reactionCount: number;
  /** Levels cleared in a row without a mistake (current / best of the run). */
  flawless: number;
  bestFlawless: number;
}

export function createSession(mode: ModeId = 'classic', lives = MAX_LIVES): Session {
  return {
    mode,
    level: 1,
    lives,
    maxLives: lives,
    score: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    bestStreak: 0,
    sequenceLength: 0,
    progress: 0,
    reactionSumMs: 0,
    reactionCount: 0,
    flawless: 0,
    bestFlawless: 0,
  };
}

/** Summary handed to the result screen and the save system when a run ends. */
export interface RunSummary {
  mode: ModeId;
  /** Level the run ended on (the level the player failed on, or the final level when won). */
  level: number;
  /** Levels actually completed. */
  levelsCleared: number;
  score: number;
  correct: number;
  wrong: number;
  bestStreak: number;
  durationSec: number;
  /** Finite modes (Daily) only: every level was cleared. */
  win: boolean;
  reactionSumMs: number;
  reactionCount: number;
  bestFlawless: number;
}

/** A run in progress, saved at every checkpoint so it can be continued later. */
export interface SavedRun {
  mode: ModeId;
  level: number;
  lives: number;
  score: number;
  correct: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  levelsCleared: number;
  durationSec: number;
  reactionSumMs: number;
  reactionCount: number;
  bestFlawless: number;
}
