import { gsap } from 'gsap';
import { h, icon, onPress } from './dom';
import { formatNumber, t, tf, tk, type TKey } from './i18n';
import { MODE_ICON } from './parts';
import { COLOR_KEYS, COLOR_SET, type ModeId } from '../config/modes';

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
  private readonly targetEl: HTMLElement;
  private readonly liveEl: HTMLElement;
  private readonly srGrid: HTMLElement;
  private board = 4;
  /** Practice: the direction the player chose. */
  practiceOrder: 'forward' | 'reverse' | 'mirror' = 'forward';
  /** Screen-reader / keyboard tile buttons feed taps here. */
  onTile: ((i: number) => void) | null = null;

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
    // Accessible twin of the WebGL board: real buttons (invisible, never hit-tested by
    // touch) so screen readers and keyboards can play. Taps still go to the canvas.
    this.srGrid = h('div', { class: 'sr-grid', role: 'group', 'data-i18n-label': 'board' });
    this.slot.appendChild(this.srGrid);
    this.targetEl = h('span', { class: 'hud-target', hidden: true });
    this.liveEl = h('span', { class: 'sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });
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
      h('footer', { class: 'hud-foot' }, this.targetEl, this.statusEl, this.progressEl),
      this.liveEl,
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
    this.livesEl.hidden = lives === 1;
    this.livesEl.classList.toggle('infinite', lives === 0);
    if (lives === 0) this.livesEl.replaceChildren(h('b', {}, '∞'));
    this.setColorTarget(null);
    this.renderModeChip();
    this.setDots(0, 0);
    this.setLives(lives);
    this.setStatus(null);
    this.setTimer(null, 1);
  }

  /** Remaining lives as small tiles; the one just lost breaks away. */
  setLives(n: number, animateLoss = false): void {
    if (this.maxLives === 0) {
      this.livesEl.setAttribute('aria-label', t('unlimitedLives'));
      return;
    }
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
    const show = total > 0 && this.statusKey !== null && this.statusKey.startsWith('yourTurn');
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
    if (key === 'watch' && this.mode === 'visual') key = 'watchVisual';
    const order = this.mode === 'practice' ? this.practiceOrder : this.mode;
    if (key === 'watch' && order === 'reverse') key = 'watchReverse';
    if (key === 'yourTurn' && order === 'reverse') key = 'yourTurnReverse';
    if (key === 'yourTurn' && order === 'mirror') key = 'yourTurnMirror';
    if (key === 'watch' && order === 'mirror') key = 'watchMirror';
    if (key === 'yourTurn' && this.mode === 'visual') key = 'yourTurnVisual';
    if (key === 'watch' && this.mode === 'color') key = 'watchColor';
    if (key === 'yourTurn' && this.mode === 'color') key = 'yourTurnColor';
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

  /** Colour mode: show which colour has to be entered (null hides it). */
  setColorTarget(idx: number | null): void {
    if (idx === null) {
      this.targetEl.hidden = true;
      return;
    }
    const name = t(`color_${COLOR_KEYS[idx]}` as TKey);
    const hex = `#${COLOR_SET[idx].toString(16).padStart(6, '0')}`;
    this.targetEl.hidden = false;
    this.targetEl.replaceChildren(h('i', { style: `background:${hex};box-shadow:0 0 12px ${hex}` }), h('span', {}, tf('onlyColor', { color: name })));
    this.announce(tf('onlyColor', { color: name }));
  }

  /** Board size (tiles per side): rebuilds the accessible tile buttons. */
  setBoard(n: number): void {
    this.board = n;
    this.srGrid.style.setProperty('--n', String(n));
    const kids: HTMLElement[] = [];
    for (let i = 0; i < n * n; i++) {
      const b = h('button', { type: 'button', tabindex: '-1', 'aria-label': tf('tileLabel', { r: Math.floor(i / n) + 1, c: (i % n) + 1 }) });
      onPress(b, () => this.onTile?.(i));
      kids.push(b);
    }
    this.srGrid.replaceChildren(...kids);
    this.renderModeChip();
  }

  /** Enable the accessible tile buttons while the player may answer. */
  setInputEnabled(on: boolean): void {
    for (const b of Array.from(this.srGrid.children) as HTMLButtonElement[]) {
      b.tabIndex = on ? 0 : -1;
      b.setAttribute('aria-disabled', String(!on));
    }
  }

  /** Polite screen-reader announcement (e.g. each tile of the sequence while it is shown). */
  announce(text: string): void {
    this.liveEl.textContent = text;
  }

  tileName(i: number): string {
    return tf('tileLabel', { r: Math.floor(i / this.board) + 1, c: (i % this.board) + 1 });
  }

  private renderModeChip(): void {
    const name = tk(this.mode === 'daily' ? 'modeShort_daily' : `mode_${this.mode}`);
    const label = this.mode === 'grow' || this.mode === 'practice' ? `${name} · ${this.board}×${this.board}` : name;
    this.modeEl.replaceChildren(icon(MODE_ICON[this.mode], 14), h('span', {}, label));
  }

  /** Re-translate dynamic text after a language switch. */
  refreshLang(): void {
    if (this.statusKey) this.statusEl.textContent = t(this.statusKey);
    this.statusEl.dataset.tone = this.statusTone;
    this.renderModeChip();
    this.setBoard(this.board);
    this.renderProgress();
  }

  enter(): void {
    this.el.classList.add('active');
  }

  leave(): void {
    this.el.classList.remove('active');
  }
}
