import { gsap } from 'gsap';
import type { GridManager } from '../grid/GridManager';
import { TileAnimations } from '../grid/TileAnimations';
import { COLOR_SET, ZEN_MIN, zenMax, dailySeed, dayKey, defaultPractice, levelConfig, MODES, mulberry32, type LevelConfig, type ModeDef, type ModeId, type PracticeConfig } from '../config/modes';
import { createSession, Phase, type RunSummary, type SavedRun, type Session } from './GameState';
import { ScoreManager } from './ScoreManager';
import { SequenceEngine } from './SequenceEngine';

/** Colour-blind assist: one shape per colour of the Colour mode (blue, orange, pink, yellow). */
export const ASSIST_SHAPES = ['●', '▲', '■', '◆'] as const;

/** Everything outside the rules (audio, UI, effects, haptics, saving) plugs in here. */
export interface ControllerHooks {
  onPhase(phase: Phase, s: Session): void;
  onRoundStart(cfg: LevelConfig, s: Session, sequence: readonly number[], replay: boolean): void;
  /** The board must switch to `size` tiles per side before the round is shown. */
  onBoardSize(size: number): void;
  /** Practice focus: per-tile weights (higher = shown more often), or undefined. */
  tileWeights?(size: number): readonly number[] | undefined;
  onShowTile(tile: number, step: number, cfg: LevelConfig): void;
  onHideTile(tile: number, step: number): void;
  onCorrect(tile: number, points: number, s: Session): void;
  /** A mistake (or a timeout). `s.lives` is already decremented. */
  onWrong(tile: number, expected: number, s: Session, timeout: boolean): void;
  /** The same level is about to be replayed after a lost life. */
  onRetry(s: Session): void;
  /** Safe point to persist a resumable run (start of every round, right after a lost life). */
  onCheckpoint(run: SavedRun): void;
  onLevelComplete(bonus: number, s: Session): void;
  onGameOver(summary: RunSummary): void;
}

/**
 * Ignore a repeated tap on the tile that was just accepted within this real-time window.
 * A sequence never has the same tile twice in a row, so such a tap can never be a correct
 * move: it is an accidental double tap and must not cost a life.
 */
const DOUBLE_TAP_WINDOW_MS = 300;
/** Reaction times above this are "thinking pauses", not reactions, and are not averaged. */
const MAX_REACTION_MS = 8000;

/**
 * The rules of the game for every mode. Phase transitions are explicit, input is
 * hard-locked outside the `Input` phase and every delayed step runs on the (pausable)
 * game clock, so pausing freezes playback and the Timed-mode clock alike.
 */
export class GameController {
  readonly session: Session = createSession();
  private phase: Phase = Phase.Idle;
  private mode: ModeDef = MODES.classic;
  private readonly engine = new SequenceEngine();
  /** Tiles as shown. */
  private sequence: number[] = [];
  /** Tiles in the order the player must enter them (forward / reverse). */
  private expected: number[] = [];
  /** Visual mode: targets already found this round. */
  private readonly found = new Set<number>();
  /** Colour mode: colour index of every shown step, and the colour to enter. */
  private colors: number[] = [];
  private target = 0;
  /** Practice area settings (used when the mode is `practice`). */
  practice: PracticeConfig = defaultPractice();
  /** After a mistake, show the same sequence again more slowly. */
  slowReplay = true;
  /** Colour-blind assist: marks and shapes on lit tiles in addition to colour. */
  assist = false;
  /** Zen: current adaptive sequence length, and whether the 6×6 endgame is unlocked. */
  readonly zen = { length: 3, endgame: false };
  private cfg: LevelConfig = levelConfig('classic', 1);
  private pending: gsap.core.Tween[] = [];
  private timer: gsap.core.Tween | null = null;
  private inputStartedAt = 0;
  private lastActionAt = 0;
  private lastTapTile = -1;
  private lastTapTime = -1;
  private startedAt = 0;
  private levelsCleared = 0;
  private hadMistakeThisLevel = false;
  /** Daily mode: the calendar day the run belongs to (fixed at start, even past midnight). */
  private day = dayKey();
  private readonly clock: () => number;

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

  get currentMode(): ModeId {
    return this.mode.id;
  }

  get currentSequence(): readonly number[] {
    return this.sequence;
  }

  /** The order in which the tiles must be tapped (test / debug helper). */
  get expectedOrder(): readonly number[] {
    return this.expected;
  }

  /** Colour mode: index into COLOR_SET of the colour the player must enter. */
  get targetColor(): number | null {
    return this.mode.order === 'color' ? this.target : null;
  }

  /** Ghost modes: the board is dimmed while the player recalls. */
  get ghost(): boolean {
    return this.mode.ghost === true;
  }

  get unlimited(): boolean {
    return this.mode.lives === 0;
  }

  get boardSize(): number {
    return this.cfg.size;
  }

  get levelCfg(): LevelConfig {
    return this.cfg;
  }

  get challengeDay(): string {
    return this.day;
  }

  /** Timed / Precision: seconds left to answer, or null when no clock is running. */
  get timeLeft(): number | null {
    if (!this.cfg.timeLimit || this.phase !== Phase.Input) return null;
    return Math.max(0, this.cfg.timeLimit - (this.clock() - this.inputStartedAt));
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

  private stopTimer(): void {
    this.timer?.kill();
    this.timer = null;
  }

  private clearPending(): void {
    for (const t of this.pending) t.kill();
    this.pending = [];
    this.stopTimer();
  }

  /** Begin a fresh run of a mode, or continue a saved one from the level it reached. */
  start(modeId: ModeId, introDelay = 0.6, resume: SavedRun | null = null): void {
    this.abort();
    this.mode = MODES[modeId];
    this.day = dayKey();
    this.cfg = levelConfig(modeId, resume?.level ?? 1, this.practice, this.zen);
    Object.assign(this.session, createSession(modeId, this.mode.lives));
    this.engine.resetHistory();
    this.sequence = [];
    this.levelsCleared = 0;
    this.zen.length = 3;
    this.startedAt = this.clock();
    if (resume && this.mode.resumable) {
      const s = this.session;
      s.level = Math.max(1, Math.floor(resume.level));
      s.lives = Math.min(this.mode.lives, Math.max(1, Math.floor(resume.lives)));
      s.score = resume.score;
      s.correct = resume.correct;
      s.wrong = resume.wrong;
      s.streak = resume.streak;
      s.bestStreak = resume.bestStreak;
      s.reactionSumMs = resume.reactionSumMs;
      s.reactionCount = resume.reactionCount;
      s.bestFlawless = resume.bestFlawless;
      this.levelsCleared = resume.levelsCleared;
      this.startedAt = this.clock() - resume.durationSec;
    }
    this.setPhase(Phase.Intro);
    this.later(introDelay, () => this.beginRound());
  }

  private snapshot(): SavedRun {
    const s = this.session;
    return {
      mode: s.mode,
      level: s.level,
      lives: s.lives,
      score: s.score,
      correct: s.correct,
      wrong: s.wrong,
      streak: s.streak,
      bestStreak: s.bestStreak,
      levelsCleared: this.levelsCleared,
      durationSec: Math.max(0, this.clock() - this.startedAt),
      reactionSumMs: s.reactionSumMs,
      reactionCount: s.reactionCount,
      bestFlawless: s.bestFlawless,
    };
  }

  private checkpoint(): void {
    if (this.mode.resumable) this.hooks.onCheckpoint(this.snapshot());
  }

  /** Stop everything immediately (leaving to the menu). Safe to call at any time. */
  abort(): void {
    this.clearPending();
    this.engine.cancel();
    this.grid.resetAll();
    this.sequence = [];
    this.expected = [];
    this.found.clear();
    this.setPhase(Phase.Idle);
  }

  private buildSequence(): void {
    const s = this.session;
    const tiles = this.cfg.size * this.cfg.size;
    switch (this.mode.sequence) {
      case 'cumulative':
        // Level 1 starts with three distinct tiles, every further level appends one.
        this.sequence = this.sequence.length === 0 ? this.engine.generate(this.cfg.count, undefined, tiles) : this.engine.extend(this.sequence, tiles);
        break;
      case 'seeded':
        this.sequence = this.engine.generate(this.cfg.count, mulberry32(dailySeed(this.day, s.level)), tiles);
        break;
      default: {
        const weights = this.mode.id === 'practice' && this.practice.focus ? this.hooks.tileWeights?.(this.cfg.size) : undefined;
        this.sequence = this.engine.generate(this.cfg.count, undefined, tiles, weights);
      }
    }
    if (this.mode.order === 'color') this.assignColors();
  }

  /** Colour mode: every shown tile gets a colour; at least two carry the target colour. */
  private assignColors(): void {
    const n = this.sequence.length;
    const k = Math.max(2, Math.min(COLOR_SET.length, this.cfg.colors ?? 2));
    const rnd = (m: number): number => Math.floor(Math.random() * m);
    this.target = rnd(k);
    const targets = Math.max(2, Math.min(n - 1, Math.round(n / k)));
    const idx = Array.from({ length: n }, (_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    const others = Array.from({ length: k }, (_, c) => c).filter((c) => c !== this.target);
    this.colors = new Array(n).fill(0);
    idx.forEach((pos, i) => {
      // Targets first, then cycle through the other colours so every colour appears.
      this.colors[pos] = i < targets ? this.target : others[(i - targets) % others.length];
    });
  }

  /** Mirror mode: the tile in the same row, mirrored left ↔ right. */
  private mirrorTile(tile: number): number {
    const n = this.cfg.size;
    const row = Math.floor(tile / n);
    const col = tile % n;
    return row * n + (n - 1 - col);
  }

  private buildExpected(): number[] {
    const seq = this.sequence;
    const order = this.mode.id === 'practice' ? this.practice.order : this.mode.order;
    switch (order) {
      case 'reverse':
        return [...seq].reverse();
      case 'mirror':
        return seq.map((t) => this.mirrorTile(t));
      case 'color':
        return seq.filter((_, i) => this.colors[i] === this.target);
      default:
        return [...seq];
    }
  }

  /** Start a round. With `replay` the same sequence is shown again (retry after a lost life). */
  private beginRound(replay = false, keepMistake = false): void {
    const s = this.session;
    this.cfg = levelConfig(this.mode.id, s.level, this.practice, this.zen);
    if (this.cfg.size !== this.grid.cols) this.hooks.onBoardSize(this.cfg.size);
    if (!replay || this.sequence.length === 0) this.buildSequence();
    this.expected = this.buildExpected();
    this.found.clear();
    if (!replay && !keepMistake) this.hadMistakeThisLevel = false;
    this.checkpoint();
    s.sequenceLength = this.expected.length;
    s.progress = 0;
    this.lastTapTile = -1;
    this.setPhase(Phase.Showing);
    this.hooks.onRoundStart(this.cfg, s, this.sequence, replay);

    // After a mistake the same sequence is shown again, more slowly, so it can be learned.
    const slow = replay && this.slowReplay ? 1.6 : 1;
    const cfg = { ...this.cfg, show: this.cfg.show * slow, gap: this.cfg.gap * (slow > 1 ? 1.5 : 1) };
    const color = this.mode.order === 'color';
    const playback = {
      onOpen: (tile: number, step: number) => {
        // Visual mode shows positions only: no order numbers. Colour mode shows colours only.
        const view = this.grid.tiles[tile];
        view.setNumber(this.mode.order === 'set' ? (this.assist ? '●' : null) : color ? (this.assist ? ASSIST_SHAPES[this.colors[step]] : null) : step + 1);
        TileAnimations.open(view, Math.min(0.3, cfg.show * 0.6));
        if (color) {
          view.tintColor = COLOR_SET[this.colors[step]];
          view.s.tintMix = 1;
          view.markDirty();
        }
        this.hooks.onShowTile(tile, step, cfg);
      },
      onClose: (tile: number, step: number) => {
        TileAnimations.close(this.grid.tiles[tile], Math.min(0.32, cfg.show * 0.65));
        this.hooks.onHideTile(tile, step);
      },
      onDone: () => this.beginInput(),
    };
    if (this.mode.simultaneous) this.engine.flash(this.sequence, cfg.show, playback);
    else this.engine.play(this.sequence, cfg.show, cfg.gap, playback);
  }

  private beginInput(): void {
    this.lastActionAt = this.clock();
    this.setPhase(Phase.Input);
    this.startClock();
  }

  /** (Re)start the answer clock: per level in Timed mode, per tap in Precision mode. */
  private startClock(): void {
    this.inputStartedAt = this.clock();
    if (this.cfg.timeLimit > 0) {
      this.stopTimer();
      this.timer = gsap.delayedCall(this.cfg.timeLimit, () => {
        this.timer = null;
        if (this.phase === Phase.Input) this.fail(-1, true);
      });
    }
  }

  /** Feed a tile tap from the grid. */
  handleTap(tile: number): void {
    // Hard guards: only during input, and never twice for one accidental double tap.
    if (this.phase !== Phase.Input) return;
    const now = performance.now();
    if (tile === this.lastTapTile && now - this.lastTapTime < DOUBLE_TAP_WINDOW_MS) return;

    const s = this.session;
    const set = this.mode.order === 'set';
    // Visual mode: tapping a tile that is already found is harmless.
    if (set && this.found.has(tile)) return;
    this.lastTapTile = tile;
    this.lastTapTime = now;

    // Reaction time on the game clock (excludes pauses).
    const t = this.clock();
    const reaction = (t - this.lastActionAt) * 1000;
    this.lastActionAt = t;
    if (reaction > 0 && reaction <= MAX_REACTION_MS) {
      s.reactionSumMs += reaction;
      s.reactionCount++;
    }

    const ok = set ? this.sequence.includes(tile) : tile === this.expected[s.progress];
    if (ok) {
      s.progress++;
      const pts = ScoreManager.correct(s, this.mode.multiplier);
      const view = this.grid.tiles[tile];
      if (set) {
        this.found.add(tile);
        view.setNumber(this.assist ? '✓' : null);
        TileAnimations.hold(view);
      } else {
        // Show the tile's own order number (the shown order, also in Reverse mode).
        view.setNumber(this.orderNumber(tile, s.progress));
        TileAnimations.success(view);
        if (this.mode.order === 'color') {
          view.setNumber(s.progress);
          view.tintColor = COLOR_SET[this.target];
        }
      }
      this.hooks.onCorrect(tile, pts, s);
      if (s.progress >= (set ? this.sequence.length : this.expected.length)) this.completeLevel();
      else if (this.mode.tapLimit) this.startClock();
      return;
    }
    this.fail(tile, false);
  }

  /**
   * Number printed on a tile during input: its position in the shown sequence (so in
   * Reverse mode the numbers count down). Endless sequences may repeat a tile, so there
   * the step being entered is used.
   */
  private orderNumber(tile: number, step: number): number {
    if (this.mode.sequence === 'cumulative' || this.mode.id === 'practice') return step;
    if (this.mode.order === 'mirror' || this.mode.order === 'color') return step;
    const i = this.sequence.indexOf(tile);
    return i >= 0 ? i + 1 : step;
  }

  /** A wrong tile or a timeout: one life lost; replay the level or end the run. */
  private fail(tile: number, timeout: boolean): void {
    const s = this.session;
    this.stopTimer();
    ScoreManager.wrong(s);
    if (!this.unlimited) s.lives = Math.max(0, s.lives - 1);
    s.flawless = 0;
    this.hadMistakeThisLevel = true;
    this.setPhase(Phase.Failed);
    if (tile >= 0) {
      this.grid.tiles[tile].setNumber(this.assist ? '✕' : null);
      TileAnimations.error(this.grid.tiles[tile]);
    }
    // Gently reveal where the player should have tapped.
    const reveal = (this.mode.order === 'set' ? this.sequence.filter((k) => !this.found.has(k)) : [this.expected[s.progress]]).filter(
      (k) => k !== undefined && this.grid.tiles[k] !== undefined,
    );
    this.later(0.35, () => {
      for (const k of reveal) {
        const v = this.grid.tiles[k];
        v.setNumber(this.mode.order === 'set' ? null : this.orderNumber(k, s.progress + 1));
        TileAnimations.open(v, 0.3);
        v.s.tintMix = 0;
        if (this.mode.order === 'color') {
          v.tintColor = COLOR_SET[this.target];
          v.s.tintMix = 1;
        }
      }
    });
    this.hooks.onWrong(tile, reveal[0] ?? -1, s, timeout);
    if (this.unlimited || s.lives > 0) {
      // Persist the lost life immediately, so closing the page cannot undo it.
      this.checkpoint();
      this.later(1.6, () => this.retryRound());
    } else {
      this.later(1.35, () => this.finish(false));
    }
  }

  /**
   * Same level, same tiles, one life fewer. Ghost modes never show a sequence twice, and
   * Zen adapts: both continue with a fresh sequence (Zen one tile shorter).
   */
  private retryRound(): void {
    for (const t of this.grid.tiles) TileAnimations.close(t, 0.35);
    this.hooks.onRetry(this.session);
    const fresh = this.mode.ghost === true || this.mode.adaptive === true;
    if (this.mode.adaptive) this.zen.length = Math.max(ZEN_MIN, this.zen.length - 1);
    this.later(0.9, () => (fresh ? this.beginRound(false, true) : this.beginRound(true)));
  }

  private completeLevel(): void {
    const s = this.session;
    const left = this.timeLeft ?? 0;
    this.stopTimer();
    this.setPhase(Phase.LevelComplete);
    const bonus = ScoreManager.levelComplete(s, left);
    this.levelsCleared++;
    if (!this.hadMistakeThisLevel) {
      s.flawless++;
      if (s.flawless > s.bestFlawless) s.bestFlawless = s.flawless;
    }
    this.hooks.onLevelComplete(bonus, s);
    if (this.mode.finalLevel > 0 && s.level >= this.mode.finalLevel) {
      this.later(1.1, () => this.finish(true));
      return;
    }
    this.later(1.0, () => {
      for (const t of this.grid.tiles) if (t.s.light > 0.01) TileAnimations.close(t, 0.3);
      s.level++;
      if (this.mode.adaptive) this.zen.length = Math.min(zenMax(this.zen.endgame), this.zen.length + 1);
      this.beginRound();
    });
  }

  /** Unlimited modes (Relax, Practice): the player ends the run; it is recorded. */
  endRun(): void {
    if (this.phase === Phase.Idle) return;
    this.clearPending();
    this.engine.cancel();
    this.finish(false);
  }

  private finish(win: boolean): void {
    const s = this.session;
    for (const t of this.grid.tiles) TileAnimations.close(t, 0.45);
    const summary: RunSummary = {
      mode: s.mode,
      level: s.level,
      levelsCleared: this.levelsCleared,
      score: s.score,
      correct: s.correct,
      wrong: s.wrong,
      bestStreak: s.bestStreak,
      durationSec: Math.max(0, this.clock() - this.startedAt),
      win,
      reactionSumMs: Math.round(s.reactionSumMs),
      reactionCount: s.reactionCount,
      bestFlawless: s.bestFlawless,
    };
    this.setPhase(Phase.Idle);
    this.hooks.onGameOver(summary);
  }
}
