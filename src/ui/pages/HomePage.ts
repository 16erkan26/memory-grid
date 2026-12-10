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
/** A card's look at some distance from the middle (all values as CSS strings). */
interface Look {
  transform: string;
  opacity: string;
  glow: string;
  play: string;
  shade: string;
  sub: string;
  z: string;
  hidden: boolean;
}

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
  private centred = -1;
  private rendered = false;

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
    this.wireCarousel();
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
    if (!changed || !this.rendered) return this.render();
    // Only the strip depends on the mode: no need to rebuild the rest of the page.
    this.renderCarouselState();
    if (!this.anim && !this.drag) this.centreSelected();
  }

  get selectedMode(): ModeId {
    return this.mode;
  }

  /** Rebuild every dynamic part from the save (cheap; called on enter / data change). */
  render(): void {
    this.rendered = true;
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
   * The strip is driven by its own motion, not by native scrolling: `pos` is a real number
   * (which card sits in the middle, fractions while moving). The finger moves `pos` directly,
   * every card is placed from `pos` in the same frame (no scroll-event lag), and on release a
   * critically damped spring carries the finger's speed into the nearest card, so the motion
   * never stops between two cards and never jumps. The strip is endless: a card's distance is
   * taken around the ring of modes, so there are always cards on both sides.
   *
   * Per frame only transform and opacity are written, only for cards on stage and only when a
   * value changed; layers are found once. (Sampling the spring into Web Animations keyframes
   * was measured too: it cost more main-thread style work per swipe, so it is not used.)
   */
  private pos = 0;
  private pitchPx = 140;
  private frame = 0;
  private anim: { from: number; to: number; v0: number; t0: number } | null = null;
  /** Per-card layers, found once (never queried while the strip moves). */
  private parts: Array<{ glow: HTMLElement; play: HTMLElement; shade: HTMLElement; sub: HTMLElement }> = [];
  /** Last value written per card and property: identical writes are skipped. */
  private written: Array<Record<string, string>> = [];
  private drag: { id: number; x0: number; y0: number; pos0: number; live: boolean; samples: Array<[number, number]> } | null = null;
  private clickBlockUntil = 0;
  private wheelTimer = 0;
  private commitTimer = 0;

  /** Depth stops by distance from the middle (in cards); values between stops interpolate. */
  private static readonly POS = [0, 0.8, 1.2, 1.5, 1.7]; // visual offset, in card widths
  private static readonly SCALE = [1, 0.8, 0.64, 0.52, 0.45];
  private static readonly TURN = [0, 34, 46, 52, 56]; // degrees, outer edge recedes
  private static readonly SHADE = [0, 0.22, 0.5, 0.7, 0.85]; // darkening layer
  /** Spring stiffness (1/ms): settles in ~350 ms, never overshoots. */
  private static readonly OMEGA = 0.017;

  private buildCarousel(): void {
    this.cards = MODE_ORDER.map((m, i) => {
      const card = h(
        'div',
        { class: 'mode-tile', role: 'option', tabindex: '0', 'data-mode': m },
        h('span', { class: 'tile-glow', 'aria-hidden': 'true' }),
        h('span', { class: 'tile-icon' }, icon(MODE_ICON[m], 40)),
        // The daily mode's full name runs to three lines on a card; the strip uses its short form.
        h('span', { class: 'tile-name' }, m === 'daily' ? t('dailyShort') : modeName(m)),
        h('span', { class: 'tile-sub' }),
        h('button', { class: 'tile-play', type: 'button', 'aria-label': `${t('play')}: ${modeName(m)}` }, icon('play', 22)),
        h('span', { class: 'tile-shade', 'aria-hidden': 'true' }),
      );
      const playBtn = card.querySelector('.tile-play') as HTMLElement;
      onPress(playBtn, (e) => {
        e.stopPropagation();
        if (this.centred !== i) return this.goTo(i);
        this.actions.selectMode(m);
        if (this.save.run(m)) this.actions.continueRun(m);
        else this.actions.play(m);
      });
      const activate = (): void => {
        if (this.centred !== i) this.goTo(i);
        else this.actions.openModeInfo(m);
      };
      onPress(card, activate);
      card.addEventListener('keydown', (e) => {
        if (e.target !== card || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        activate();
      });
      return card;
    });
    this.parts = this.cards.map((c) => ({
      glow: c.querySelector('.tile-glow') as HTMLElement,
      play: c.querySelector('.tile-play') as HTMLElement,
      shade: c.querySelector('.tile-shade') as HTMLElement,
      sub: c.querySelector('.tile-sub') as HTMLElement,
    }));
    this.written = this.cards.map(() => ({}));
    this.carousel.replaceChildren(...this.cards);
    this.dots.replaceChildren(...MODE_ORDER.map(() => h('i')));
  }

  private wireCarousel(): void {
    const el = this.carousel;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    // A drag ends with a click on whatever was under the finger: swallow it.
    el.addEventListener(
      'click',
      (e) => {
        if (performance.now() < this.clickBlockUntil) {
          e.stopPropagation();
          e.preventDefault();
        }
      },
      { capture: true },
    );
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const base = this.anim ? this.anim.to : Math.round(this.pos);
      this.animateTo(base + (e.key === 'ArrowRight' ? 1 : -1), 0);
    });
    // Trackpads / horizontal wheels move the strip; vertical wheel still scrolls the page.
    el.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
        e.preventDefault();
        this.stopSpring();
        this.pos += e.deltaX / this.pitchPx;
        this.schedule();
        window.clearTimeout(this.wheelTimer);
        this.wheelTimer = window.setTimeout(() => this.animateTo(Math.round(this.pos), 0), 90);
      },
      { passive: false },
    );
    window.addEventListener('resize', () => requestAnimationFrame(() => {
      this.stopSpring();
      this.measure();
      this.place();
    }));
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.drag) return;
    // Catch the strip where it is: a moving strip stops under the finger.
    const wasMoving = !!this.anim;
    this.stopSpring();
    window.clearTimeout(this.commitTimer);
    this.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, pos0: this.pos, live: false, samples: [[e.timeStamp, e.clientX]] };
    if (wasMoving) this.clickBlockUntil = performance.now() + 600;
  };

  private readonly onMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0;
    if (!d.live) {
      const dy = e.clientY - d.y0;
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
      d.live = true;
      d.x0 = e.clientX; // start from here so the strip does not jump by the threshold
      try {
        this.carousel.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone */
      }
      this.carousel.classList.add('dragging');
      return;
    }
    this.pos = d.pos0 - (e.clientX - d.x0) / this.pitchPx;
    d.samples.push([e.timeStamp, e.clientX]);
    if (d.samples.length > 8) d.samples.shift();
    this.schedule();
  };

  private readonly onUp = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    if (!d.live) {
      // A tap, or the browser took the gesture for a vertical page scroll: settle where we are.
      if (Math.abs(this.pos - Math.round(this.pos)) > 0.001) this.animateTo(Math.round(this.pos), 0);
      return;
    }
    this.carousel.classList.remove('dragging');
    this.clickBlockUntil = performance.now() + 350;
    // Finger speed over the last ~100 ms, in cards per ms (positive = towards later cards).
    const now = d.samples[d.samples.length - 1];
    let first = now;
    for (const smp of d.samples) if (now[0] - smp[0] <= 100) {
      first = smp;
      break;
    }
    const dt = now[0] - first[0];
    const v = dt > 0 && e.type === 'pointerup' ? -(now[1] - first[1]) / dt / this.pitchPx : 0;
    // Where a flick would carry the strip, at most three cards on.
    let target = Math.round(this.pos + Math.max(-3, Math.min(3, v * 95)));
    const start = Math.round(d.pos0);
    if (target === start && Math.abs(v) > 0.0016) target = start + Math.sign(v);
    this.animateTo(target, v);
  };

  /** Critically damped spring offset and speed at time t (ms): no overshoot past the card. */
  private static spring(x0: number, v0: number, t: number): [number, number] {
    const w = HomePage.OMEGA;
    const e = Math.exp(-w * t);
    return [(x0 + (v0 + w * x0) * t) * e, (v0 - w * (v0 + w * x0) * t) * e];
  }

  /** Spring the strip to card position `to`, starting with velocity v (cards/ms). */
  private animateTo(to: number, v: number): void {
    this.stopSpring();
    this.anim = { from: this.pos, to, v0: v, t0: performance.now() };
    this.schedule();
  }

  /** Stop a spring where it is right now (a finger caught the strip, or a jump is coming). */
  private stopSpring(): void {
    const a = this.anim;
    if (!a) return;
    this.pos = a.to + HomePage.spring(a.from - a.to, a.v0, performance.now() - a.t0)[0];
    this.anim = null;
  }

  /** Move to mode index i by the shortest way round the ring. */
  private goTo(i: number): void {
    const n = this.cards.length;
    const base = this.anim ? this.anim.to : Math.round(this.pos);
    const k = ((((i - base) % n) + n + n / 2) % n) - n / 2;
    this.animateTo(base + k, 0);
  }

  /** One frame of motion: follow the finger, or advance the spring. */
  private schedule(): void {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    const a = this.anim;
    if (a) {
      const [x, vel] = HomePage.spring(a.from - a.to, a.v0, Math.max(0, now - a.t0));
      if (Math.abs(x) < 0.0008 && Math.abs(vel) < 0.00005) {
        this.pos = a.to;
        this.anim = null;
        this.place();
        this.settled();
        return;
      }
      this.pos = a.to + x;
      this.place();
      this.schedule();
      return;
    }
    this.place();
  };

  /** The strip came to rest: keep pos small and commit the choice. */
  private settled(): void {
    const n = this.cards.length;
    const k = Math.round(this.pos);
    this.pos = ((k % n) + n) % n;
    // Saving the choice (sound, haptic, a save-file write) waits a moment, so it never lands
    // on the frames of a quick follow-up swipe; a new touch postpones it to the next rest.
    window.clearTimeout(this.commitTimer);
    this.commitTimer = window.setTimeout(() => {
      const m = MODE_ORDER[this.pos];
      if (m && m !== this.mode && !this.drag && !this.anim) this.actions.selectMode(m);
    }, 160);
  }

  /** Card widths and the common card height (cards are absolutely placed in the stage). */
  private measure(): void {
    const first = this.cards[0];
    if (!first || !this.carousel.clientWidth) return;
    this.pitchPx = first.offsetWidth || 140;
    for (const c of this.cards) c.style.height = '';
    let tall = 0;
    for (const c of this.cards) tall = Math.max(tall, c.offsetHeight);
    for (const c of this.cards) c.style.height = `${tall}px`;
    this.carousel.style.setProperty('--th', `${tall}px`);
    for (const w of this.written) delete w.transform; // positions depend on the card width
  }

  /** Put the selected mode in the middle, without animation. */
  centreSelected(): void {
    this.stopSpring();
    this.pos = Math.max(0, MODE_ORDER.indexOf(this.mode));
    this.place();
  }

  /** Signed distance of card k from the middle around the ring, in [-n/2, n/2). */
  private ringDist(k: number, pos: number): number {
    const n = this.cards.length;
    return ((((k - pos) % n) + n + n / 2) % n) - n / 2;
  }

  /**
   * How a card looks at distance d from the middle. Every state uses the same transform
   * function list, so any two states interpolate smoothly.
   */
  private look(d: number): Look {
    const lerp = (tab: readonly number[], a: number): number => {
      const i = Math.min(Math.floor(a), tab.length - 2);
      return tab[i] + (tab[i + 1] - tab[i]) * Math.min(1, a - i);
    };
    const a = Math.min(Math.abs(d), 3);
    const sign = d < 0 ? -1 : 1;
    const x = sign * lerp(HomePage.POS, a) * this.pitchPx;
    return {
      transform: `translateX(${x.toFixed(2)}px) perspective(700px) rotateY(${(sign * lerp(HomePage.TURN, a)).toFixed(2)}deg) scale(${lerp(HomePage.SCALE, a).toFixed(4)})`,
      opacity: a <= 2 ? '1' : (3 - a).toFixed(3),
      // The mint frame, glow and play button fade with distance instead of popping.
      glow: Math.max(0, 1 - a * 1.6).toFixed(3),
      play: Math.max(0, 1 - a * 2.4).toFixed(3),
      shade: lerp(HomePage.SHADE, a).toFixed(3),
      sub: Math.min(1, Math.max(0, (1.75 - a) / 0.5)).toFixed(3),
      z: String(20 - Math.round(a * 4)),
      hidden: a >= 3,
    };
  }

  /**
   * Place every card from `pos` with inline styles. Transform and opacity only, and each value
   * is written only when it differs from the last one, so a moving strip touches few styles
   * and never causes layout.
   */
  private place(): void {
    const n = this.cards.length;
    let best = 0;
    let bestA = Infinity;
    for (let k = 0; k < n; k++) {
      const d = this.ringDist(k, this.pos);
      const a = Math.abs(d);
      if (a < bestA) {
        bestA = a;
        best = k;
      }
      const l = this.look(d);
      const w = this.written[k];
      const st = this.cards[k].style;
      if (l.hidden && w.opacity === '0') continue; // off stage and already hidden
      const pt = this.parts[k];
      if (w.transform !== l.transform) st.transform = w.transform = l.transform;
      if (w.opacity !== l.opacity) st.opacity = w.opacity = l.opacity;
      if (w.z !== l.z) st.zIndex = w.z = l.z;
      if (w.glow !== l.glow) pt.glow.style.opacity = w.glow = l.glow;
      if (w.play !== l.play) pt.play.style.opacity = w.play = l.play;
      if (w.shade !== l.shade) pt.shade.style.opacity = w.shade = l.shade;
      if (w.sub !== l.sub) pt.sub.style.opacity = w.sub = l.sub;
    }
    if (!this.anim) this.paintCentre(best);
  }

  /** Per-card sub-lines and the selected state (no DOM rebuild). */
  private renderCarouselState(): void {
    const today = this.save.daily[dayKey()];
    this.cards.forEach((card, k) => {
      const m = MODE_ORDER[k];
      const run = this.save.run(m);
      const sub = this.parts[k].sub;
      const text =
        m === 'daily' && today?.done ? t('todayDone') : run && k === this.centred ? `${t('continueRun')} · ${t('level')} ${run.level}` : tk(`modeTag_${m}`);
      if (sub.textContent !== text) sub.textContent = text;
      card.classList.toggle('has-run', !!run);
      card.toggleAttribute('data-done', m === 'daily' && !!today?.done);
    });
    if (this.centred < 0) this.pos = Math.max(0, MODE_ORDER.indexOf(this.mode));
    this.place();
  }

  private paintCentre(k: number): void {
    if (k === this.centred) return;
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
    Array.from(this.dots.children).forEach((d, i) => d.classList.toggle('on', i === k));
    const run = this.save.run(MODE_ORDER[k]);
    if (run) (card.querySelector('.tile-sub') as HTMLElement).textContent = `${t('continueRun')} · ${t('level')} ${run.level}`;
  }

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

  /** The carousel needs real sizes: measure once the page is shown. */
  enter(): void {
    requestAnimationFrame(() => {
      this.measure();
      this.centreSelected();
    });
  }
}
