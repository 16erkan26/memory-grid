import { gsap } from 'gsap';
import type { RunSummary } from '../game/GameState';
import type { RecordResult, Stats } from '../storage/SaveManager';
import { h, icon, onPress } from './dom';
import { formatNumber, type TKey } from './i18n';

/** End-of-run card with the run's numbers, the all-time best and the two exits. */
export class ResultScreen {
  readonly el: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly badgeEl: HTMLElement;
  private readonly cells = new Map<string, HTMLElement>();
  private readonly shown = { v: 0 };
  private readonly primary: HTMLButtonElement;

  constructor(onReplay: () => void, onMenu: () => void) {
    this.scoreEl = h('div', { class: 'result-score' }, '0');
    this.badgeEl = h('div', { class: 'badge', 'data-i18n': 'newBest' });
    const grid = h('dl', { class: 'result-grid' });
    const fields: Array<[string, TKey]> = [
      ['level', 'reached'],
      ['correct', 'correct'],
      ['wrong', 'wrong'],
      ['streak', 'longestStreak'],
      ['best', 'bestScore'],
      ['high', 'highestLevel'],
    ];
    for (const [id, key] of fields) {
      const v = h('dd', {}, '0');
      this.cells.set(id, v);
      grid.appendChild(h('div', { class: 'result-cell' }, h('dt', { 'data-i18n': key }), v));
    }
    this.primary = h('button', { class: 'btn btn-primary', type: 'button' }, icon('replay', 20), h('span', { 'data-i18n': 'playAgain' }));
    const menuBtn = h('button', { class: 'btn btn-secondary', type: 'button' }, icon('home', 20), h('span', { 'data-i18n': 'mainMenu' }));
    this.el = h(
      'section',
      { class: 'screen result', 'aria-modal': 'true', role: 'dialog' },
      h(
        'div',
        { class: 'result-card' },
        h('p', { class: 'eyebrow', 'data-i18n': 'gameOver' }),
        this.scoreEl,
        h('p', { class: 'result-sub', 'data-i18n': 'totalScore' }),
        this.badgeEl,
        grid,
        h('div', { class: 'result-actions' }, this.primary, menuBtn),
      ),
    );
    onPress(this.primary, onReplay);
    onPress(menuBtn, onMenu);
  }

  show(run: RunSummary, rec: RecordResult, stats: Readonly<Stats>): void {
    const set = (id: string, v: string): void => {
      this.cells.get(id)!.textContent = v;
    };
    set('level', String(run.level));
    set('correct', formatNumber(run.correct));
    set('wrong', formatNumber(run.wrong));
    set('streak', String(run.bestStreak));
    set('best', formatNumber(stats.bestScore));
    set('high', String(stats.highestLevel));
    this.cells.get('best')!.classList.toggle('hl', rec.newBestScore);
    this.cells.get('high')!.classList.toggle('hl', rec.newHighestLevel);
    this.badgeEl.classList.toggle('visible', rec.newBestScore);

    this.shown.v = 0;
    this.scoreEl.textContent = '0';
    gsap.to(this.shown, {
      v: run.score,
      duration: Math.min(1.4, 0.4 + run.score / 1500),
      delay: 0.35,
      ease: 'power2.out',
      overwrite: true,
      onUpdate: () => {
        this.scoreEl.textContent = formatNumber(this.shown.v);
      },
    });
    this.el.classList.add('active');
    // Avoid an accidental "play again" from a tap that was meant for the board.
    this.primary.disabled = true;
    gsap.delayedCall(0.6, () => {
      this.primary.disabled = false;
    });
  }

  hide(): void {
    this.el.classList.remove('active');
  }
}
