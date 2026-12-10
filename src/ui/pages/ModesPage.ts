import type { SaveManager } from '../../storage/SaveManager';
import { dayKey, GRID_SIZES, type ModeId } from '../../config/modes';
import { h, icon, onPress } from '../dom';
import { formatNumber, t, tk } from '../i18n';
import { MODE_ICON, modeName } from '../parts';

export interface ModesActions {
  /** Open a mode's rules / start sheet. */
  open(mode: ModeId): void;
  /** Practice area: choose a board size and select the practice mode. */
  practiceSize(size: number): void;
  openPractice(): void;
}

/** Categories keep the existing mode ids; they only group them for browsing. */
const GROUPS: Array<[string, ModeId[]]> = [
  ['groupCore', ['classic', 'reverse', 'timed', 'endless']],
  ['groupSkill', ['visual', 'mirror', 'color']],
  ['groupDaily', ['daily', 'grow']],
  ['groupCalm', ['relax', 'zen']],
];

/** Training centre: every game mode by category, plus the practice area with its board sizes. */
export class ModesPage {
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  private readonly body: HTMLElement;

  constructor(
    private readonly save: SaveManager,
    private readonly current: () => ModeId,
    private readonly actions: ModesActions,
  ) {
    this.body = h('div', { class: 'page-inner modes-inner' });
    this.scroller = h('div', { class: 'page-scroll' }, this.body);
    this.el = h(
      'section',
      { class: 'page page-modes', 'data-page': 'modes' },
      h('header', { class: 'appbar' }, h('h1', { class: 'page-title', 'data-i18n': 'trainingCentre' })),
      this.scroller,
    );
  }

  private row(m: ModeId, cur: ModeId): HTMLElement {
    const today = this.save.daily[dayKey()];
    const ms = this.save.modeStats(m);
    const run = this.save.run(m);
    const sub = m === 'daily' && today?.done ? t('todayDone') : ms.best ? `${t('best')} ${formatNumber(ms.best)}` : tk(`modeTag_${m}`);
    const b = h(
      'button',
      { class: `mode-row${m === cur ? ' current' : ''}`, type: 'button', 'aria-label': `${modeName(m)} — ${tk(`modeTag_${m}`)}` },
      h('span', { class: 'mode-row-icon' }, icon(MODE_ICON[m], 22)),
      h('span', { class: 'mode-row-text' }, h('strong', {}, modeName(m)), h('small', {}, sub)),
      run ? h('i', { class: 'mode-resume', 'aria-hidden': 'true' }) : null,
      icon('chevron', 18),
    );
    onPress(b, () => this.actions.open(m));
    return b;
  }

  render(): void {
    const cur = this.current();
    const p = this.save.settings.practice;
    const sections: HTMLElement[] = GROUPS.map(([key, ids]) =>
      h('section', { class: 'section' }, h('h2', { class: 'section-title', 'data-i18n': key }, tk(key)), h('div', { class: 'mode-list' }, ...ids.map((m) => this.row(m, cur)))),
    );

    const chips = GRID_SIZES.map((n) => {
      const on = cur === 'practice' && p.size === n;
      const b = h('button', { class: `size-pick${on ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on), 'aria-label': `${n}×${n}` }, `${n}×${n}`);
      onPress(b, () => this.actions.practiceSize(n));
      return b;
    });
    const setup = h('button', { class: 'link-btn', type: 'button' }, h('span', { 'data-i18n': 'customize' }, t('customize')), icon('chevron', 16));
    onPress(setup, () => this.actions.openPractice());
    const practice = h(
      'section',
      { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', 'data-i18n': 'practiceArea' }, t('practiceArea')), setup),
      h(
        'div',
        { class: 'practice-card' },
        h('p', { class: 'practice-desc' }, t('practiceDesc')),
        h('div', { class: 'size-picks', role: 'group', 'aria-label': t('board') }, ...chips),
        h(
          'div',
          { class: 'practice-facts' },
          h('span', {}, `${t('length')}: ${p.length}`),
          h('span', {}, `${t('speed')}: ${t(p.speed === 'slow' ? 'speedSlow' : p.speed === 'fast' ? 'speedFast' : 'speedNormal')}`),
        ),
        this.row('practice', cur),
      ),
    );
    this.body.replaceChildren(...sections, practice);
  }
}
