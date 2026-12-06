import { gsap } from 'gsap';
import type { GridManager } from '../grid/GridManager';
import { GRID_COLS, GRID_SIZE } from '../grid/GridManager';
import { TileAnimations } from '../grid/TileAnimations';
import type { Stats } from '../storage/SaveManager';
import type { SavedRun } from '../game/GameState';
import { MAX_LIVES } from '../game/GameState';
import { h, icon, onPress } from './dom';
import { formatNumber, t } from './i18n';

export interface MenuActions {
  play(): void;
  continueRun(): void;
  openStats(): void;
  openSettings(): void;
}

/**
 * Start screen: logo, records, a living 4×4 showcase and the PLAY button.
 * The showcase runs light waves across the real game grid and a slow parallax camera drift.
 */
export class MainMenu {
  readonly el: HTMLElement;
  readonly slot: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly lastEl: HTMLElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly continueBtn: HTMLButtonElement;
  private readonly continueInfo: HTMLElement;
  private showcase: gsap.core.Timeline | null = null;
  private patternIndex = 0;
  private cameraT = 0;
  private active = false;
  private startDelay: gsap.core.Tween | null = null;

  constructor(private readonly grid: GridManager, actions: MenuActions) {
    this.bestEl = h('span', { class: 'record-value' }, '0');
    this.lastEl = h('span', { class: 'record-value' }, '—');
    const mark = h('span', { class: 'logo-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
    const playBtn = h('button', { class: 'btn btn-primary btn-play', type: 'button' }, h('span', { 'data-i18n': 'play' }));
    this.playBtn = playBtn;
    this.continueInfo = h('small', { class: 'continue-info' });
    this.continueBtn = h(
      'button',
      { class: 'btn btn-primary btn-play btn-continue', type: 'button', hidden: true },
      h('span', { 'data-i18n': 'continueRun' }),
      this.continueInfo,
    );
    const statsBtn = h('button', { class: 'foot-btn', type: 'button' }, icon('stats'), h('span', { 'data-i18n': 'stats' }));
    const settingsBtn = h('button', { class: 'foot-btn', type: 'button' }, icon('settings'), h('span', { 'data-i18n': 'settings' }));
    this.slot = h('div', { class: 'grid-slot', 'data-slot': 'menu' });

    this.el = h(
      'section',
      { class: 'screen menu', 'aria-label': 'Memory Grid' },
      h(
        'header',
        { class: 'menu-head' },
        h('div', { class: 'logo' }, mark, h('h1', { class: 'logo-text' }, 'MEMORY', h('span', {}, 'GRID'))),
        h(
          'div',
          { class: 'records' },
          h('div', { class: 'record' }, h('span', { class: 'record-label', 'data-i18n': 'best' }), this.bestEl),
          h('div', { class: 'record-divider' }),
          h('div', { class: 'record' }, h('span', { class: 'record-label', 'data-i18n': 'lastLevel' }), this.lastEl),
        ),
      ),
      this.slot,
      h('div', { class: 'menu-actions' }, this.continueBtn, playBtn),
      h('nav', { class: 'menu-foot' }, statsBtn, settingsBtn),
    );

    onPress(playBtn, () => actions.play());
    onPress(this.continueBtn, () => actions.continueRun());
    onPress(statsBtn, () => actions.openStats());
    onPress(settingsBtn, () => actions.openSettings());
  }

  /**
   * With an unfinished run, CONTINUE becomes the main action and PLAY turns into a quieter
   * NEW GAME button underneath it.
   */
  setRun(run: Readonly<SavedRun> | null): void {
    const has = run !== null;
    this.continueBtn.hidden = !has;
    this.playBtn.classList.toggle('btn-primary', !has);
    this.playBtn.classList.toggle('btn-secondary', has);
    this.playBtn.classList.toggle('btn-new', has);
    (this.playBtn.firstChild as HTMLElement).dataset.i18n = has ? 'newGame' : 'play';
    (this.playBtn.firstChild as HTMLElement).textContent = t(has ? 'newGame' : 'play');
    if (run) {
      const pips = '●'.repeat(run.lives) + '○'.repeat(Math.max(0, MAX_LIVES - run.lives));
      this.continueInfo.textContent = `${t('level')} ${run.level}  ·  ${pips}`;
    }
  }

  setStats(s: Readonly<Stats>): void {
    this.bestEl.textContent = formatNumber(s.bestScore);
    this.lastEl.textContent = s.lastLevel > 0 ? String(s.lastLevel) : '—';
  }

  /** Light wave patterns played on the real grid. */
  private pattern(i: number): number[][] {
    const rc = (k: number): [number, number] => [Math.floor(k / GRID_COLS), k % GRID_COLS];
    const all = Array.from({ length: GRID_SIZE }, (_, k) => k);
    const groups = (key: (r: number, c: number) => number): number[][] => {
      const map = new Map<number, number[]>();
      for (const k of all) {
        const [r, c] = rc(k);
        const g = key(r, c);
        if (!map.has(g)) map.set(g, []);
        map.get(g)!.push(k);
      }
      return [...map.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    };
    switch (i % 4) {
      case 0:
        return groups((r, c) => r + c); // diagonal sweep
      case 1:
        return groups((r, c) => Math.round(Math.max(Math.abs(r - 1.5), Math.abs(c - 1.5)) * 2)); // centre ripple
      case 2:
        return groups((_, c) => c); // columns
      default: {
        // a short random "memory" phrase
        const pick = [...all].sort(() => Math.random() - 0.5).slice(0, 5);
        return pick.map((k) => [k]);
      }
    }
  }

  private runShowcase(): void {
    if (!this.active) return;
    const groups = this.pattern(this.patternIndex++);
    const single = groups.every((g) => g.length === 1);
    const step = single ? 0.42 : 0.16;
    const tl = gsap.timeline({ onComplete: () => this.runShowcase() });
    groups.forEach((g, gi) => {
      for (const k of g) {
        tl.add(() => {
          TileAnimations.shimmer(this.grid.tiles[k], 0, single ? 0.8 : 0.4, single ? 1 : 0.7);
        }, gi * step);
      }
    });
    tl.to({}, { duration: 1.6 });
    this.showcase = tl;
  }

  /** Per-frame camera drift; gives the board a slow, living parallax. */
  update(dt: number): void {
    if (!this.active) return;
    this.cameraT += dt;
    const t = this.cameraT;
    this.grid.setCamera(Math.sin(t * 0.45) * 0.55, Math.sin(t * 0.32 + 1.1) * 0.4 - 0.1);
  }

  enter(): void {
    this.active = true;
    this.el.classList.add('active');
    this.showcase?.kill();
    this.patternIndex = 0;
    this.startDelay?.kill();
    this.startDelay = gsap.delayedCall(0.5, () => this.runShowcase());
  }

  leave(): void {
    this.active = false;
    this.el.classList.remove('active');
    this.showcase?.kill();
    this.showcase = null;
    this.startDelay?.kill();
    this.startDelay = null;
  }
}
