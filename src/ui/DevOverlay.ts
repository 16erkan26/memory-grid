import type { PerfMonitor } from '../core/GameLoop';
import { h } from './dom';

/** Compact always-on-top FPS / frame-time readout, updated 4× per second (not every frame). */
export class DevOverlay {
  readonly el: HTMLElement;
  private timer = 0;

  constructor(private readonly perf: PerfMonitor, private readonly extra: () => string) {
    this.el = h('div', { class: 'dev-overlay', 'aria-hidden': 'true' });
  }

  setVisible(on: boolean): void {
    this.el.classList.toggle('visible', on);
    if (on && !this.timer) {
      this.tick();
      this.timer = window.setInterval(() => this.tick(), 250);
    } else if (!on && this.timer) {
      window.clearInterval(this.timer);
      this.timer = 0;
    }
  }

  private tick(): void {
    const p = this.perf;
    this.el.textContent =
      `${p.instantFps.toFixed(0).padStart(3)} fps  avg ${p.averageFps.toFixed(1)}\n` +
      `${p.averageMs.toFixed(2)} ms  worst ${p.worstMs.toFixed(1)} (min ${(p.worstMs ? 1000 / p.worstMs : 0).toFixed(0)} fps)  ${p.refreshHz}Hz\n` +
      `long frames ${p.longFrames}  renders/s ${p.rendersPerSec.toFixed(0)}\n` +
      this.extra();
  }
}
