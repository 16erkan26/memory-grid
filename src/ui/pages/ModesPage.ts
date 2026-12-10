import type { SaveManager } from '../../storage/SaveManager';
import { dayKey, MODE_ORDER, MODES, type ModeId } from '../../config/modes';
import { h, icon, onPress } from '../dom';
import { formatNumber, t, tf, tk } from '../i18n';
import { MODE_ICON, modeName } from '../parts';

/** Every game mode in one place. Picking one selects it and returns to Home. */
export class ModesPage {
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly desc: HTMLElement;

  constructor(
    private readonly save: SaveManager,
    private readonly current: () => ModeId,
    private readonly pick: (m: ModeId) => void,
  ) {
    this.grid = h('div', { class: 'mode-grid' });
    this.desc = h('p', { class: 'modes-desc' });
    this.scroller = h('div', { class: 'page-scroll' }, h('div', { class: 'page-inner' }, this.grid, this.desc));
    this.el = h(
      'section',
      { class: 'page page-modes', 'data-page': 'modes' },
      h('header', { class: 'appbar' }, h('h1', { class: 'page-title', 'data-i18n': 'modes' })),
      this.scroller,
    );
  }

  render(): void {
    const today = this.save.daily[dayKey()];
    const cur = this.current();
    this.desc.textContent = tk(`modeDesc_${cur}`);
    this.grid.replaceChildren(
      ...MODE_ORDER.map((m) => {
        const ms = this.save.modeStats(m);
        const sub =
          m === 'daily'
            ? today?.done
              ? t('todayDone')
              : tf('levelsN', { n: MODES.daily.finalLevel })
            : ms.best
              ? `${t('best')} ${formatNumber(ms.best)}`
              : tk(`modeTag_${m}`);
        const b = h(
          'button',
          {
            class: `mode-card${m === cur ? ' selected' : ''}${m === 'daily' && today?.done ? ' done' : ''}`,
            type: 'button',
            'aria-pressed': String(m === cur),
          },
          h('span', { class: 'mode-icon' }, icon(MODE_ICON[m], 20)),
          h('span', { class: 'mode-name' }, m === 'daily' ? tk('modeShort_daily') : modeName(m)),
          h('span', { class: 'mode-sub' }, sub),
          this.save.run(m) ? h('i', { class: 'mode-resume', 'aria-hidden': 'true' }) : null,
        );
        onPress(b, () => this.pick(m));
        return b;
      }),
    );
  }
}
