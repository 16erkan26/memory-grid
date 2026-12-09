import { gsap } from 'gsap';

export interface PlaybackHooks {
  onOpen(tile: number, step: number): void;
  onClose(tile: number, step: number): void;
  onDone(): void;
}

export type Rng = () => number;

/** Cryptographically strong integer in [0, max). Falls back to Math.random. */
function randInt(max: number, rng?: Rng): number {
  if (rng) return Math.floor(rng() * max);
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

  /**
   * `count` distinct tiles of a board with `tiles` tiles, in random order (partial
   * Fisher–Yates). Never equals the previous sequence. With `rng` the result is
   * deterministic (Daily Challenge). On a small board a sequence longer than the board
   * (practice) repeats tiles, but never the same tile twice in a row.
   */
  generate(count: number, rng?: Rng, tiles = 16, weights?: readonly number[]): number[] {
    if (count > tiles || weights) return this.generateFree(count, tiles, weights, rng);
    const n = Math.max(1, count);
    let seq: number[];
    let guard = 0;
    do {
      const pool = Array.from({ length: tiles }, (_, i) => i);
      for (let i = 0; i < n; i++) {
        const j = i + randInt(tiles - i, rng);
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      seq = pool.slice(0, n);
    } while (this.sameAsPrevious(seq) && ++guard < 20);
    this.previous = seq;
    return seq;
  }

  /**
   * Tiles may repeat (never twice in a row). With `weights` (practice focus) tiles are
   * picked in proportion to their weight; every tile keeps a floor so the board stays varied.
   */
  private generateFree(count: number, tiles: number, weights: readonly number[] | undefined, rng?: Rng): number[] {
    const distinct = count <= tiles;
    const out: number[] = [];
    const used = new Set<number>();
    for (let i = 0; i < count; i++) {
      const last = out.length ? out[out.length - 1] : -1;
      let total = 0;
      const w: number[] = [];
      for (let k = 0; k < tiles; k++) {
        const ok = k !== last && !(distinct && used.has(k));
        const v = ok ? (weights ? 1 + Math.max(0, weights[k] ?? 0) * 6 : 1) : 0;
        w.push(v);
        total += v;
      }
      let r = (rng ? rng() : randInt(1_000_000) / 1_000_000) * total;
      let pick = 0;
      for (let k = 0; k < tiles; k++) {
        r -= w[k];
        if (r < 0 && w[k] > 0) {
          pick = k;
          break;
        }
        if (w[k] > 0) pick = k;
      }
      out.push(pick);
      used.add(pick);
    }
    this.previous = out;
    return out;
  }

  /**
   * Endless mode: the previous sequence plus one new tile. Tiles may repeat across the
   * sequence, but never twice in a row (that would be ambiguous to watch and to tap).
   */
  extend(seq: readonly number[], tiles = 16): number[] {
    const last = seq.length ? seq[seq.length - 1] : -1;
    let next = randInt(tiles);
    while (next === last) next = randInt(tiles);
    const out = [...seq, next];
    this.previous = out;
    return out;
  }

  /** Visual mode: open every tile of the pattern at once for `show` seconds. */
  flash(tiles: readonly number[], show: number, hooks: PlaybackHooks, leadIn = 0.35): void {
    this.cancel();
    const tl = gsap.timeline();
    tl.call(() => tiles.forEach((t, i) => hooks.onOpen(t, i)), undefined, leadIn);
    tl.call(() => tiles.forEach((t, i) => hooks.onClose(t, i)), undefined, leadIn + show);
    tl.call(() => {
      this.timeline = null;
      hooks.onDone();
    }, undefined, leadIn + show + 0.15);
    this.timeline = tl;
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
    // Hand control to the player almost as soon as the last tile starts closing: players
    // who answer quickly must not lose their first tap to a dead window.
    tl.call(() => {
      this.timeline = null;
      hooks.onDone();
    }, undefined, leadIn + (seq.length - 1) * step + show + 0.1);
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
