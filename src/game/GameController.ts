import { gsap } from 'gsap';
import type { GridManager } from '../grid/GridManager';
import { TileAnimations } from '../grid/TileAnimations';
import { createSession, MAX_LIVES, Phase, type RunSummary, type SavedRun, type Session } from './GameState';
import { LevelManager, type LevelConfig } from './LevelManager';
import { ScoreManager } from './ScoreManager';
import { SequenceEngine } from './SequenceEngine';

/** Everything outside the rules (audio, UI, effects, haptics, saving) plugs in here. */
export interface ControllerHooks {
  onPhase(phase: Phase, s: Session): void;
  onRoundStart(cfg: LevelConfig, s: Session): void;
  onShowTile(tile: number, step: number, cfg: LevelConfig): void;
  onHideTile(tile: number, step: number): void;
  onCorrect(tile: number, points: number, s: Session): void;
  /** A mistake. `s.lives` is already decremented; when it is > 0 the level will be replayed. */
  onWrong(tile: number, expected: number, s: Session): void;
  /** The same level is about to be replayed after a lost life. */
  onRetry(s: Session): void;
  /** Safe point to persist the run (start of every round and right after a lost life). */
  onCheckpoint(run: SavedRun): void;
  onLevelComplete(bonus: number, s: Session): void;
  onGameOver(summary: RunSummary): void;
}

/**
 * Ignore a repeated tap on the tile that was just accepted within this real-time window.
 * A sequence never repeats a tile, so such a tap can never be a correct move: it is an
 * accidental double tap and must not end the run.
 */
const DOUBLE_TAP_WINDOW_MS = 300;

/**
 * The rules of the game. Phase transitions are explicit, input is hard-locked outside
 * the `Input` phase, every delayed step runs on the game clock and is cancellable.
 */
export class GameController {
  readonly session: Session = createSession();
  private phase: Phase = Phase.Idle;
  private readonly engine = new SequenceEngine();
  private sequence: number[] = [];
  private cfg: LevelConfig = LevelManager.config(1);
  private pending: gsap.core.Tween[] = [];
  private lastTapTile = -1;
  private lastTapTime = -1;
  private startedAt = 0;
  private levelsCleared = 0;
  private clock: () => number;

  constructor(
    private readonly grid: GridManager,
    private readonly hooks: ControllerHooks,
    clock: () => number,
  ) {
    this.clock = clock;
  }

  get currentPhase(): Phase {
    return this.phase;
  }

  get currentSequence(): readonly number[] {
    return this.sequence;
  }

  private setPhase(p: Phase): void {
    this.phase = p;
    this.grid.setInput(p === Phase.Input);
    this.hooks.onPhase(p, this.session);
  }

  private later(delay: number, fn: () => void): void {
    const t = gsap.delayedCall(delay, () => {
      this.pending = this.pending.filter((x) => x !== t);
      fn();
    });
    this.pending.push(t);
  }

  private clearPending(): void {
    for (const t of this.pending) t.kill();
    this.pending = [];
  }

  /** Begin a fresh run, or continue a saved one from the level it reached. */
  start(introDelay = 0.6, resume: SavedRun | null = null): void {
    this.abort();
    Object.assign(this.session, createSession());
    this.engine.resetHistory();
    this.levelsCleared = 0;
    this.startedAt = this.clock();
    if (resume) {
      const s = this.session;
      s.level = Math.max(1, Math.floor(resume.level));
      s.lives = Math.min(MAX_LIVES, Math.max(1, Math.floor(resume.lives)));
      s.score = resume.score;
      s.correct = resume.correct;
      s.wrong = resume.wrong;
      s.streak = resume.streak;
      s.bestStreak = resume.bestStreak;
      this.levelsCleared = resume.levelsCleared;
      this.startedAt = this.clock() - resume.durationSec;
    }
    this.setPhase(Phase.Intro);
    this.later(introDelay, () => this.beginRound());
  }

  private snapshot(): SavedRun {
    const s = this.session;
    return {
      level: s.level,
      lives: s.lives,
      score: s.score,
      correct: s.correct,
      wrong: s.wrong,
      streak: s.streak,
      bestStreak: s.bestStreak,
      levelsCleared: this.levelsCleared,
      durationSec: Math.max(0, this.clock() - this.startedAt),
    };
  }

  /** Stop everything immediately (leaving to the menu). Safe to call at any time. */
  abort(): void {
    this.clearPending();
    this.engine.cancel();
    this.grid.resetAll();
    this.sequence = [];
    this.setPhase(Phase.Idle);
  }

  /** Start a round. With `replay` the same sequence is shown again (retry after a lost life). */
  private beginRound(replay = false): void {
    const s = this.session;
    this.cfg = LevelManager.config(s.level);
    if (!replay || this.sequence.length === 0) this.sequence = this.engine.generate(this.cfg.count);
    this.hooks.onCheckpoint(this.snapshot());
    s.sequenceLength = this.sequence.length;
    s.progress = 0;
    this.lastTapTile = -1;
    this.setPhase(Phase.Showing);
    this.hooks.onRoundStart(this.cfg, s);

    const cfg = this.cfg;
    this.engine.play(this.sequence, cfg.show, cfg.gap, {
      onOpen: (tile, step) => {
        this.grid.tiles[tile].setNumber(step + 1);
        TileAnimations.open(this.grid.tiles[tile], Math.min(0.3, cfg.show * 0.6));
        this.hooks.onShowTile(tile, step, cfg);
      },
      onClose: (tile, step) => {
        TileAnimations.close(this.grid.tiles[tile], Math.min(0.32, cfg.show * 0.65));
        this.hooks.onHideTile(tile, step);
      },
      onDone: () => this.setPhase(Phase.Input),
    });
  }

  /** Feed a tile tap from the grid. */
  handleTap(tile: number): void {
    // Hard guards: only during input, and never twice for one accidental double tap.
    if (this.phase !== Phase.Input) return;
    const now = performance.now();
    if (tile === this.lastTapTile && now - this.lastTapTime < DOUBLE_TAP_WINDOW_MS) return;
    this.lastTapTile = tile;
    this.lastTapTime = now;

    const s = this.session;
    const expected = this.sequence[s.progress];
    if (tile === expected) {
      s.progress++;
      const pts = ScoreManager.correct(s);
      this.grid.tiles[tile].setNumber(s.progress);
      TileAnimations.success(this.grid.tiles[tile]);
      this.hooks.onCorrect(tile, pts, s);
      if (s.progress >= this.sequence.length) this.completeLevel();
      return;
    }

    ScoreManager.wrong(s);
    s.lives = Math.max(0, s.lives - 1);
    this.setPhase(Phase.Failed);
    this.grid.tiles[tile].setNumber(null);
    TileAnimations.error(this.grid.tiles[tile]);
    // Gently reveal where the player should have tapped.
    this.later(0.35, () => {
      const t = this.grid.tiles[expected];
      t.setNumber(s.progress + 1);
      TileAnimations.open(t, 0.3);
      t.s.tintMix = 0;
    });
    this.hooks.onWrong(tile, expected, s);
    if (s.lives > 0) {
      // Persist the lost life immediately, so closing the page cannot undo it.
      this.hooks.onCheckpoint(this.snapshot());
      this.later(1.6, () => this.retryRound());
    } else {
      this.later(1.35, () => this.finish());
    }
  }

  /** Same level, same sequence, one life fewer. */
  private retryRound(): void {
    for (const t of this.grid.tiles) TileAnimations.close(t, 0.35);
    this.hooks.onRetry(this.session);
    this.later(0.9, () => this.beginRound(true));
  }

  private completeLevel(): void {
    const s = this.session;
    this.setPhase(Phase.LevelComplete);
    const bonus = ScoreManager.levelComplete(s);
    this.levelsCleared++;
    this.hooks.onLevelComplete(bonus, s);
    this.later(1.0, () => {
      s.level++;
      this.beginRound();
    });
  }

  private finish(): void {
    const s = this.session;
    for (const t of this.grid.tiles) TileAnimations.close(t, 0.45);
    const summary: RunSummary = {
      level: s.level,
      levelsCleared: this.levelsCleared,
      score: s.score,
      correct: s.correct,
      wrong: s.wrong,
      bestStreak: s.bestStreak,
      durationSec: this.clock() - this.startedAt,
    };
    this.setPhase(Phase.Idle);
    this.hooks.onGameOver(summary);
  }
}
