import type { SaveManager } from '../../storage/SaveManager';
import { calendarWeeks, lastDays, modeRows, periodSummary } from '../../progress/Analytics';
import { h, icon, onPress } from '../dom';
import { formatDuration, formatMs, formatNumber, formatPercent, getLang, t, tf, type TKey } from '../i18n';
import { attachTooltip, columnChart, dataTable, heatmap, hbars, lineChart, ringGauge, tileGrid } from '../charts';
import { modeName, weekdayShort } from '../parts';

type Period = 'all' | '30' | '7';

/**
 * Performance centre. Every number and chart is computed from recorded games
 * (lifetime totals + per-game history + per-day activity). With no data the charts are
 * replaced by an empty state — nothing is ever simulated.
 */
export class StatsPage {
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  private period: Period = 'all';
  private readonly seg: HTMLElement;
  private readonly body: HTMLElement;
  /** Board size shown in the weak-tiles card. */
  private tileSize = 0;

  constructor(
    private readonly save: SaveManager,
    private readonly onPracticeWeak: (size: number) => void = () => undefined,
  ) {
    this.seg = h('div', { class: 'segmented', role: 'radiogroup' });
    for (const [p, key] of [
      ['all', 'overview'],
      ['30', 'last30'],
      ['7', 'last7'],
    ] as Array<[Period, TKey]>) {
      const b = h('button', { class: 'seg', type: 'button', role: 'radio', 'data-value': p, 'data-i18n': key });
      onPress(b, () => {
        this.period = p;
        this.render();
      });
      this.seg.append(b);
    }
    this.body = h('div', { class: 'page-inner stats-inner' });
    this.scroller = h('div', { class: 'page-scroll' }, this.body);
    this.el = h(
      'section',
      { class: 'page page-stats', 'data-page': 'stats' },
      h('header', { class: 'appbar' }, h('h1', { class: 'page-title', 'data-i18n': 'stats' })),
      this.scroller,
    );
  }

  /** A card with a chart and an exact table view behind a small toggle. */
  private chartCard(titleKey: TKey, subKey: TKey, chart: Element, table: HTMLElement | null): HTMLElement {
    const box = h('div', { class: 'chart-box' }, chart);
    const card = h('div', { class: 'card chart-card' }, h('div', { class: 'chart-head' }, h('div', {}, h('h3', { class: 'card-title' }, t(titleKey)), h('p', { class: 'card-sub' }, t(subKey)))), box);
    if (table) {
      const toggle = h('button', { class: 'mini-toggle', type: 'button', 'aria-pressed': 'false' }, t('tableView'));
      onPress(toggle, () => {
        const on = toggle.getAttribute('aria-pressed') !== 'true';
        toggle.setAttribute('aria-pressed', String(on));
        toggle.textContent = t(on ? 'chartView' : 'tableView');
        box.replaceChildren(on ? table : chart);
      });
      card.querySelector('.chart-head')!.append(toggle);
    }
    attachTooltip(box);
    return card;
  }

  private empty(): HTMLElement {
    return h('div', { class: 'card empty-card' }, h('span', { class: 'empty-icon' }, icon('stats', 26)), h('strong', {}, t('noData')), h('p', {}, t('noDataHint')));
  }

  /** Miss rate of every tile on a board the player has played; null when there is no data. */
  private weakTilesCard(): HTMLElement | null {
    const sizes = this.save.tileSizes;
    if (sizes.length === 0) return null;
    if (!sizes.includes(this.tileSize)) this.tileSize = sizes.includes(4) ? 4 : sizes[0];
    const n = this.tileSize;
    const st = this.save.tileStats(n)!;
    const seg = h('div', { class: 'segmented small', role: 'radiogroup' });
    for (const k of sizes) {
      const b = h('button', { class: `seg${k === n ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(k === n) }, `${k}×${k}`);
      onPress(b, () => {
        this.tileSize = k;
        this.render();
      });
      seg.append(b);
    }
    const cells = st.shown.map((shown, i) => {
      const missed = st.missed[i];
      const rate = shown > 0 ? Math.min(1, missed / shown) : null;
      const pos = tf('tileLabel', { r: Math.floor(i / n) + 1, c: (i % n) + 1 });
      return { rate, label: rate === null ? '' : formatPercent(rate), tip: `${pos} · ${tf('shownTimes', { n: shown, m: missed })}` };
    });
    const chart = tileGrid(n, cells, t('weakTiles'));
    const table = dataTable(
      [t('board'), t('missRate'), ''],
      cells.map((c, i) => [tf('tileLabel', { r: Math.floor(i / n) + 1, c: (i % n) + 1 }), c.rate === null ? '—' : formatPercent(c.rate), tf('shownTimes', { n: st.shown[i], m: st.missed[i] })]),
    );
    const card = this.chartCard('weakTiles', 'weakTilesSub', chart, table);
    card.classList.add('weak-card');
    const legend = h('div', { class: 'heat-legend' }, h('span', {}, '0%'), ...[0, 1, 2, 3, 4].map((i) => h('i', { class: `heat-${i}` })), h('span', {}, '35%+'));
    const go = h('button', { class: 'btn btn-secondary btn-small', type: 'button' }, icon('practice', 16), h('span', {}, t('practiceWeak')));
    onPress(go, () => this.onPracticeWeak(n));
    card.append(h('div', { class: 'weak-foot' }, seg, legend), go);
    return card;
  }

  render(): void {
    const save = this.save;
    for (const b of Array.from(this.seg.children) as HTMLElement[]) {
      const on = b.dataset.value === this.period;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
      b.textContent = t(b.dataset.i18n as TKey);
    }
    const sum = periodSummary(save, this.period === 'all' ? null : Number(this.period));
    const lang = getLang();
    const loc = lang === 'tr' ? 'tr-TR' : 'en-US';
    const dayLabel = (d: Date): string => d.toLocaleDateString(loc, { day: 'numeric', month: 'short' });

    // --- Overview tiles ---------------------------------------------------------------
    const tile = (label: TKey, value: string, accent = false): HTMLElement =>
      h('div', { class: `stat-tile${accent ? ' accent' : ''}` }, h('span', { class: 'label' }, t(label)), h('span', { class: 'value' }, value));
    const overview = h(
      'div',
      { class: 'stat-tiles' },
      tile('bestScore', sum.bestScore ? formatNumber(sum.bestScore) : '—', true),
      tile('highestLevel', sum.highestLevel ? String(sum.highestLevel) : '—', true),
      tile('gamesPlayed', formatNumber(sum.games)),
      tile('playTime', formatDuration(sum.timeSec)),
      tile('totalCorrect', formatNumber(sum.correct)),
      tile('totalWrong', formatNumber(sum.wrong)),
      tile('longestStreak', String(sum.longestStreak)),
      tile('avgReaction', formatMs(sum.avgReactionMs)),
    );
    const gauge = h(
      'div',
      { class: 'card gauge-card' },
      h('div', { class: 'gauge' }, ringGauge(sum.accuracy, formatPercent(sum.accuracy), t('accuracyGauge'))),
      h(
        'div',
        { class: 'gauge-side' },
        h('h3', { class: 'card-title' }, t('accuracyGauge')),
        h('dl', { class: 'mini-dl' },
          h('div', {}, h('dt', {}, t('activeDays')), h('dd', {}, String(sum.activeDays))),
          h('div', {}, h('dt', {}, t('gamesPerDay')), h('dd', {}, sum.activeDays ? (sum.games / sum.activeDays).toLocaleString(loc, { maximumFractionDigits: 1 }) : '—')),
          h('div', {}, h('dt', {}, `${t('correct')} / ${t('wrong')}`), h('dd', {}, `${formatNumber(sum.correct)} / ${formatNumber(sum.wrong)}`)),
        ),
      ),
    );

    const parts: HTMLElement[] = [h('div', { class: 'period-row' }, this.seg), overview, gauge];

    if (save.stats.gamesPlayed === 0 && save.history.length === 0) {
      parts.push(this.empty());
    } else {
      // --- Weekly columns ------------------------------------------------------------
      const week = lastDays(save, 7);
      const wd = (d: Date): string => d.toLocaleDateString(loc, { weekday: 'short' }).replace('.', '');
      parts.push(
        this.chartCard(
          'weeklyPerf',
          'weeklyPerfSub',
          columnChart(week.map((d) => ({ label: wd(d.date), value: d.a.s, tip: `${dayLabel(d.date)} · ${formatNumber(d.a.s)} · ${tf('periodGames', { n: d.a.g })}` })), t('weeklyPerf'), formatNumber),
          dataTable([t('day'), t('score'), t('games'), t('accuracy')], week.map((d) => [dayLabel(d.date), formatNumber(d.a.s), String(d.a.g), formatPercent(d.a.c + d.a.w ? d.a.c / (d.a.c + d.a.w) : null)])),
        ),
      );

      // --- Monthly accuracy line -----------------------------------------------------
      const month = lastDays(save, 30);
      const pts = month.map((d) => {
        const n = d.a.c + d.a.w;
        const v = n ? (d.a.c / n) * 100 : null;
        return { label: dayLabel(d.date), value: v, tip: `${dayLabel(d.date)} · ${v === null ? t('noGamesDay') : formatPercent(v / 100)}` };
      });
      parts.push(
        this.chartCard(
          'monthlyTrend',
          'monthlyTrendSub',
          lineChart(pts, t('monthlyTrend'), 0, 100, (v) => formatPercent(v / 100), 7),
          dataTable([t('day'), t('accuracy'), t('games')], month.filter((d) => d.a.g > 0).map((d) => [dayLabel(d.date), formatPercent(d.a.c / Math.max(1, d.a.c + d.a.w)), String(d.a.g)])),
        ),
      );

      // --- Activity heatmap ----------------------------------------------------------
      const weeks = calendarWeeks(save, 12);
      const heat = heatmap(
        weeks.map((col) => col.map((d) => ({ date: d.key, value: d.a.g, future: d.future, tip: `${dayLabel(d.date)} · ${d.a.g ? tf('periodGames', { n: d.a.g }) : t('noGamesDay')}` }))),
        t('activity'),
        weekdayShort(lang).map((x) => x.slice(0, 2)),
      );
      const legend = h('div', { class: 'heat-legend' }, h('span', {}, t('less')), ...[0, 1, 2, 3, 4].map((i) => h('i', { class: `heat-${i}` })), h('span', {}, t('more')));
      const heatCard = this.chartCard('activity', 'activitySub', heat, null);
      heatCard.append(legend);
      parts.push(heatCard);

      // --- Level progression (last 20 games) -----------------------------------------
      const recent = save.history.slice(-20);
      if (recent.length > 0) {
        parts.push(
          this.chartCard(
            'levelProgress',
            'levelProgressSub',
            columnChart(
              recent.map((r, i) => ({ label: i === 0 || i === recent.length - 1 || i % 5 === 4 ? String(i + 1) : '', value: r.l, tip: `${modeName(r.m)} · ${t('level')} ${r.l} · ${formatNumber(r.s)} · ${new Date(r.t).toLocaleDateString(loc, { day: 'numeric', month: 'short' })}` })),
              t('levelProgress'),
              (v) => `${t('level')} ${v}`,
            ),
            dataTable(['#', t('level'), t('score')], recent.map((r, i) => [`${i + 1} · ${modeName(r.m)}`, String(r.l), formatNumber(r.s)])),
          ),
        );
      }

      // --- Weak tiles (per board size) ------------------------------------------------
      const weak = this.weakTilesCard();
      if (weak) parts.push(weak);

      // --- Mode comparison -----------------------------------------------------------
      const rows = modeRows(save);
      if (rows.some((r) => r.games > 0)) {
        const card = h(
          'div',
          { class: 'card chart-card' },
          h('div', { class: 'chart-head' }, h('div', {}, h('h3', { class: 'card-title' }, t('modeCompare')), h('p', { class: 'card-sub' }, t('modeCompareSub')))),
          hbars(rows.map((r) => ({ label: modeName(r.mode), value: r.best, display: r.best ? formatNumber(r.best) : '—', tip: `${modeName(r.mode)} · ${tf('periodGames', { n: r.games })} · ${t('accuracy')} ${formatPercent(r.accuracy)} · ${t('highestLevel')} ${r.highestLevel || '—'}` }))),
        );
        attachTooltip(card);
        parts.push(card);
      }
    }
    parts.push(h('p', { class: 'disclaimer' }, t('disclaimer')));
    this.body.replaceChildren(...parts);
  }
}
