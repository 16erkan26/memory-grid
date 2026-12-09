import { gsap } from 'gsap';
import type { Container } from 'pixi.js';
import { ShaderManager, type AmbientUniforms } from './ShaderManager';
import { BREATHE, SETTLE } from '../ui/motion';

/**
 * Scene lighting. Two soft key lights drift slowly behind the board, a focus light
 * sits under the grid, and short accent washes mark success / failure moments.
 */
export class Lighting {
  private readonly uniforms: AmbientUniforms;
  private readonly mesh;
  private w = 1;
  private h = 1;
  private readonly focus = { x: 0, y: 0, r: 200, i: 0.05 };
  /** Animated accent state. */
  private readonly accent = { amt: 0, r: 1, g: 1, b: 1 };
  /** Overall energy of the drifting lights (menu is livelier than gameplay). */
  private readonly energy = { v: 1 };

  constructor(parent: Container) {
    const { mesh, uniforms } = ShaderManager.createAmbient();
    this.mesh = mesh;
    this.uniforms = uniforms;
    parent.addChildAt(mesh, 0);
  }

  /** Apply a theme's background colours and light tints. */
  setScene(scene: { top: number[]; bottom: number[]; lightA: number[]; lightB: number[]; focus: number[]; vignette: number; lightGain: number }): void {
    const u = this.uniforms;
    this.baseA = [...scene.lightA];
    this.baseB = [...scene.lightB];
    u.uTop.set(scene.top);
    u.uBottom.set(scene.bottom);
    this.applyTint();
    u.uColF.set(scene.focus);
    u.uVig = scene.vignette;
    u.uGain = scene.lightGain;
  }

  /** Multiplier for accent washes (animation intensity / reduced motion). */
  flashGain = 1;

  private baseA: number[] = [0, 0, 0];
  private baseB: number[] = [0, 0, 0];
  private tint: [number, number, number] | null = null;
  private tintAmt = 0;
  /** Streak glow: the drifting lights grow a little brighter with a long combo. */
  private readonly streak = { v: 0 };

  /**
   * Chapter light: blend the theme's two drifting light colours toward a chapter colour.
   * Light A takes the chapter colour; light B keeps more of the theme (a second hue).
   */
  setTint(rgb: [number, number, number] | null, amount = 0.6): void {
    this.tint = rgb;
    this.tintAmt = amount;
    this.applyTint();
  }

  private applyTint(): void {
    const u = this.uniforms;
    const mix = (base: number[], k: number): number[] => (this.tint ? base.map((v, i) => v + (this.tint![i] - v) * k) : base);
    u.uColA.set(mix(this.baseA, this.tintAmt));
    u.uColB.set(mix(this.baseB, this.tintAmt * 0.35));
  }

  /** 0 … 1: how hot the current streak is. */
  setStreak(v: number): void {
    gsap.to(this.streak, { v: Math.max(0, Math.min(1, v)), duration: 0.8, ease: SETTLE, overwrite: 'auto' });
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.mesh.scale.set(w, h);
    this.uniforms.uResolution[0] = w;
    this.uniforms.uResolution[1] = h;
  }

  /** Move the focus light under the grid. */
  setFocus(x: number, y: number, radius: number, instant = false): void {
    if (instant) {
      gsap.killTweensOf(this.focus);
      Object.assign(this.focus, { x, y, r: radius });
      return;
    }
    gsap.to(this.focus, { x, y, r: radius, duration: 0.8, ease: BREATHE, overwrite: 'auto' });
  }

  setEnergy(v: number): void {
    gsap.to(this.energy, { v, duration: 1.2, ease: BREATHE, overwrite: 'auto' });
  }

  /** Short coloured wash, e.g. green on level complete, coral on error. */
  flash(color: number, strength = 1, duration = 0.9): void {
    strength *= this.flashGain;
    if (strength <= 0) return;
    this.accent.r = ((color >> 16) & 255) / 255;
    this.accent.g = ((color >> 8) & 255) / 255;
    this.accent.b = (color & 255) / 255;
    gsap.killTweensOf(this.accent);
    gsap
      .timeline()
      .to(this.accent, { amt: strength, duration: 0.18, ease: SETTLE })
      .to(this.accent, { amt: 0, duration, ease: BREATHE });
  }

  /** True while a focus move, energy change or accent wash is in progress. */
  get isAnimating(): boolean {
    return this.accent.amt > 0.001 || gsap.isTweening(this.focus) || gsap.isTweening(this.energy) || gsap.isTweening(this.streak);
  }

  update(time: number): void {
    const u = this.uniforms;
    const w = this.w;
    const h = this.h;
    const m = Math.max(w, h);
    const e = this.energy.v * (1 + this.streak.v * 0.6);
    u.uTime = time;
    // Lissajous drift: slow enough to be felt rather than seen.
    u.uLightA[0] = w * (0.28 + 0.12 * Math.sin(time * 0.13));
    u.uLightA[1] = h * (0.2 + 0.08 * Math.cos(time * 0.11));
    u.uLightA[2] = m * 0.55;
    u.uLightA[3] = 0.075 * e;
    u.uLightB[0] = w * (0.78 + 0.1 * Math.cos(time * 0.09 + 1.3));
    u.uLightB[1] = h * (0.82 + 0.07 * Math.sin(time * 0.12 + 0.4));
    u.uLightB[2] = m * 0.5;
    u.uLightB[3] = 0.05 * e;
    u.uFocus[0] = this.focus.x;
    u.uFocus[1] = this.focus.y;
    u.uFocus[2] = this.focus.r;
    u.uFocus[3] = this.focus.i;
    u.uAccent[0] = this.accent.r;
    u.uAccent[1] = this.accent.g;
    u.uAccent[2] = this.accent.b;
    u.uAccentAmt = this.accent.amt;
  }
}
