import { gsap } from 'gsap';

/**
 * Frame callback. `dt` is the clamped delta in seconds, `time` the game clock in seconds.
 * The game clock only advances while the page is visible, so every GSAP tween and
 * scheduled sequence step pauses with it and resumes without a time jump.
 */
export type FrameCallback = (dt: number, time: number) => void;

const SAMPLE_COUNT = 240;
/** Longest delta that is allowed to advance the clock in a single frame. */
const MAX_DT = 0.1;

/**
 * Real frame measurement. Uses a fixed ring buffer (no per-frame allocation).
 */
export class PerfMonitor {
  private readonly samples = new Float32Array(SAMPLE_COUNT);
  private index = 0;
  private count = 0;
  private sum = 0;

  /** Raw duration of the last frame in ms. */
  frameMs = 0;
  /** FPS derived from the last frame. */
  instantFps = 0;
  /** Smoothed FPS over the ring buffer window. */
  averageFps = 0;
  /** Average frame time in ms over the window. */
  averageMs = 0;
  /** Worst frame in ms over the window. */
  worstMs = 0;
  /** Frames longer than twice the refresh interval since the last reset (stutters). */
  longFrames = 0;
  /** Estimated display refresh rate (rounded to common refresh rates). */
  refreshHz = 60;
  /** Frames actually rendered per second (lower than FPS while the scene is static). */
  rendersPerSec = 0;
  private renderCount = 0;
  private renderWindowStart = 0;

  countRender(now: number): void {
    this.renderCount++;
    if (now - this.renderWindowStart >= 1000) {
      this.rendersPerSec = (this.renderCount * 1000) / (now - this.renderWindowStart);
      this.renderCount = 0;
      this.renderWindowStart = now;
    }
  }

  push(ms: number): void {
    // Ignore absurd spikes (tab switch, debugger) so they don't poison the average.
    if (ms <= 0 || ms > 250) return;
    if (this.count === SAMPLE_COUNT) this.sum -= this.samples[this.index];
    else this.count++;
    this.samples[this.index] = ms;
    this.sum += ms;
    this.index = (this.index + 1) % SAMPLE_COUNT;

    if (ms > 2000 / this.refreshHz) this.longFrames++;
    this.frameMs = ms;
    this.instantFps = 1000 / ms;
    this.averageMs = this.sum / this.count;
    this.averageFps = 1000 / this.averageMs;
  }

  /** Called a few times per second, not every frame. */
  analyse(): void {
    let worst = 0;
    for (let i = 0; i < this.count; i++) if (this.samples[i] > worst) worst = this.samples[i];
    this.worstMs = worst;
    if (this.count < 30) return;
    // Median is robust against single hitches when guessing the refresh rate.
    const sorted = Array.from(this.samples.subarray(0, this.count)).sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    const hz = 1000 / median;
    const candidates = [30, 48, 60, 72, 75, 90, 100, 120, 144, 165, 240];
    let best = 60;
    let bestDiff = Infinity;
    for (const c of candidates) {
      const d = Math.abs(c - hz);
      if (d < bestDiff) {
        bestDiff = d;
        best = c;
      }
    }
    this.refreshHz = best;
  }

  reset(): void {
    this.index = 0;
    this.count = 0;
    this.sum = 0;
    this.longFrames = 0;
  }
}

/**
 * Single requestAnimationFrame loop that drives GSAP, game systems and rendering.
 * GSAP's own ticker is detached so that everything shares one clock.
 */
export class GameLoop {
  readonly perf = new PerfMonitor();
  private readonly callbacks: FrameCallback[] = [];
  private rafId = 0;
  private lastNow = 0;
  private running = false;
  private analyseTimer = 0;
  private clockPaused = false;
  /** Game clock in seconds (seeded from GSAP's ticker so existing tweens stay valid). */
  time: number;

  constructor() {
    gsap.ticker.remove(gsap.updateRoot);
    this.time = gsap.ticker.time;
  }

  add(cb: FrameCallback): void {
    this.callbacks.push(cb);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastNow = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  get isRunning(): boolean {
    return this.running;
  }

  /**
   * Freeze the game clock while still rendering (pause menu). GSAP tweens, sequence
   * playback and delayed calls all stand still until it is released.
   */
  setClockPaused(paused: boolean): void {
    this.clockPaused = paused;
  }

  get isClockPaused(): boolean {
    return this.clockPaused;
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);

    const rawMs = now - this.lastNow;
    this.lastNow = now;
    this.perf.push(rawMs);

    const dt = this.clockPaused ? 0 : Math.min(Math.max(rawMs, 0) / 1000, MAX_DT);
    this.time += dt;
    if (dt > 0) gsap.updateRoot(this.time);

    const cbs = this.callbacks;
    for (let i = 0; i < cbs.length; i++) cbs[i](dt, this.time);

    this.analyseTimer += Math.min(rawMs, 250) / 1000;
    if (this.analyseTimer > 0.5) {
      this.analyseTimer = 0;
      this.perf.analyse();
    }
  };
}
