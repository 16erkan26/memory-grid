import { MODES } from '../config/modes';
import { gsap } from 'gsap';
import type { RunSummary } from '../game/GameState';
import type { ModeStats, RecordResult } from '../storage/SaveManager';
import { levelFromXp, type AfterRun } from '../progress/Progression';
import { h, icon, onPress } from './dom';
import { formatMs, formatNumber, formatPercent, t, tf, tk } from './i18n';
import { badgeMedal, MODE_ICON, modeName, progressBar } from './parts';
import { SETTLE } from './motion';

/** End-of-run card: score, the run's numbers, records, XP gained and new badges. */
export class ResultScreen {
  readonly el: HTMLElement;
  private readonly card: HTMLElement;
  private readonly modeEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly badgeEl: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly xpWrap: HTMLElement;
  private readonly unlocks: HTMLElement;
  private readonly shown = { v: 0 };
  private readonly primary: HTMLButtonElement;
  private readonly xpBar = progressBar('xp-bar');
  private readonly xpLabel: HTMLElement;
  private readonly xpGain: HTMLElement;

  constructor(onReplay: () => void, onMenu: () => void) {
    this.modeEl = h('p', { class: 'result-mode' });
    this.titleEl = h('p', { class: 'eyebrow' });
    this.scoreEl = h('div', { class: 'result-score' }, '0');
    this.badgeEl = h('div', { class: 'badge-pill', 'data-i18n': 'newBest' });
    this.grid = h('dl', { class: 'result-grid' });
    this.xpLabel = h('span', { class: 'xp-label' });
    this.xpGain = h('strong', { class: 'xp-gain' });
    this.xpWrap = h('div', { class: 'result-xp' }, h('div', { class: 'xp-row' }, this.xpLabel, this.xpGain), this.xpBar.el);
    this.unlocks = h('div', { class: 'result-unlocks' });
    this.primary = h('button', { class: 'btn btn-primary', type: 'button' }, icon('replay', 20), h('span', { 'data-i18n': 'playAgain' }));
    const menuBtn = h('button', { class: 'btn btn-secondary', type: 'button' }, icon('home', 20), h('span', { 'data-i18n': 'mainMenu' }));
    this.card = h(
      'div',
      { class: 'result-card' },
      this.modeEl,
      this.titleEl,
      this.scoreEl,
      h('p', { class: 'result-sub', 'data-i18n': 'totalScore' }),
      this.badgeEl,
      this.grid,
      this.xpWrap,
      this.unlocks,
      h('div', { class: 'result-actions' }, this.primary, menuBtn),
    );
    this.el = h('section', { class: 'screen result', 'aria-modal': 'true', role: 'dialog' }, this.card);
    onPress(this.primary, onReplay);
    onPress(menuBtn, onMenu);
  }

  show(run: RunSummary, rec: RecordResult, ms: Readonly<ModeStats>, prog: AfterRun, xpBefore: number): void {
    this.modeEl.replaceChildren(icon(MODE_ICON[run.mode], 14), h('span', {}, modeName(run.mode)));
    this.titleEl.textContent = t(run.win ? 'challengeDone' : MODES[run.mode].lives === 0 ? 'sessionDone' : 'gameOver');
    this.card.classList.toggle('win', run.win);
    const picks = run.correct + run.wrong;
    const cell = (label: string, value: string, hl = false): HTMLElement =>
      h('div', { class: 'result-cell' }, h('dt', {}, label), h('dd', { class: hl ? 'hl' : '' }, value));
    this.grid.replaceChildren(
      cell(t('reached'), String(run.level), rec.newHighestLevel),
      cell(t('accuracy'), formatPercent(picks ? run.correct / picks : null)),
      cell(t('reaction'), formatMs(run.reactionCount ? run.reactionSumMs / run.reactionCount : null)),
      cell(t('correct'), formatNumber(run.correct)),
      cell(t('longestStreak'), String(run.bestStreak)),
      cell(t('bestScore'), formatNumber(ms.best), rec.newBestScore),
    );
    this.badgeEl.classList.toggle('visible', rec.newBestScore);

    // XP bar animates from the old to the new position (wrapping on level-up).
    const before = levelFromXp(xpBefore);
    const after = levelFromXp(xpBefore + prog.xpGained);
    this.xpGain.textContent = tf('xpGained', { n: prog.xpGained });
    this.xpLabel.textContent = tf('playerLevel', { n: before.level });
    this.xpBar.set(before.into / before.need);
    const st = { r: before.into / before.need, lv: before.level };
    gsap.timeline({ delay: 0.7 })
      .to(st, {
        r: after.level > before.level ? 1 : after.into / after.need,
        duration: 0.8,
        ease: SETTLE,
        onUpdate: () => this.xpBar.set(st.r),
      })
      .add(() => {
        if (after.level > before.level) {
          this.xpLabel.textContent = tf('playerLevel', { n: after.level });
          this.xpWrap.classList.add('levelup');
          this.xpBar.set(0);
          gsap.to(st, { r: after.into / after.need, duration: 0.6, ease: SETTLE, onUpdate: () => this.xpBar.set(st.r) });
        }
      });
    this.xpWrap.classList.remove('levelup');

    const items: HTMLElement[] = [];
    for (const e of prog.events) {
      if (e.k === 'badge') items.push(h('div', { class: 'unlock-chip' }, badgeMedal(e.id, true, 'sm'), h('span', {}, tk(`badge_${e.id}`))));
      if (e.k === 'quest') items.push(h('div', { class: 'unlock-chip' }, h('span', { class: 'chip-icon' }, icon('target', 14)), h('span', {}, tk(`q_${e.id}`))));
      if (e.k === 'unlock') items.push(h('div', { class: 'unlock-chip gold' }, h('span', { class: 'chip-icon' }, icon('gift', 14)), h('span', {}, tk(`${e.reward.kind}_${e.reward.id}`))));
    }
    this.unlocks.replaceChildren(...items);
    this.unlocks.hidden = items.length === 0;

    this.shown.v = 0;
    this.scoreEl.textContent = '0';
    gsap.to(this.shown, {
      v: run.score,
      duration: Math.min(1.4, 0.4 + run.score / 1500),
      delay: 0.35,
      ease: SETTLE,
      overwrite: true,
      onUpdate: () => {
        this.scoreEl.textContent = formatNumber(this.shown.v);
      },
    });
    this.el.classList.add('active');
    this.card.scrollTop = 0;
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
