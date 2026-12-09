import { gsap } from 'gsap';
import { h, icon, onPress } from './dom';
import { formatNumber, t, tf, tk, type TKey } from './i18n';
import { MODE_ICON } from './parts';
import type { ModeId } from '../config/modes';

type DotState = 'pending' | 'done' | 'error';

/**
 * In-game heads-up display: level + lives, animated score, best score, streak, the mode,
 * an optional countdown (Timed), sequence progress and a short guidance line.
 * Kept deliberately compact so the board gets the screen.
 */
export class GameHUD {
  readonly el: HTMLElement;
  readonly slot: HTMLElement;
  private readonly levelEl: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly streakEl: HTMLElement;
  private readonly modeEl: HTMLElement;
  private readonly dotsEl: HTMLElement;
  private readonly livesEl: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly progressEl: HTMLElement;
  private readonly timerEl: HTMLElement;
  private readonly timerFill: HTMLElement;
  private readonly timerText: HTMLElement;
  private readonly pops: HTMLElement[] = [];
  private popIndex = 0;
  private readonly shownScore = { v: 0 };
  private statusKey: TKey | null = null;
  private statusTone: 'neutral' | 'good' | 'bad' = 'neutral';
  private progress: [number, number] = [0, 0];
  private maxLives = 3;
  private best = 0;
  private mode: ModeId = 'classic';
  private lastTimerSec = -1;

  constructor(onPause: () => void) {
    this.levelEl = h('span', { class: 'hud-value' }, '1');
    this.scoreEl = h('span', { class: 'hud-score-value' }, '0');
    this.bestEl = h('span', { class: 'hud-mini-value' }, '—');
    this.streakEl = h('span', { class: 'hud-mini-value' }, '0');
    this.modeEl = h('span', { class: 'hud-mode' });
    this.dotsEl = h('div', { class: 'hud-dots', 'aria-hidden': 'true' });
    this.livesEl = h('div', { class: 'hud-lives', role: 'img' });
    this.statusEl = h('span', { class: 'hud-status-text', role: 'status', 'aria-live': 'polite' });
    this.progressEl = h('span', { class: 'hud-progress' });
    this.timerFill = h('i');
    this.timerText = h('span', { class: 'hud-timer-text' });
    this.timerEl = h('div', { class: 'hud-timer', hidden: true }, h('span', { class: 'hud-timer-track' }, this.timerFill), this.timerText);
    const pauseBtn = h('button', { class: 'icon-btn', type: 'button', 'data-i18n-label': 'pause' }, icon('pause', 20));
    this.slot = h('div', { class: 'grid-slot', 'data-slot': 'game' });
    const scoreWrap = h('div', { class: 'hud-score' }, this.scoreEl, h('span', { class: 'hud-label', 'data-i18n': 'score' }));
    for (let i = 0; i < 4; i++) {
      const p = h('span', { class: 'score-pop' });
      this.pops.push(p);
      scoreWrap.appendChild(p);
    }

    this.el = h(
      'section',
      { class: 'screen hud' },
      h(
        'header',
        { class: 'hud-top' },
        h('div', { class: 'hud-stat' }, h('span', { class: 'hud-label', 'data-i18n': 'level' }), this.levelEl, this.livesEl),
        scoreWrap,
        h('div', { class: 'hud-right' }, pauseBtn),
      ),
      h(
        'div',
        { class: 'hud-sub' },
        this.modeEl,
        h('span', { class: 'hud-mini' }, h('span', { class: 'hud-mini-label', 'data-i18n': 'best' }), this.bestEl),
        h('span', { class: 'hud-mini' }, h('span', { class: 'hud-mini-label', 'data-i18n': 'streak' }), this.streakEl),
      ),
      this.timerEl,
      this.dotsEl,
      this.slot,
      h('footer', { class: 'hud-foot' }, this.statusEl, this.progressEl),
    );
    onPress(pauseBtn, onPause);
  }

  /** Prepare for a run of `mode` with `lives` lives and the mode's current best. */
  reset(mode: ModeId, lives: number, best: number): void {
    this.mode = mode;
    this.maxLives = lives;
    this.best = best;
    gsap.killTweensOf(this.shownScore);
    this.shownScore.v = 0;
    this.scoreEl.textContent = '0';
    this.levelEl.textContent = '1';
    this.streakEl.textContent = '0';
    this.bestEl.textContent = best ? formatNumber(best) : '—';
    this.bestEl.classList.remove('beaten');
    this.livesEl.replaceChildren(...Array.from({ length: lives }, () => h('i', { class: 'on' })));
    this.livesEl.hidden = lives <= 1;
    this.modeEl.replaceChildren(icon(MODE_ICON[mode], 14), h('span', {}, tk(mode === 'daily' ? 'modeShort_daily' : `mode_${mode}`)));
    this.setDots(0, 0);
    this.setLives(lives);
    this.setStatus(null);
    this.setTimer(null, 1);
  }

  /** Remaining lives as small tiles; the one just lost breaks away. */
  setLives(n: number, animateLoss = false): void {
    const pips = Array.from(this.livesEl.children) as HTMLElement[];
    pips.forEach((p, i) => {
      const on = i < n;
      const lost = animateLoss && i === n;
      p.className = on ? 'on' : lost ? 'lost' : '';
    });
    this.livesEl.setAttribute('aria-label', `${t('lives')}: ${n}/${this.maxLives}`);
    this.livesEl.dataset.count = String(n);
  }

  setScoreInstant(score: number): void {
    gsap.killTweensOf(this.shownScore);
    this.shownScore.v = score;
    this.scoreEl.textContent = formatNumber(score);
  }

  setLevel(level: number): void {
    this.levelEl.textContent = String(level);
    this.levelEl.classList.remove('bump');
    void this.levelEl.offsetWidth;
    this.levelEl.classList.add('bump');
  }

  setStreak(n: number): void {
    this.streakEl.textContent = String(n);
  }

  setScore(score: number, gained = 0): void {
    gsap.to(this.shownScore, {
      v: score,
      duration: 0.45,
      ease: 'power2.out',
      overwrite: true,
      onUpdate: () => {
        this.scoreEl.textContent = formatNumber(this.shownScore.v);
      },
    });
    if (this.best > 0 && score > this.best && !this.bestEl.classList.contains('beaten')) {
      this.bestEl.classList.add('beaten');
    }
    if (this.bestEl.classList.contains('beaten')) this.bestEl.textContent = formatNumber(score);
    if (gained > 0) {
      const p = this.pops[this.popIndex++ % this.pops.length];
      p.textContent = `+${gained}`;
      p.classList.remove('show');
      void p.offsetWidth;
      p.classList.add('show');
    }
  }

  /** Progress pills for a sequence of `total` tiles with `done` already entered. */
  setDots(total: number, done: number, error = -1): void {
    const el = this.dotsEl;
    el.classList.toggle('dense', total > 12);
    while (el.children.length < total) el.appendChild(h('i', {}));
    while (el.children.length > total) el.lastChild!.remove();
    for (let i = 0; i < total; i++) {
      const state: DotState = i === error ? 'error' : i < done ? 'done' : 'pending';
      (el.children[i] as HTMLElement).className = state;
    }
    this.progress = [done, total];
    this.renderProgress();
  }

  private renderProgress(): void {
    const [done, total] = this.progress;
    const show = total > 0 && (this.statusKey === 'yourTurn' || this.statusKey === 'yourTurnReverse' || this.statusKey === 'yourTurnVisual');
    this.progressEl.textContent = show ? tf('progressText', { done, left: total - done }) : '';
  }

  /** Countdown bar (Timed mode). `left` = seconds left, or null to hide. */
  setTimer(left: number | null, ratio: number): boolean {
    if (left === null) {
      // Called every frame: touch the DOM only when something actually changes.
      if (!this.timerEl.hidden) this.timerEl.hidden = true;
      this.lastTimerSec = -1;
      return false;
    }
    if (this.timerEl.hidden) this.timerEl.hidden = false;
    this.timerFill.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio)).toFixed(3)})`;
    const low = left <= 3;
    if (low !== this.timerEl.classList.contains('low')) this.timerEl.classList.toggle('low', low);
    const sec = Math.ceil(left);
    const txt = `${left.toFixed(1)} s`;
    if (this.timerText.textContent !== txt) this.timerText.textContent = txt;
    const tick = sec !== this.lastTimerSec && sec <= 3 && sec > 0;
    this.lastTimerSec = sec;
    return tick;
  }

  /** Mode-aware guidance line. */
  setStatus(key: TKey | null, tone: 'neutral' | 'good' | 'bad' = 'neutral'): void {
    if (key === 'watch' && this.mode === 'reverse') key = 'watchReverse';
    if (key === 'watch' && this.mode === 'visual') key = 'watchVisual';
    if (key === 'yourTurn' && this.mode === 'reverse') key = 'yourTurnReverse';
    if (key === 'yourTurn' && this.mode === 'visual') key = 'yourTurnVisual';
    this.statusKey = key;
    this.statusTone = tone;
    this.statusEl.textContent = key ? t(key) : '';
    this.statusEl.dataset.tone = tone;
    this.statusEl.dataset.key = key ?? '';
    this.statusEl.classList.remove('flash');
    void this.statusEl.offsetWidth;
    if (key) this.statusEl.classList.add('flash');
    this.renderProgress();
  }

  /** Re-translate dynamic text after a language switch. */
  refreshLang(): void {
    if (this.statusKey) this.statusEl.textContent = t(this.statusKey);
    this.statusEl.dataset.tone = this.statusTone;
    this.modeEl.lastElementChild!.textContent = tk(this.mode === 'daily' ? 'modeShort_daily' : `mode_${this.mode}`);
    this.renderProgress();
  }

  enter(): void {
    this.el.classList.add('active');
  }

  leave(): void {
    this.el.classList.remove('active');
  }
}
