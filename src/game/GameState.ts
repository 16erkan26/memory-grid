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

/** Mutable statistics of the current run. */
export interface Session {
  level: number;
  score: number;
  correct: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  /** Number of tiles in the current sequence. */
  sequenceLength: number;
  /** How many of the current sequence have been entered correctly. */
  progress: number;
}

export function createSession(): Session {
  return {
    level: 1,
    score: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    bestStreak: 0,
    sequenceLength: 0,
    progress: 0,
  };
}

/** Summary handed to the result screen and the save system when a run ends. */
export interface RunSummary {
  /** Highest level fully reached (the level the player failed on). */
  level: number;
  /** Levels actually completed. */
  levelsCleared: number;
  score: number;
  correct: number;
  wrong: number;
  bestStreak: number;
  durationSec: number;
}
