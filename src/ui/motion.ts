/**
 * Motion language: three signature easings, shared by GSAP (here) and CSS (main.css
 * --ease-settle / --ease-spring / --ease-breathe, the same control points).
 *
 *   settle  cubic-bezier(0.22, 1, 0.36, 1)      ≈320 ms — most transitions
 *   spring  cubic-bezier(0.34, 1.56, 0.64, 1)   ≈480 ms — pops, presses
 *   breathe cubic-bezier(0.45, 0, 0.55, 1)      ≈2200 ms — ambient loops
 */

/** Cubic-bezier easing as a function of progress (CSS semantics, y may overshoot). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sx = (t: number): number => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number): number => ((ay * t + by) * t + cy) * t;
  const dx = (t: number): number => (3 * ax * t + 2 * bx) * t + cx;
  const solve = (x: number): number => {
    // Newton–Raphson, then bisection as a fallback.
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = sx(t) - x;
      if (Math.abs(e) < 1e-5) return t;
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 20; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-5) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return t;
  };
  return (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : sy(solve(p)));
}

export const SETTLE = cubicBezier(0.22, 1, 0.36, 1);
export const SPRING = cubicBezier(0.34, 1.56, 0.64, 1);
export const BREATHE = cubicBezier(0.45, 0, 0.55, 1);

export const DUR = { settle: 0.32, spring: 0.48, close: 0.22, breathe: 2.2 } as const;
