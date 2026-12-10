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
}

/**
 * Home: header, player progress, daily summary, the game-mode carousel (the focus of the
 * screen), today's missions and quick links. No board lives here — it only exists in play.
 * Everything shown is read from the save; empty data shows an empty state, never a number.
 */
export class HomePage {
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;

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
  private mode: ModeId = 'classic';
  private cards: HTMLElement[] = [];
  private slots: HTMLElement[] = [];
  private centred = -1;
  private raf = 0;
  private settle = 0;
  private dragging = false;
  private touching = false;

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
    // Never jump the strip under a finger: the silent re-centre waits until the touch ends.
    this.carousel.addEventListener('touchstart', () => (this.touching = true), { passive: true });
    const lift = (): void => {
      this.touching = false;
      this.onScroll();
    };
    this.carousel.addEventListener('touchend', lift, { passive: true });
    this.carousel.addEventListener('touchcancel', lift, { passive: true });
    this.carousel.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const next = this.centred + (e.key === 'ArrowRight' ? 1 : -1);
      this.centreCard(next);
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

    const inner = h(
      'div',
      { class: 'page-inner home-inner' },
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

  /**
   * The strip is endless: the 12 modes are laid out three times and, once a swipe has
   * settled, the scroll position jumps silently to the same card in the middle copy (every
   * copy looks identical, so the jump is invisible). There is always a card on both sides.
   */
  private static readonly COPIES = 3;

  private buildCarousel(): void {
    const n = MODE_ORDER.length;
    this.cards = [];
    for (let c = 0; c < HomePage.COPIES; c++) {
      MODE_ORDER.forEach((m, mi) => {
        const k = c * n + mi;
        const card = h(
          'div',
          { class: 'mode-tile', role: 'option', tabindex: c === 1 ? '0' : '-1', 'data-mode': m },
          h('span', { class: 'tile-icon' }, icon(MODE_ICON[m], 40)),
          // The daily mode's full name runs to three lines on a card; the strip uses its short form.
          h('span', { class: 'tile-name' }, m === 'daily' ? t('dailyShort') : modeName(m)),
          h('span', { class: 'tile-sub' }),
          h('button', { class: 'tile-play', type: 'button', tabindex: c === 1 ? '0' : '-1', 'aria-label': `${t('play')}: ${modeName(m)}` }, icon('play', 22)),
          h('span', { class: 'tile-shade', 'aria-hidden': 'true' }),
        );
        if (c !== 1) card.setAttribute('aria-hidden', 'true');
        const playBtn = card.querySelector('.tile-play') as HTMLElement;
        onPress(playBtn, (e) => {
          e.stopPropagation();
          if (this.centred !== k) return this.centreCard(k);
          this.actions.selectMode(m);
          if (this.save.run(m)) this.actions.continueRun(m);
          else this.actions.play(m);
        });
        const activate = (): void => {
          if (this.centred !== k) this.centreCard(k);
          else this.actions.openModeInfo(m);
        };
        onPress(card, activate);
        card.addEventListener('keydown', (e) => {
          if (e.target !== card || (e.key !== 'Enter' && e.key !== ' ')) return;
          e.preventDefault();
          activate();
        });
        this.cards.push(card);
      });
    }
    // Snap points live on plain slots: the depth transform is on the card inside, so it can
    // never move the snap position (transformed boxes would shift where the strip stops).
    this.slots = this.cards.map((c) => h('div', { class: 'mode-slot' }, c));
    this.carousel.replaceChildren(...this.slots);
    this.dots.replaceChildren(...MODE_ORDER.map(() => h('i')));
  }

  /** Per-card sub-lines and the selected state (no DOM rebuild, so scroll position is kept). */
  private renderCarouselState(): void {
    const today = this.save.daily[dayKey()];
    const n = MODE_ORDER.length;
    this.cards.forEach((card, k) => {
      const m = MODE_ORDER[k % n];
      const run = this.save.run(m);
      const sub = card.querySelector('.tile-sub') as HTMLElement;
      sub.textContent =
        m === 'daily' && today?.done ? t('todayDone') : run && k === this.centred ? `${t('continueRun')} · ${t('level')} ${run.level}` : tk(`modeTag_${m}`);
      card.classList.toggle('has-run', !!run);
      card.toggleAttribute('data-done', m === 'daily' && !!today?.done);
    });
    this.paintCentre(this.centred >= 0 && MODE_ORDER[this.centred % n] === this.mode ? this.centred : this.homeIndex(this.mode));
  }

  /** Index of a mode's card in the middle copy. */
  private homeIndex(m: ModeId): number {
    return MODE_ORDER.length + Math.max(0, MODE_ORDER.indexOf(m));
  }

  private paintCentre(k: number): void {
    if (k === this.centred && this.cards[k]?.classList.contains('sel')) return;
    const n = MODE_ORDER.length;
    const prev = this.cards[this.centred];
    if (prev) {
      prev.classList.remove('sel');
      prev.setAttribute('aria-selected', 'false');
    }
    this.centred = k;
    const card = this.cards[k];
    if (!card) return;
    card.classList.add('sel');
    card.setAttribute('aria-selected', 'true');
    Array.from(this.dots.children).forEach((d, i) => d.classList.toggle('on', i === k % n));
    const m = MODE_ORDER[k % n];
    const run = this.save.run(m);
    const sub = card.querySelector('.tile-sub') as HTMLElement;
    if (run) sub.textContent = `${t('continueRun')} · ${t('level')} ${run.level}`;
  }

  /** Smoothly bring card k to the middle. */
  private centreCard(k: number): void {
    const slot = this.slots[Math.max(0, Math.min(this.slots.length - 1, k))];
    if (!slot) return;
    this.carousel.scrollTo({ left: this.targetLeft(slot), behavior: 'smooth' });
  }

  private targetLeft(slot: HTMLElement): number {
    return slot.offsetLeft - (this.carousel.clientWidth - slot.offsetWidth) / 2;
  }

  /** Put the selected card (middle copy) in the middle, without animation. */
  centreSelected(smooth: boolean): void {
    const slot = this.slots[this.homeIndex(this.mode)];
    if (!slot || !this.carousel.clientWidth) return;
    this.carousel.scrollTo({ left: this.targetLeft(slot), behavior: smooth ? 'smooth' : 'auto' });
    if (!smooth) this.applyDepth();
  }

  /** After a swipe settles in an outer copy, jump to the same card in the middle copy. */
  private recentre(): void {
    const n = MODE_ORDER.length;
    const k = this.centred;
    if (k >= n && k < 2 * n) return;
    const to = n + (k % n);
    const dx = (to - k) * this.pitch;
    this.centred = -1;
    this.cards[k]?.classList.remove('sel');
    this.carousel.scrollLeft += dx;
    this.applyDepth();
  }

  /** Desktop: drag the strip with the mouse; snapping takes over on release. */
  private enableMouseDrag(): void {
    let x0 = 0;
    let left0 = 0;
    let moved = false;
    this.carousel.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      this.dragging = true;
      moved = false;
      x0 = e.clientX;
      left0 = this.carousel.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) this.carousel.classList.add('dragging');
      moved = true;
      this.carousel.scrollLeft = left0 - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!moved) return;
      this.carousel.classList.remove('dragging');
      // Snap to the nearest card; swallow the click that ends the drag.
      this.centreCard(this.centred);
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
   * Depth layout, as a function of each card's distance d from the middle (in cards):
   *   d = 0  centre: full size, flat, bright;
   *   d = 1  near: ~80 %, turned so its outer edge recedes, tucked a little behind the centre;
   *   d = 2  far: ~62 %, turned further, darker, peeking at the screen edge;
   *   d > 2  fades out behind the far card.
   * Values between the stops are interpolated, so a swipe scales cards continuously.
   * Transform + opacity only, written once per frame while the strip moves (no layout reads).
   */
  private static readonly POS = [0, 0.8, 1.2, 1.5]; // visual offset from the middle, in card widths
  private static readonly SCALE = [1, 0.8, 0.64, 0.52];
  private static readonly TURN = [0, 34, 46, 52]; // degrees
  private static readonly SHADE = [0, 0.22, 0.5, 0.7]; // darkening layer opacity

  private applyDepth(): void {
    if (!this.centres.length || !this.carousel.clientWidth) this.measure();
    const mid = this.carousel.scrollLeft + this.carousel.clientWidth / 2;
    const lerp = (t: readonly number[], a: number): number => {
      const i = Math.min(Math.floor(a), t.length - 2);
      return t[i] + (t[i + 1] - t[i]) * Math.min(1, a - i);
    };
    let best = 0;
    let bestA = Infinity;
    for (let k = 0; k < this.cards.length; k++) {
      const d = (this.centres[k] - mid) / this.pitch;
      const a = Math.min(Math.abs(d), 3);
      if (a >= 3 && this.cards[k].style.opacity === '0') continue; // off-stage and already hidden
      if (a < bestA) {
        bestA = a;
        best = k;
      }
      const sign = d < 0 ? -1 : 1;
      // The slot sits d card-widths away; move the card to where the depth layout wants it.
      const shift = sign * (lerp(HomePage.POS, a) - a) * this.tileW;
      const turn = sign * lerp(HomePage.TURN, a);
      const card = this.cards[k];
      const st = card.style;
      st.transform = `translateX(${shift.toFixed(1)}px) perspective(700px) rotateY(${turn.toFixed(2)}deg) scale(${lerp(HomePage.SCALE, a).toFixed(3)})`;
      st.opacity = a <= 2 ? '1' : a >= 3 ? '0' : (3 - a).toFixed(3);
      st.zIndex = String(20 - Math.round(a * 4));
      (card.lastElementChild as HTMLElement).style.opacity = lerp(HomePage.SHADE, a).toFixed(3);
      card.classList.toggle('far', a > 1.5);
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
      if (this.dragging || this.touching) return;
      this.recentre();
      const m = MODE_ORDER[this.centred % MODE_ORDER.length];
      if (m && m !== this.mode) this.actions.selectMode(m);
    }, 140);
  };

  // --------------------------------------------------------------------------------------
  // Missions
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

  /** The carousel needs real widths: centre once the page is shown. */
  enter(): void {
    requestAnimationFrame(() => {
      this.measure();
      this.centreSelected(false);
    });
  }
}
