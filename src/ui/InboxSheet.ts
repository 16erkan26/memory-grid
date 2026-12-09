import type { InboxItem, SaveManager } from '../storage/SaveManager';
import { h, icon } from './dom';
import { getLang, t, tf, tk } from './i18n';
import { Sheet } from './Sheet';

/** Notifications: badges, quests, level-ups and unlocked content, newest first. */
export class InboxSheet {
  readonly sheet = new Sheet('inbox');

  constructor(private readonly save: SaveManager) {}

  private row(i: InboxItem): HTMLElement {
    const loc = getLang() === 'tr' ? 'tr-TR' : 'en-US';
    let ic = 'star';
    let title = '';
    let sub = '';
    if (i.k === 'badge') {
      ic = 'trophy';
      title = tk(`badge_${i.ref}`);
      sub = t('badgeUnlocked');
    } else if (i.k === 'quest') {
      ic = 'target';
      title = tk(`q_${i.ref}`);
      sub = t('questCompleted');
    } else if (i.k === 'level') {
      ic = 'star';
      title = tf('levelUpTo', { n: i.ref });
      sub = t('levelReached');
    } else {
      ic = 'gift';
      const [kind, id] = i.ref.split(':');
      title = tk(`${kind}_${id}`);
      sub = `${t('newUnlock')} · ${tk(`reward_${kind}`)}`;
    }
    const when = new Date(i.t).toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return h(
      'div',
      { class: `inbox-row${i.seen ? '' : ' unseen'}` },
      h('span', { class: 'inbox-icon' }, icon(ic, 18)),
      h('span', { class: 'inbox-main' }, h('strong', {}, title), h('small', {}, `${sub} · ${when}`)),
      i.xp ? h('span', { class: 'xp-pill' }, `+${i.xp} XP`) : null,
    );
  }

  open(): void {
    const items = this.save.inbox;
    this.sheet.body.replaceChildren(
      items.length ? h('div', { class: 'inbox-list' }, ...items.map((i) => this.row(i))) : h('div', { class: 'empty-card plain' }, icon('bell', 26), h('p', {}, t('inboxEmpty'))),
    );
    this.sheet.show();
    this.save.markInboxSeen();
  }
}
