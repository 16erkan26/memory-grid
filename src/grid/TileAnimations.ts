import { gsap } from 'gsap';
import { REST_SCALE, type Tile } from './Tile';

/** Motion preferences (reduced motion turns the error shake off). */
export const MOTION = { shake: 1 };

/** Feedback colours; replaced by the active theme (see Game.applyTheme). */
export const FX_COLORS = { success: 0x55dda5, error: 0xff647c };

/**
 * All tile motion lives here. Every function first kills whatever is running on that
 * tile, so overlapping open/close/feedback calls can never fight each other: the newest
 * request always continues smoothly from the tile's current values.
 */
export const TileAnimations = {
  kill(tile: Tile): void {
    gsap.killTweensOf(tile.s);
  },

  /** Raise + light up. `duration` in seconds. */
  open(tile: Tile, duration = 0.32): gsap.core.Timeline {
    this.kill(tile);
    tile.s.tintMix = 0;
    tile.markDirty();
    const tl = gsap.timeline({ onUpdate: tile.markDirty });
    tl.to(tile.s, { scale: 1, duration, ease: 'back.out(1.6)' }, 0)
      .to(tile.s, { lift: 1, duration: duration * 1.1, ease: 'power3.out' }, 0)
      .to(tile.s, { light: 1, duration: duration * 0.85, ease: 'sine.out' }, 0)
      .to(tile.s, { rim: 1, duration: duration * 0.7, ease: 'power2.out' }, duration * 0.08)
      .to(tile.s, { core: 1, duration: duration * 1.3, ease: 'expo.out' }, 0)
      .to(tile.s, { glow: 1, duration: duration * 1.2, ease: 'power2.out' }, 0);
    return tl;
  },

  /** Return to the resting look. */
  close(tile: Tile, duration = 0.34): gsap.core.Timeline {
    this.kill(tile);
    const tl = gsap.timeline({ onUpdate: tile.markDirty });
    tl.to(tile.s, { light: 0, duration, ease: 'sine.inOut' }, 0)
      .to(tile.s, { rim: 0, duration: duration * 0.7, ease: 'power2.in' }, 0)
      .to(tile.s, { core: 0, duration: duration * 0.8, ease: 'power2.in' }, 0)
      .to(tile.s, { glow: 0, duration: duration * 0.9, ease: 'power2.inOut' }, 0)
      .to(tile.s, { scale: REST_SCALE, duration: duration * 1.05, ease: 'power3.inOut' }, 0)
      .to(tile.s, { lift: 0, duration: duration * 1.1, ease: 'power2.inOut' }, 0)
      .to(tile.s, { tintMix: 0, press: 0, shake: 0, duration: duration * 0.6, ease: 'sine.out' }, duration * 0.4);
    return tl;
  },

  /** Instant reset with no animation (used when leaving a screen). */
  reset(tile: Tile): void {
    this.kill(tile);
    tile.setNumber(null);
    Object.assign(tile.s, {
      lift: 0,
      light: 0,
      rim: 0,
      core: 0,
      glow: 0,
      scale: REST_SCALE,
      press: 0,
      tintMix: 0,
      shake: 0,
    });
    tile.markDirty();
  },

  /** Correct pick: soft green confirmation pulse, then settle back. */
  success(tile: Tile): gsap.core.Timeline {
    this.kill(tile);
    tile.tintColor = FX_COLORS.success;
    const tl = gsap.timeline({ onUpdate: tile.markDirty });
    tl.to(tile.s, { press: 1, duration: 0.06, ease: 'power2.out' }, 0)
      .to(tile.s, { press: 0, duration: 0.28, ease: 'back.out(2.2)' }, 0.06)
      .to(tile.s, { tintMix: 1, light: 0.92, rim: 1, glow: 1, core: 0.8, duration: 0.12, ease: 'power2.out' }, 0)
      .to(tile.s, { lift: 0.75, scale: 1, duration: 0.22, ease: 'back.out(1.8)' }, 0.04)
      .add(() => {
        this.close(tile, 0.38);
      }, 0.34);
    return tl;
  },

  /** Visual mode: a found tile stays raised and softly tinted until the round ends. */
  hold(tile: Tile): gsap.core.Timeline {
    this.kill(tile);
    tile.tintColor = FX_COLORS.success;
    const tl = gsap.timeline({ onUpdate: tile.markDirty });
    tl.to(tile.s, { press: 1, duration: 0.06, ease: 'power2.out' }, 0)
      .to(tile.s, { press: 0, duration: 0.28, ease: 'back.out(2.2)' }, 0.06)
      .to(tile.s, { tintMix: 0.85, light: 0.8, rim: 0.9, glow: 0.7, core: 0.5, duration: 0.14, ease: 'power2.out' }, 0)
      .to(tile.s, { lift: 0.6, scale: 1, duration: 0.22, ease: 'back.out(1.8)' }, 0.04);
    return tl;
  },

  /** Wrong pick: coral flash and a controlled, decaying shake. */
  error(tile: Tile): gsap.core.Timeline {
    this.kill(tile);
    tile.tintColor = FX_COLORS.error;
    const tl = gsap.timeline({ onUpdate: tile.markDirty });
    tl.to(tile.s, { tintMix: 1, light: 0.9, rim: 1, glow: 1, core: 0.6, lift: 0.5, scale: 0.985, duration: 0.1, ease: 'power2.out' }, 0)
      .to(tile.s, {
        keyframes: { shake: [0, -7, 6, -5, 4, -2.5, 1.2, 0].map((v) => v * MOTION.shake) },
        duration: 0.46,
        ease: 'none',
      }, 0.02);
    return tl;
  },

  /** Press feedback for a tap that is not evaluated (e.g. on the menu demo grid). */
  tap(tile: Tile): gsap.core.Timeline {
    this.kill(tile);
    tile.s.tintMix = 0;
    const tl = gsap.timeline({ onUpdate: tile.markDirty });
    tl.to(tile.s, { press: 1, light: 0.35, rim: 0.6, glow: 0.4, duration: 0.07, ease: 'power2.out' }, 0)
      .add(() => {
        this.close(tile, 0.5);
      }, 0.09);
    return tl;
  },

  /** Gentle breathing light used by the menu showcase. */
  shimmer(tile: Tile, delay: number, strength = 0.5, speed = 1): gsap.core.Timeline {
    this.kill(tile);
    tile.s.tintMix = 0;
    const tl = gsap.timeline({ delay, onUpdate: tile.markDirty });
    tl.to(tile.s, {
      light: strength,
      rim: strength * 0.9,
      glow: strength * 0.8,
      core: strength,
      lift: strength * 0.8,
      scale: REST_SCALE + (1 - REST_SCALE) * strength,
      duration: 0.5 * speed,
      ease: 'sine.inOut',
    }).to(tile.s, {
      light: 0,
      rim: 0,
      glow: 0,
      core: 0,
      lift: 0,
      scale: REST_SCALE,
      duration: 0.85 * speed,
      ease: 'sine.inOut',
    });
    return tl;
  },
};
