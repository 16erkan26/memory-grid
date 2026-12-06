import { gsap } from 'gsap';
import { GRID_SIZE } from '../grid/GridManager';

export interface PlaybackHooks {
  onOpen(tile: number, step: number): void;
  onClose(tile: number, step: number): void;
  onDone(): void;
}

/** Cryptographically strong integer in [0, max). Falls back to Math.random. */
function randInt(max: number): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    // Rejection sampling avoids modulo bias.
    const limit = Math.floor(0x100000000 / max) * max;
    do crypto.getRandomValues(buf);
    while (buf[0] >= limit);
    return buf[0] % max;
  }
  return Math.floor(Math.random() * max);
}

/**
 * Generates sequences and plays them back on the shared game clock (via a GSAP timeline),
 * so playback pauses automatically when the tab is hidden and can be cancelled atomically.
 */
export class SequenceEngine {
  private timeline: gsap.core.Timeline | null = null;
  private previous: number[] = [];

  /** `count` distinct tiles in random order (partial Fisher–Yates). Never equals the previous sequence. */
  generate(count: number): number[] {
    const n = Math.min(count, GRID_SIZE);
    let seq: number[];
    do {
      const pool = Array.from({ length: GRID_SIZE }, (_, i) => i);
      for (let i = 0; i < n; i++) {
        const j = i + randInt(GRID_SIZE - i);
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      seq = pool.slice(0, n);
    } while (this.sameAsPrevious(seq));
    this.previous = seq;
    return seq;
  }

  private sameAsPrevious(seq: number[]): boolean {
    const p = this.previous;
    if (p.length === 0) return false;
    const len = Math.min(p.length, seq.length);
    for (let i = 0; i < len; i++) if (p[i] !== seq[i]) return false;
    return true;
  }

  /** Play a sequence: each tile opens, stays visible for `show` s, closes, then `gap` s pause. */
  play(seq: readonly number[], show: number, gap: number, hooks: PlaybackHooks, leadIn = 0.35): void {
    this.cancel();
    const tl = gsap.timeline();
    const step = show + gap;
    seq.forEach((tile, i) => {
      const t = leadIn + i * step;
      tl.call(() => hooks.onOpen(tile, i), undefined, t);
      tl.call(() => hooks.onClose(tile, i), undefined, t + show);
    });
    // Let the last close animation settle before handing control to the player.
    tl.call(() => {
      this.timeline = null;
      hooks.onDone();
    }, undefined, leadIn + (seq.length - 1) * step + show + 0.3);
    this.timeline = tl;
  }

  get isPlaying(): boolean {
    return this.timeline !== null;
  }

  cancel(): void {
    this.timeline?.kill();
    this.timeline = null;
  }

  resetHistory(): void {
    this.previous = [];
  }
}
