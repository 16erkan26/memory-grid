import { gsap } from 'gsap';
import { h, icon, onPress } from './dom';
import { formatNumber, t, type TKey } from './i18n';
import { MAX_LIVES } from '../game/GameState';

type DotState = 'pending' | 'done' | 'error';

/**
 * In-game heads-up display: level, animated score, sequence progress and a slim status
 * line. Kept deliberately small so the board gets the screen.
 */
export class GameHUD {
  readonly el: HTMLElement;
  readonly slot: HTMLElement;
  private readonly levelEl: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly streakEl: HTMLElement;
  private readonly dotsEl: HTMLElement;
  private readonly livesEl: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly pops: HTMLElement[] = [];
  private popIndex = 0;
  private readonly shownScore = { v: 0 };
  private statusKey: TKey | null = null;

  constructor(onPause: () => void) {
    this.levelEl = h('span', { class: 'hud-value' }, '1');
    this.scoreEl = h('span', { class: 'hud-score-value' }, '0');
    this.streakEl = h('span', { class: 'hud-value' }, '0');
    this.dotsEl = h('div', { class: 'hud-dots', 'aria-hidden': 'true' });
    this.livesEl = h('div', { class: 'hud-lives', role: 'img' });
    for (let i = 0; i < MAX_LIVES; i++) this.livesEl.appendChild(h('i', { class: 'on' }));
    this.statusEl = h('span', { class: 'hud-status-text', role: 'status', 'aria-live': 'polite' });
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
      this.dotsEl,
      this.slot,
      h(
        'footer',
        { class: 'hud-foot' },
        this.statusEl,
        h('span', { class: 'hud-streak' }, h('span', { 'data-i18n': 'streak' }), this.streakEl),
      ),
    );
    onPress(pauseBtn, onPause);
  }

  reset(): void {
    gsap.killTweensOf(this.shownScore);
    this.shownScore.v = 0;
    this.scoreEl.textContent = '0';
    this.levelEl.textContent = '1';
    this.streakEl.textContent = '0';
    this.setDots(0, 0);
    this.setLives(MAX_LIVES);
    this.setStatus(null);
  }

  /** Remaining lives as small tiles; the one just lost breaks away. */
  setLives(n: number, animateLoss = false): void {
    const pips = Array.from(this.livesEl.children) as HTMLElement[];
    pips.forEach((p, i) => {
      const on = i < n;
      const lost = animateLoss && i === n;
      p.className = on ? 'on' : lost ? 'lost' : '';
    });
    this.livesEl.setAttribute('aria-label', `${t('lives')}: ${n}/${MAX_LIVES}`);
    this.livesEl.dataset.count = String(n);
  }

  /** Jump the score display to a value without animation (continuing a saved run). */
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
    if (gained > 0) {
      const p = this.pops[this.popIndex++ % this.pops.length];
      p.textContent = `+${gained}`;
      p.classList.remove('show');
      void p.offsetWidth;
      p.classList.add('show');
    }
  }

  /** Build progress pills for a sequence of `total` tiles with `done` already entered. */
  setDots(total: number, done: number, error = -1): void {
    const el = this.dotsEl;
    while (el.children.length < total) el.appendChild(h('i', {}));
    while (el.children.length > total) el.lastChild!.remove();
    for (let i = 0; i < total; i++) {
      const state: DotState = i === error ? 'error' : i < done ? 'done' : 'pending';
      (el.children[i] as HTMLElement).className = state;
    }
  }

  setStatus(key: TKey | null, tone: 'neutral' | 'good' | 'bad' = 'neutral'): void {
    this.statusKey = key;
    this.statusEl.textContent = key ? t(key) : '';
    this.statusEl.dataset.tone = tone;
    this.statusEl.classList.remove('flash');
    void this.statusEl.offsetWidth;
    if (key) this.statusEl.classList.add('flash');
  }

  /** Re-translate dynamic text after a language switch. */
  refreshLang(): void {
    if (this.statusKey) this.statusEl.textContent = t(this.statusKey);
  }

  enter(): void {
    this.el.classList.add('active');
  }

  leave(): void {
    this.el.classList.remove('active');
  }
}
