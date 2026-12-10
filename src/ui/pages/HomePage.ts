import { dayKey, MODE_ORDER, type ModeId } from '../../config/modes';
import type { SaveManager } from '../../storage/SaveManager';
import { dayStreak, levelFromXp, questDef } from '../../progress/Progression';
import { h, icon, onPress } from '../dom';
import { formatNumber, t, tf, tk } from '../i18n';
import { MODE_ICON, modeName, progressBar } from '../parts';
import brainUrl from '../../assets/brain.webp';

export interface HomeActions {
  play(mode: ModeId): void;
  continueRun(mode: ModeId): void;
  selectMode(mode: ModeId): void;
  openModeInfo(mode: ModeId): void;
  openSettings(): void;
  openInbox(): void;
  goTab(tab: 'modes' | 'stats' | 'quests' | 'profile'): void;
  install(): void;
  hideInstall(): void;
}

/** How the app can be installed here: Chrome/Edge/Android prompt, iOS share sheet, or not at all. */
export type InstallState = 'none' | 'prompt' | 'ios';

/**
 * Home: header, player progress, daily summary, the game-mode carousel (the focus of the
 * screen), today's missions and quick links. No board lives here — it only exists in play.
 * Everything shown is read from the save; empty data shows an empty state, never a number.
 */
export class HomePage {
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  installState: InstallState = 'none';

  private readonly streakChip: HTMLElement;
  private readonly bellDot: HTMLElement;
  private readonly greetEl: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly levelRing: HTMLElement;
  private readonly xpText: HTMLElement;
  private readonly xpBar = progressBar('xp-bar');
  private readonly summary: HTMLElement;
  private readonly carousel: HTMLElement;
  private readonly dots: HTMLElement;
  private readonly missions: HTMLElement;
  private readonly installEl: HTMLElement;
  private mode: ModeId = 'classic';
  private cards: HTMLElement[] = [];
  private slots: HTMLElement[] = [];
  private centred = -1;
  private raf = 0;
  private settle = 0;

  constructor(
    private readonly save: SaveManager,
    private readonly actions: HomeActions,
  ) {
    // --- Header ----------------------------------------------------------------------
    const mark = h('span', { class: 'logo-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
    this.streakChip = h('span', { class: 'chip chip-streak' });
    this.bellDot = h('i', { class: 'dot', hidden: true });
    const streakBtn = h('button', { class: 'chip-btn', type: 'button', 'data-i18n-label': 'dayStreak' }, this.streakChip);
    const bell = h('button', { class: 'icon-btn', type: 'button', 'data-i18n-label': 'inbox' }, icon('bell', 20), this.bellDot);
    const gear = h('button', { class: 'icon-btn', type: 'button', 'data-i18n-label': 'settings' }, icon('settings', 20));
    onPress(streakBtn, () => actions.goTab('profile'));
    onPress(bell, () => actions.openInbox());
    onPress(gear, () => actions.openSettings());
    const appbar = h(
      'header',
      { class: 'appbar' },
      h('div', { class: 'logo' }, mark, h('span', { class: 'logo-text' }, h('span', {}, 'ZİHİN'), h('b', {}, 'OYUNLARI'))),
      h('div', { class: 'appbar-actions' }, streakBtn, bell, gear),
    );

    // --- Player ----------------------------------------------------------------------
    this.greetEl = h('p', { class: 'greet-hi' });
    this.nameEl = h('h1', { class: 'greet-name' });
    this.levelRing = h('span', { class: 'level-ring' }, h('b', {}), h('small', { 'data-i18n': 'level' }));
    this.xpText = h('span', { class: 'xp-text' });
    const art = h('img', { class: 'greet-art', src: brainUrl, alt: '', 'aria-hidden': 'true', decoding: 'async' });
    const player = h(
      'div',
      { class: 'greet' },
      h(
        'div',
        { class: 'greet-main' },
        this.greetEl,
        this.nameEl,
        h('div', { class: 'greet-level' }, this.levelRing, h('div', { class: 'xp' }, this.xpText, this.xpBar.el)),
      ),
      art,
    );
    onPress(this.levelRing, () => actions.goTab('profile'));

    // --- Summary ---------------------------------------------------------------------
    this.summary = h('div', { class: 'summary' });

    // --- Modes -----------------------------------------------------------------------
    this.carousel = h('div', { class: 'carousel', role: 'listbox', tabindex: '0', 'data-i18n-label': 'modes' });
    this.dots = h('div', { class: 'carousel-dots', 'aria-hidden': 'true' });
    this.carousel.addEventListener('scroll', this.onScroll, { passive: true });
    this.carousel.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const next = Math.max(0, Math.min(this.cards.length - 1, this.centred + (e.key === 'ArrowRight' ? 1 : -1)));
      this.centreMode(MODE_ORDER[next]);
      this.cards[next]?.focus({ preventScroll: true });
    });
    this.enableMouseDrag();
    window.addEventListener('resize', () => requestAnimationFrame(() => {
      this.measure();
      this.applyDepth();
    }));
    const allModes = h('button', { class: 'link-btn', type: 'button' }, h('span', { 'data-i18n': 'allModes' }), icon('arrow', 16));
    onPress(allModes, () => actions.goTab('modes'));
    const modesHead = h('div', { class: 'section-head' }, h('h2', { class: 'section-title with-icon' }, icon('grid', 20), h('span', { 'data-i18n': 'modes' })), allModes);

    // --- Missions --------------------------------------------------------------------
    this.missions = h('div', { class: 'missions-list' });
    const missionsCard = h(
      'button',
      { class: 'missions-card', type: 'button', 'data-i18n-label': 'dailyQuests' },
      h('span', { class: 'missions-art', 'aria-hidden': 'true' }, icon("target", 40)),
      h('span', { class: 'missions-body' }, h('strong', { class: 'missions-title', 'data-i18n': 'todayMissions' }), this.missions),
      h('span', { class: 'missions-go', 'aria-hidden': 'true' }, icon('chevron', 20)),
    );
    onPress(missionsCard, () => actions.goTab('quests'));

    // --- Quick access ------------------------------------------------------------------
    const quick = h('div', { class: 'quick' });
    const items: Array<[string, string, () => void]> = [
      ['stats', 'quickStats', () => actions.goTab('stats')],
      ['star', 'quickBadges', () => actions.goTab('profile')],
      ['trophy', 'quickRecords', () => actions.goTab('stats')],
      ['gift', 'quickRewards', () => actions.goTab('quests')],
    ];
    for (const [ic, key, go] of items) {
      const b = h('button', { class: 'quick-item', type: 'button' }, h('span', { class: `quick-icon qi-${ic}` }, icon(ic, 24)), h('span', { 'data-i18n': key }));
      onPress(b, go);
      quick.append(b);
    }

    this.installEl = h('div', { class: 'install-card', hidden: true });
    const inner = h(
      'div',
      { class: 'page-inner home-inner' },
      this.installEl,
      player,
      this.summary,
      h('section', { class: 'section section-modes' }, modesHead, this.carousel, this.dots),
      h('section', { class: 'section' }, quick),
      h('section', { class: 'section' }, missionsCard),
    );
    this.scroller = h('div', { class: 'page-scroll' }, inner);
    this.el = h('section', { class: 'page page-home', 'data-page': 'home' }, appbar, this.scroller);
    this.buildCarousel();
  }

  setMode(m: ModeId): void {
    const changed = m !== this.mode;
    this.mode = m;
    this.render();
    if (changed) this.centreSelected(false);
  }

  get selectedMode(): ModeId {
    return this.mode;
  }

  /** Rebuild every dynamic part from the save (cheap; called on enter / data change). */
  render(): void {
    const save = this.save;
    const hr = new Date().getHours();
    this.greetEl.textContent = `${t(hr < 5 ? 'night' : hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening')},`;
    this.nameEl.textContent = save.profile.name || t('player');
    const lv = levelFromXp(save.profile.xp);
    (this.levelRing.firstChild as HTMLElement).textContent = String(lv.level);
    this.levelRing.style.setProperty('--p', `${Math.round((lv.into / lv.need) * 360)}deg`);
    this.xpText.textContent = `${formatNumber(lv.into)} / ${formatNumber(lv.need)} XP`;
    this.xpBar.set(lv.into / lv.need);

    const streak = dayStreak(save);
    this.streakChip.replaceChildren(icon('flame', 16), h('span', {}, String(streak)));
    this.streakChip.classList.toggle('on', streak > 0);
    this.streakChip.parentElement?.setAttribute('aria-label', `${t('dayStreak')}: ${tf('days', { n: streak })}`);
    this.bellDot.hidden = !save.inbox.some((i) => !i.seen);

    this.renderSummary();
    this.renderCarouselState();
    this.renderMissions();
    this.renderInstall();
  }

  private renderSummary(): void {
    const q = this.save.quests.daily;
    const done = q.filter((x) => x.done).length;
    const total = q.length || 3;
    const streak = dayStreak(this.save);
    const best = this.save.stats.bestScore;
    const cell = (ic: string, label: string, value: string, go: () => void): HTMLElement => {
      const b = h('button', { class: 'summary-cell', type: 'button' }, h('span', { class: 'summary-icon' }, icon(ic, 26)), h('span', { class: 'summary-text' }, h('small', {}, label), h('strong', {}, value)));
      onPress(b, go);
      return b;
    };
    this.summary.replaceChildren(
      cell('target', t('dailyGoalShort'), `${done}/${total}`, () => this.actions.goTab('quests')),
      cell('calendar', t('streakShort'), tf('days', { n: streak }), () => this.actions.goTab('profile')),
      cell('trophy', t('bestScore'), best ? formatNumber(best) : '—', () => this.actions.goTab('stats')),
    );
  }

  // --------------------------------------------------------------------------------------
  // Carousel
  // --------------------------------------------------------------------------------------

  private buildCarousel(): void {
    this.cards = MODE_ORDER.map((m) => {
      const card = h(
        'div',
        { class: 'mode-tile', role: 'option', tabindex: '0', 'data-mode': m },
        h('span', { class: 'tile-icon' }, icon(MODE_ICON[m], 38)),
        h('span', { class: 'tile-name' }, modeName(m)),
        h('span', { class: 'tile-sub' }),
        h('button', { class: 'tile-play', type: 'button', 'aria-label': `${t('play')}: ${modeName(m)}` }, icon('play', 20)),
      );
      const playBtn = card.querySelector('.tile-play') as HTMLElement;
      onPress(playBtn, (e) => {
        e.stopPropagation();
        if (this.centred !== MODE_ORDER.indexOf(m)) return this.centreMode(m);
        this.actions.selectMode(m);
        if (this.save.run(m)) this.actions.continueRun(m);
        else this.actions.play(m);
      });
      onPress(card, () => {
        if (this.centred !== MODE_ORDER.indexOf(m)) this.centreMode(m);
        else this.actions.openModeInfo(m);
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (this.centred !== MODE_ORDER.indexOf(m)) this.centreMode(m);
          else this.actions.openModeInfo(m);
        }
      });
      return card;
    });
    // Snap points live on plain slots: the cover-flow transform is on the card inside, so it
    // can never move the snap position (transformed boxes would shift where the strip stops).
    this.slots = this.cards.map((c) => h('div', { class: 'mode-slot' }, c));
    this.carousel.replaceChildren(...this.slots);
    this.dots.replaceChildren(...this.cards.map(() => h('i')));
  }

  /** Per-card sub-lines and the selected state (no DOM rebuild, so scroll position is kept). */
  private renderCarouselState(): void {
    const today = this.save.daily[dayKey()];
    MODE_ORDER.forEach((m, i) => {
      const card = this.cards[i];
      const run = this.save.run(m);
      const sub = card.querySelector('.tile-sub') as HTMLElement;
      sub.textContent =
        m === 'daily' && today?.done ? t('todayDone') : run && i === this.centred ? `${t('continueRun')} · ${t('level')} ${run.level}` : tk(`modeTag_${m}`);
      card.classList.toggle('has-run', !!run);
      card.toggleAttribute('data-done', m === 'daily' && !!today?.done);
    });
    this.paintCentre(MODE_ORDER.indexOf(this.mode));
  }

  private paintCentre(i: number): void {
    if (i === this.centred && this.cards[i]?.classList.contains('sel')) return;
    this.centred = i;
    this.cards.forEach((c, k) => {
      const on = k === i;
      c.classList.toggle('sel', on);
      c.setAttribute('aria-selected', String(on));
    });
    Array.from(this.dots.children).forEach((d, k) => d.classList.toggle('on', k === i));
    const sub = this.cards[i]?.querySelector('.tile-sub') as HTMLElement | undefined;
    const m = MODE_ORDER[i];
    const run = m ? this.save.run(m) : null;
    if (sub && m && run) sub.textContent = `${t('continueRun')} · ${t('level')} ${run.level}`;
  }

  private centreMode(m: ModeId): void {
    const i = MODE_ORDER.indexOf(m);
    const slot = this.slots[i];
    if (!slot) return;
    this.carousel.scrollTo({ left: this.targetLeft(slot), behavior: 'smooth' });
  }

  private targetLeft(card: HTMLElement): number {
    return card.offsetLeft - (this.carousel.clientWidth - card.offsetWidth) / 2;
  }

  /** Put the selected card in the middle (without animation on first layout). */
  centreSelected(smooth: boolean): void {
    const card = this.slots[MODE_ORDER.indexOf(this.mode)];
    if (!card || !this.carousel.clientWidth) return;
    this.carousel.scrollTo({ left: this.targetLeft(card), behavior: smooth ? 'smooth' : 'auto' });
    if (!smooth) this.applyDepth();
  }

  /** Desktop: drag the strip with the mouse; snapping takes over on release. */
  private enableMouseDrag(): void {
    let x0 = 0;
    let left0 = 0;
    let dragging = false;
    let moved = false;
    this.carousel.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      dragging = true;
      moved = false;
      x0 = e.clientX;
      left0 = this.carousel.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) this.carousel.classList.add('dragging');
      moved = true;
      this.carousel.scrollLeft = left0 - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      if (!moved) return;
      this.carousel.classList.remove('dragging');
      // Snap to the nearest card; swallow the click that ends the drag.
      this.centreMode(MODE_ORDER[this.centred]);
      const stop = (ev: Event): void => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      this.carousel.addEventListener('click', stop, { capture: true, once: true });
      window.setTimeout(() => this.carousel.removeEventListener('click', stop, { capture: true }), 50);
    });
  }

  /** Card centres and spacing inside the strip (layout widths never change while scrolling). */
  private centres: number[] = [];
  private pitch = 1;

  private tileW = 140;

  private measure(): void {
    this.tileW = this.slots[0]?.offsetWidth || 140;
    this.centres = this.slots.map((c) => c.offsetLeft + c.offsetWidth / 2);
    this.pitch = this.centres.length > 1 ? this.centres[1] - this.centres[0] : 1;
  }

  /**
   * Cover-flow depth: the card in the middle is full size; the further a card is from the
   * middle the smaller, dimmer and more turned away it is. Transform + opacity only, written
   * once per frame while the strip moves (no layout reads inside the loop).
   */
  private applyDepth(): void {
    if (!this.centres.length || !this.carousel.clientWidth) this.measure();
    const mid = this.carousel.scrollLeft + this.carousel.clientWidth / 2;
    let best = 0;
    let bestA = Infinity;
    for (let k = 0; k < this.cards.length; k++) {
      const d = (this.centres[k] - mid) / this.pitch;
      const a = Math.min(Math.abs(d), 2.5);
      if (a < bestA) {
        bestA = a;
        best = k;
      }
      // Centre = large, near = medium (tucked behind the centre), far = small at the edges.
      const near = Math.min(a, 1);
      const far = Math.max(0, a - 1);
      const scale = 1 - 0.27 * near - 0.15 * Math.min(far, 1) - 0.08 * Math.max(0, far - 1);
      const sign = d < 0 ? -1 : 1;
      const pull = -sign * this.tileW * (0.14 * near + 0.36 * Math.min(far, 1) + 0.3 * Math.max(0, far - 1));
      const turn = -sign * (22 * near + 8 * Math.min(far, 1));
      const st = this.cards[k].style;
      st.transform = `translateX(${pull.toFixed(1)}px) perspective(800px) rotateY(${turn.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      st.opacity = (1 - 0.1 * near - 0.32 * Math.min(far, 1) - 0.3 * Math.max(0, far - 1)).toFixed(3);
      st.zIndex = String(10 - Math.round(a * 2));
      this.cards[k].classList.toggle('far', a > 1.35);
    }
    this.paintCentre(best);
  }

  private readonly onScroll = (): void => {
    if (!this.raf) {
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        this.applyDepth();
      });
    }
    // Commit the choice once the strip has stopped moving.
    window.clearTimeout(this.settle);
    this.settle = window.setTimeout(() => {
      const m = MODE_ORDER[this.centred];
      if (m && m !== this.mode) this.actions.selectMode(m);
    }, 140);
  };

  // --------------------------------------------------------------------------------------
  // Missions, install
  // --------------------------------------------------------------------------------------

  private renderMissions(): void {
    this.missions.replaceChildren(
      ...this.save.quests.daily.map((q) => {
        const def = questDef(q.id);
        const target = def?.target ?? 1;
        return h(
          'span',
          { class: `mission-row${q.done ? ' done' : ''}` },
          h('span', { class: 'mission-check', 'aria-hidden': 'true' }, q.done ? icon('check', 14) : null),
          h('span', { class: 'mission-name' }, tk(`q_${q.id}`), target > 1 ? h('small', {}, ` ${Math.min(q.p, target)}/${target}`) : null),
          h('span', { class: 'xp-pill' }, `+${def?.xp ?? 0} XP`),
        );
      }),
    );
  }

  private renderInstall(): void {
    const st = this.installState;
    if (st === 'none' || this.save.settings.installHidden) {
      this.installEl.hidden = true;
      return;
    }
    const close = h('button', { class: 'icon-btn small ghost', type: 'button', 'aria-label': t('close') }, icon('close', 16));
    onPress(close, () => this.actions.hideInstall());
    const body =
      st === 'prompt'
        ? (() => {
            const b = h('button', { class: 'btn btn-primary btn-small', type: 'button' }, icon('download', 16), h('span', {}, t('installApp')));
            onPress(b, () => this.actions.install());
            return b;
          })()
        : h('p', { class: 'install-steps' }, t('installIos'));
    this.installEl.hidden = false;
    this.installEl.replaceChildren(
      h('span', { class: 'install-icon' }, icon('download', 20)),
      h('div', { class: 'install-text' }, h('strong', {}, t('installTitle')), h('small', {}, t('installSub')), body),
      close,
    );
  }

  /** The carousel needs real widths: centre once the page is shown. */
  enter(): void {
    requestAnimationFrame(() => {
      this.measure();
      this.centreSelected(false);
    });
  }
}
