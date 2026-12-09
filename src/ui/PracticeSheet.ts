import { GRID_SIZES, practiceMaxLength, type PracticeConfig } from '../config/modes';
import type { SaveManager } from '../storage/SaveManager';
import { levelFromXp, rewardLevel } from '../progress/Progression';
import { h, icon, onPress } from './dom';
import { formatNumber, t, tf, type TKey } from './i18n';
import { Sheet } from './Sheet';

export interface PracticeActions {
  change(p: PracticeConfig): void;
  start(): void;
}

/**
 * Practice area setup: board size (2×2 – 6×6, the large boards are level rewards),
 * sequence length, playback speed, direction, growing rounds and weak-tile focus.
 * Practice has unlimited lives and earns half XP; it never touches the mode records.
 */
export class PracticeSheet {
  readonly sheet = new Sheet('practiceArea');

  constructor(
    private readonly save: SaveManager,
    private readonly actions: PracticeActions,
  ) {}

  open(): void {
    this.render();
    this.sheet.show();
  }

  private get cfg(): PracticeConfig {
    return { ...this.save.settings.practice };
  }

  private set(patch: Partial<PracticeConfig>): void {
    const next = { ...this.cfg, ...patch };
    next.length = Math.max(2, Math.min(practiceMaxLength(next.size), next.length));
    this.actions.change(next);
    this.render();
  }

  render(): void {
    const p = this.cfg;
    const level = levelFromXp(this.save.profile.xp).level;

    const seg = <V extends string | number>(label: TKey, opts: Array<[V, string, number?]>, cur: V, pick: (v: V) => void): HTMLElement => {
      const row = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t(label) });
      for (const [v, text, need] of opts) {
        const locked = need !== undefined && level < need;
        const b = h(
          'button',
          { class: `seg${v === cur ? ' on' : ''}${locked ? ' locked' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(v === cur) },
          locked ? icon('lock', 12) : null,
          h('span', {}, text),
        );
        if (locked) {
          b.disabled = true;
          b.title = tf('unlockAt', { n: need });
        }
        onPress(b, () => {
          if (!locked) pick(v);
        });
        row.appendChild(b);
      }
      return h('div', { class: 'set-row set-row-col' }, h('div', { class: 'set-label' }, h('span', {}, t(label))), row);
    };

    const max = practiceMaxLength(p.size);
    const minus = h('button', { class: 'icon-btn small', type: 'button', 'aria-label': '−' }, h('span', { class: 'step-sign' }, '−'));
    const plus = h('button', { class: 'icon-btn small', type: 'button', 'aria-label': '+' }, h('span', { class: 'step-sign' }, '+'));
    minus.disabled = p.length <= 2;
    plus.disabled = p.length >= max;
    onPress(minus, () => this.set({ length: p.length - 1 }));
    onPress(plus, () => this.set({ length: p.length + 1 }));
    const stepper = h(
      'div',
      { class: 'set-row' },
      h('div', { class: 'set-label' }, h('span', {}, t('length')), h('small', {}, tf('lengthNote', { max }))),
      h('div', { class: 'stepper' }, minus, h('strong', { class: 'stepper-value', 'aria-live': 'polite' }, String(p.length)), plus),
    );

    const toggle = (label: TKey, note: TKey, on: boolean, flip: () => void): HTMLElement => {
      const sw = h('button', { class: 'switch', role: 'switch', type: 'button', 'aria-checked': String(on), 'aria-label': t(label) }, h('i'));
      onPress(sw, flip);
      return h('div', { class: 'set-row' }, h('div', { class: 'set-label' }, h('span', {}, t(label)), h('small', {}, t(note))), sw);
    };
    const hasData = (this.save.tileStats(p.size)?.shown.reduce((a, b) => a + b, 0) ?? 0) > 0;

    const ms = this.save.modeStats('practice');
    const start = h('button', { class: 'btn btn-primary', type: 'button' }, icon('play', 18), h('span', {}, t('startPractice')));
    onPress(start, () => {
      this.sheet.hide();
      this.actions.start();
    });

    this.sheet.body.replaceChildren(
      h('p', { class: 'mode-desc' }, t('practiceLead')),
      h(
        'div',
        { class: 'set-group' },
        seg<number>(
          'board',
          GRID_SIZES.map((n) => [n, `${n}×${n}`, rewardLevel('grid', String(n))] as [number, string, number]),
          p.size,
          (v) => this.set({ size: v as PracticeConfig['size'] }),
        ),
        stepper,
        seg<PracticeConfig['speed']>('speed', [['slow', t('speedSlow')], ['normal', t('speedNormal')], ['fast', t('speedFast')]], p.speed, (v) => this.set({ speed: v })),
        seg<PracticeConfig['order']>('direction', [['forward', t('dirForward')], ['reverse', t('dirReverse')], ['mirror', t('dirMirror')]], p.order, (v) => this.set({ order: v })),
        toggle('growRounds', 'growRoundsNote', p.grow, () => this.set({ grow: !p.grow })),
        toggle('focusWeak', hasData ? 'focusWeakNote' : 'focusWeakNoData', p.focus, () => this.set({ focus: !p.focus })),
      ),
      h('p', { class: 'set-note' }, ms.levels ? tf('practiceRounds', { n: formatNumber(ms.levels) }) : t('practiceRewards')),
      h('div', { class: 'pause-actions' }, start),
    );
  }
}
