import type { Stats } from '../storage/SaveManager';
import { h } from './dom';
import { formatDuration, formatNumber, type TKey } from './i18n';
import { Sheet } from './Sheet';

/** All-time statistics sheet. */
export class StatsPanel {
  readonly sheet = new Sheet('stats');
  private readonly values = new Map<string, HTMLElement>();

  constructor() {
    const rows: Array<[string, TKey]> = [
      ['highestLevel', 'highestLevel'],
      ['bestScore', 'bestScore'],
      ['totalScore', 'totalScore'],
      ['gamesPlayed', 'gamesPlayed'],
      ['correct', 'correct'],
      ['wrong', 'wrong'],
      ['accuracy', 'accuracy'],
      ['longestStreak', 'longestStreak'],
      ['lastLevel', 'lastLevel'],
      ['playTime', 'playTime'],
    ];
    const grid = h('dl', { class: 'stat-grid' });
    for (const [id, key] of rows) {
      const v = h('dd', {}, '0');
      this.values.set(id, v);
      grid.appendChild(h('div', { class: 'stat-cell' }, h('dt', { 'data-i18n': key }), v));
    }
    this.sheet.body.appendChild(grid);
  }

  update(s: Readonly<Stats>): void {
    const set = (id: string, v: string): void => {
      this.values.get(id)!.textContent = v;
    };
    const picks = s.correctTotal + s.wrongTotal;
    set('highestLevel', s.highestLevel ? String(s.highestLevel) : '—');
    set('bestScore', formatNumber(s.bestScore));
    set('totalScore', formatNumber(s.totalScore));
    set('gamesPlayed', formatNumber(s.gamesPlayed));
    set('correct', formatNumber(s.correctTotal));
    set('wrong', formatNumber(s.wrongTotal));
    set('accuracy', picks ? `${Math.round((s.correctTotal / picks) * 100)}%` : '—');
    set('longestStreak', String(s.longestStreak));
    set('lastLevel', s.lastLevel ? String(s.lastLevel) : '—');
    set('playTime', formatDuration(s.playTimeSec));
  }
}
