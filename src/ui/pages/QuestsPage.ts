import type { SaveManager, QuestState } from '../../storage/SaveManager';
import { BADGES, levelFromXp, questDef, REWARDS } from '../../progress/Progression';
import { addDays, dayKey, parseDayKey, weekKey } from '../../config/modes';
import { h, icon } from '../dom';
import { formatNumber, t, tf, tk } from '../i18n';
import { badgeMedal, progressBar, sectionHead } from '../parts';

/** Daily and weekly quests, long-term goals (badge progress) and the reward track. */
export class QuestsPage {
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  private readonly body: HTMLElement;

  constructor(private readonly save: SaveManager) {
    this.body = h('div', { class: 'page-inner' });
    this.scroller = h('div', { class: 'page-scroll' }, this.body);
    this.el = h(
      'section',
      { class: 'page page-quests', 'data-page': 'quests' },
      h('header', { class: 'appbar' }, h('h1', { class: 'page-title', 'data-i18n': 'quests' })),
      this.scroller,
    );
  }

  private until(target: Date): string {
    const ms = Math.max(0, target.getTime() - Date.now());
    const hrs = Math.floor(ms / 3_600_000);
    const min = Math.floor((ms % 3_600_000) / 60_000);
    const d = Math.floor(hrs / 24);
    const tr = document.documentElement.lang === 'tr';
    if (d >= 1) return tr ? `${d} gün ${hrs % 24} sa` : `${d}d ${hrs % 24}h`;
    return tr ? `${hrs} sa ${min} dk` : `${hrs}h ${min}m`;
  }

  private questCard(list: QuestState[]): HTMLElement {
    return h(
      'div',
      { class: 'card quest-list' },
      ...list.map((q) => {
        const def = questDef(q.id);
        const target = def?.target ?? 1;
        const bar = progressBar();
        bar.set(q.p / target);
        return h(
          'div',
          { class: `quest-row big${q.done ? ' done' : ''}` },
          h('span', { class: 'quest-check' }, q.done ? icon('check', 16) : icon('target', 16)),
          h('span', { class: 'quest-main' }, h('span', { class: 'quest-name' }, tk(`q_${q.id}`)), bar.el, h('span', { class: 'quest-meta' }, `${Math.min(q.p, target)}/${target}`)),
          h('span', { class: 'xp-pill' }, `+${def?.xp ?? 0} XP`),
        );
      }),
    );
  }

  render(): void {
    const save = this.save;
    const q = save.quests;
    const tomorrow = parseDayKey(addDays(dayKey(), 1));
    const nextWeek = parseDayKey(addDays(weekKey(), 7));

    const badgeRows = BADGES.filter((b) => !save.badges[b.id])
      .map((b) => ({ b, p: b.progress(save) }))
      .sort((a, b) => b.p[0] / b.p[1] - a.p[0] / a.p[1])
      .map(({ b, p }) => {
        const bar = progressBar();
        bar.set(p[0] / p[1]);
        return h(
          'div',
          { class: 'goal-row' },
          badgeMedal(b.id, false, 'sm'),
          h('span', { class: 'quest-main' }, h('span', { class: 'quest-name' }, tk(`badge_${b.id}`)), h('span', { class: 'quest-desc' }, tk(`badgeDesc_${b.id}`)), bar.el),
          h('span', { class: 'quest-count' }, `${formatNumber(Math.min(p[0], p[1]))}/${formatNumber(p[1])}`),
        );
      });

    const lv = levelFromXp(save.profile.xp).level;
    const levels = [...new Set(REWARDS.filter((r) => r.level > 1).map((r) => r.level))].sort((a, b) => a - b);
    const track = h(
      'ol',
      { class: 'card reward-track' },
      ...levels.map((L) =>
        h(
          'li',
          { class: `track-step${lv >= L ? ' unlocked' : ''}` },
          h('span', { class: 'track-level' }, lv >= L ? icon('check', 14) : String(L)),
          h(
            'span',
            { class: 'track-items' },
            ...REWARDS.filter((r) => r.level === L).map((r) =>
              h('span', { class: 'track-item' }, h('small', {}, tk(`reward_${r.kind}`)), h('strong', {}, tk(`${r.kind}_${r.id}`))),
            ),
          ),
          lv >= L ? null : h('span', { class: 'track-lock' }, icon('lock', 14), tf('unlockAt', { n: L })),
        ),
      ),
    );

    this.body.replaceChildren(
      sectionHead('dailyQuests', h('span', { class: 'section-meta' }, tf('resetsIn', { t: this.until(tomorrow) }))),
      this.questCard(q.daily),
      sectionHead('weeklyQuests', h('span', { class: 'section-meta' }, tf('resetsIn', { t: this.until(nextWeek) }))),
      this.questCard(q.weekly),
      sectionHead('longTerm'),
      badgeRows.length ? h('div', { class: 'card goal-list' }, ...badgeRows) : h('div', { class: 'card empty-card' }, h('p', {}, tf('badgesEarned', { n: BADGES.length, total: BADGES.length }))),
      sectionHead('rewardTrack', h('span', { class: 'section-meta' }, t('rewardTrackSub'))),
      track,
    );
  }
}
