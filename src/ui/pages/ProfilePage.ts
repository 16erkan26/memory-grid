import type { SaveManager } from '../../storage/SaveManager';
import { BADGES, dailyChallengeStreak, dayStreak, levelFromXp } from '../../progress/Progression';
import { MODE_ORDER } from '../../config/modes';
import { h, icon, onPress } from '../dom';
import { formatDuration, formatNumber, getLang, t, tf, tk } from '../i18n';
import { avatar, badgeMedal, MODE_ICON, modeName, progressBar, sectionHead } from '../parts';

/** Player profile: level & XP, streaks, badges, best results per mode and game history. */
export class ProfilePage {
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  private readonly body: HTMLElement;
  private readonly av = avatar('avatar-lg');
  private editing = false;

  constructor(private readonly save: SaveManager) {
    this.body = h('div', { class: 'page-inner' });
    this.scroller = h('div', { class: 'page-scroll' }, this.body);
    this.el = h(
      'section',
      { class: 'page page-profile', 'data-page': 'profile' },
      h('header', { class: 'appbar' }, h('h1', { class: 'page-title', 'data-i18n': 'profile' })),
      this.scroller,
    );
  }

  private nameBlock(): HTMLElement {
    const name = this.save.profile.name || t('player');
    if (!this.editing) {
      const edit = h('button', { class: 'icon-btn small', type: 'button', 'data-i18n-label': 'editName', 'aria-label': t('editName') }, icon('edit', 16));
      onPress(edit, () => {
        this.editing = true;
        this.render();
        (this.body.querySelector('.name-input') as HTMLInputElement | null)?.focus();
      });
      return h('div', { class: 'name-row' }, h('h2', { class: 'profile-name' }, name), edit);
    }
    const input = h('input', { class: 'name-input', type: 'text', maxlength: 18, value: this.save.profile.name, placeholder: t('namePlaceholder'), 'aria-label': t('editName'), autocomplete: 'off' });
    const ok = h('button', { class: 'btn btn-primary btn-small', type: 'button' }, t('save'));
    const commit = (): void => {
      this.save.setName(input.value);
      this.editing = false;
      this.render();
    };
    onPress(ok, commit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commit();
      if (e.key === 'Escape') {
        this.editing = false;
        this.render();
      }
    });
    return h('div', { class: 'name-row editing' }, input, ok);
  }

  render(): void {
    const save = this.save;
    const lv = levelFromXp(save.profile.xp);
    this.av.set(save.profile.name || t('player'), lv.level, lv.into / lv.need);
    const bar = progressBar('xp-bar');
    bar.set(lv.into / lv.need);
    const loc = getLang() === 'tr' ? 'tr-TR' : 'en-US';
    const earned = Object.keys(save.badges).length;

    const head = h(
      'div',
      { class: 'card profile-head' },
      this.av.el,
      h(
        'div',
        { class: 'profile-main' },
        this.nameBlock(),
        h('p', { class: 'profile-level' }, tf('playerLevel', { n: lv.level }), h('span', {}, ` · ${formatNumber(save.profile.xp)} XP`)),
        bar.el,
        h('p', { class: 'profile-next' }, tf('toNext', { n: formatNumber(lv.need - lv.into) })),
      ),
    );

    const chip = (ic: string, value: string, label: string): HTMLElement =>
      h('div', { class: 'stat-chip' }, icon(ic, 18), h('span', { class: 'value' }, value), h('span', { class: 'label' }, label));
    const chips = h(
      'div',
      { class: 'stat-chips' },
      chip('flame', String(dayStreak(save)), t('dayStreak')),
      chip('calendar', String(dailyChallengeStreak(save)), t('dailyStreak')),
      chip('target', formatNumber(save.quests.completed), t('questsDone')),
      chip('trophy', `${earned}/${BADGES.length}`, t('badges')),
    );

    const badges = h(
      'div',
      { class: 'badge-grid' },
      ...BADGES.map((b) => {
        const at = save.badges[b.id];
        const [cur, target] = b.progress(save);
        const tip = at
          ? `${tk(`badgeDesc_${b.id}`)} · ${new Date(at).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' })}`
          : `${tk(`badgeDesc_${b.id}`)} · ${formatNumber(Math.min(cur, target))}/${formatNumber(target)}`;
        return h('div', { class: `badge-cell${at ? ' earned' : ''}`, title: tip, tabindex: '0', 'aria-label': `${tk(`badge_${b.id}`)}: ${tip}` }, badgeMedal(b.id, Boolean(at)), h('span', { class: 'badge-name' }, tk(`badge_${b.id}`)), h('span', { class: 'badge-desc' }, at ? '' : `${formatNumber(Math.min(cur, target))}/${formatNumber(target)}`));
      }),
    );

    const bests = h(
      'div',
      { class: 'card best-list' },
      ...MODE_ORDER.map((m) => {
        const ms = save.modeStats(m);
        return h(
          'div',
          { class: 'best-row' },
          h('span', { class: 'mode-icon' }, icon(MODE_ICON[m], 18)),
          h('span', { class: 'best-name' }, modeName(m), h('small', {}, ms.games ? tf('periodGames', { n: ms.games }) : '—')),
          h('span', { class: 'best-val' }, h('strong', {}, ms.best ? formatNumber(ms.best) : '—'), h('small', {}, ms.highestLevel ? `${t('level')} ${ms.highestLevel}` : '')),
        );
      }),
    );

    const hist = save.history.slice(-30).reverse();
    const history = hist.length
      ? h(
          'div',
          { class: 'card history' },
          ...hist.map((r) =>
            h(
              'div',
              { class: 'history-row' },
              h('span', { class: 'mode-icon' }, icon(MODE_ICON[r.m], 16)),
              h('span', { class: 'history-main' }, h('strong', {}, modeName(r.m)), h('small', {}, `${new Date(r.t).toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${formatDuration(r.d)}`)),
              h('span', { class: 'history-val' }, h('strong', {}, formatNumber(r.s)), h('small', {}, `${t('level')} ${r.l}${r.win ? ' ✓' : ''}`)),
            ),
          ),
        )
      : h('div', { class: 'card empty-card' }, h('p', {}, t('historyEmpty')));

    this.body.replaceChildren(
      head,
      chips,
      sectionHead('badges', h('span', { class: 'section-meta' }, tf('badgesEarned', { n: earned, total: BADGES.length }))),
      badges,
      sectionHead('bestPerformance'),
      bests,
      sectionHead('history'),
      history,
    );
  }
}
