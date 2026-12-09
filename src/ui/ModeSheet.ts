import { addDays, dayKey, MODES, parseDayKey, type ModeId } from '../config/modes';
import type { SaveManager } from '../storage/SaveManager';
import { dailyChallengeStreak } from '../progress/Progression';
import { h, icon, onPress } from './dom';
import { formatNumber, formatPercent, getLang, t, tf, tk } from './i18n';
import { MODE_ICON, modeName } from './parts';
import { Sheet } from './Sheet';

/** Details of one mode: rules, personal records and (Daily) the recent calendar. */
export class ModeSheet {
  readonly sheet = new Sheet('rules');
  private mode: ModeId = 'classic';

  constructor(
    private readonly save: SaveManager,
    private readonly onPlay: (m: ModeId) => void,
  ) {}

  open(m: ModeId): void {
    this.mode = m;
    this.render();
    this.sheet.show();
  }

  render(): void {
    const m = this.mode;
    const def = MODES[m];
    const ms = this.save.modeStats(m);
    const fact = (ic: string, text: string): HTMLElement => h('li', {}, icon(ic, 16), h('span', {}, text));
    const facts = h(
      'ul',
      { class: 'mode-facts' },
      fact('flame', def.lives === 0 ? t('unlimitedLives') : def.lives === 1 ? t('oneLife') : tf('livesN', { n: def.lives })),
      fact('star', def.finalLevel ? tf('levelsN', { n: def.finalLevel }) : t('unlimited')),
      fact('grid', m === 'grow' ? t('boardGrows') : def.id === 'precision' || def.ghost ? '2×2 → 5×5' : def.adaptive ? '2×2 → 5×5+' : '4×4'),
      def.tapLimit ? fact('timer', t('tapClock')) : null,
      def.ghost ? fact('eye', t('shownOnce')) : null,
      def.adaptive ? fact('zen', t('adaptiveLen')) : null,
    );
    const cell = (label: string, value: string): HTMLElement => h('div', { class: 'result-cell' }, h('dt', {}, label), h('dd', {}, value));
    const grid = h(
      'dl',
      { class: 'result-grid' },
      cell(t('bestScore'), ms.best ? formatNumber(ms.best) : '—'),
      cell(t('highestLevel'), ms.highestLevel ? String(ms.highestLevel) : '—'),
      cell(t('gamesPlayed'), formatNumber(ms.games)),
      cell(t('accuracy'), formatPercent(ms.correct + ms.wrong ? ms.correct / (ms.correct + ms.wrong) : null)),
    );
    const parts: Array<HTMLElement | null> = [
      h('div', { class: 'mode-sheet-head' }, h('span', { class: 'mode-icon big' }, icon(MODE_ICON[m], 26)), h('div', {}, h('h3', { class: 'mode-sheet-title' }, modeName(m)), facts)),
      h('p', { class: 'mode-desc' }, tk(`modeDesc_${m}`)),
      grid,
    ];
    if (m === 'daily') {
      const today = dayKey();
      const loc = getLang() === 'tr' ? 'tr-TR' : 'en-US';
      const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
      const cal = h(
        'div',
        { class: 'daily-cal' },
        ...days.map((d) => {
          const r = this.save.daily[d];
          const date = parseDayKey(d);
          return h(
            'div',
            { class: `daily-day${r?.done ? ' done' : r ? ' tried' : ''}${d === today ? ' today' : ''}`, title: r ? `${formatNumber(r.best)}` : '' },
            h('small', {}, date.toLocaleDateString(loc, { weekday: 'narrow' })),
            h('span', {}, r?.done ? icon('check', 14) : String(date.getDate())),
          );
        }),
      );
      parts.push(
        h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, t('dailyCalendar')), h('span', { class: 'section-meta' }, `${t('dailyStreak')}: ${dailyChallengeStreak(this.save)}`)),
        cal,
      );
    }
    const run = this.save.run(m);
    const play = h('button', { class: 'btn btn-primary', type: 'button' }, icon('play', 18), h('span', {}, t(run ? 'continueRun' : 'play')));
    onPress(play, () => {
      this.sheet.hide();
      this.onPlay(m);
    });
    parts.push(h('div', { class: 'pause-actions' }, play));
    this.sheet.body.replaceChildren(...parts.filter((p): p is HTMLElement => p !== null));
  }
}
