import { gsap } from 'gsap';
import type { GridManager } from '../../grid/GridManager';
import { TileAnimations } from '../../grid/TileAnimations';
import { COLOR_SET, dayKey, GRID_SIZES, MODE_ORDER, MODES, type ModeId } from '../../config/modes';
import { CHAPTERS, chapterDef, chapterFor, hexCss } from '../../config/chapters';
import type { SaveManager } from '../../storage/SaveManager';
import { BADGES, dayStreak, levelFromXp, questDef, rewardLevel } from '../../progress/Progression';
import { lastDays, periodSummary } from '../../progress/Analytics';
import { h, icon, onPress } from '../dom';
import { formatMs, formatNumber, formatPercent, t, tf, tk } from '../i18n';
import { avatar, badgeMedal, MODE_ICON, modeName, progressBar, sectionHead } from '../parts';
import { columnChart, attachTooltip } from '../charts';

export interface HomeActions {
  play(mode: ModeId): void;
  continueRun(mode: ModeId): void;
  selectMode(mode: ModeId): void;
  openModeInfo(mode: ModeId): void;
  openSettings(): void;
  openInbox(): void;
  goTab(tab: 'stats' | 'quests' | 'profile'): void;
  /** Practice area: open its setup sheet. */
  openPractice(): void;
  /** Practice area: pick a board size (and select the practice mode). */
  practiceSize(size: number): void;
  /** Resize the real board for the showcase / selected mode. */
  setBoard(size: number): void;
  install(): void;
  hideInstall(): void;
  /** Chapters: choose whose light is shown (an unlocked chapter). */
  pickChapter(id: number): void;
}

/** How the app can be installed here: Chrome/Edge/Android prompt, iOS share sheet, or not at all. */
export type InstallState = 'none' | 'prompt' | 'ios';

/**
 * Home dashboard: greeting + daily goal, the play card with the living 4×4 board, game
 * modes, today's quests, recent badges and a compact weekly summary.
 * The board itself is the real PixiJS grid, placed behind `slot` by the Game.
 */
export class HomePage {
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  readonly slot: HTMLElement;
  private readonly streakChip: HTMLElement;
  private readonly bellDot: HTMLElement;
  private readonly greetEl: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly av = avatar('avatar-md');
  private readonly goalRing: HTMLElement;
  private readonly goalText: HTMLElement;
  private readonly goalSub: HTMLElement;
  private readonly heroMode: HTMLElement;
  private readonly heroStats: HTMLElement;
  private readonly heroNote: HTMLElement;
  private readonly actionsEl: HTMLElement;
  private readonly modeGrid: HTMLElement;
  private readonly questList: HTMLElement;
  private readonly badgeRow: HTMLElement;
  private readonly perf: HTMLElement;
  private readonly practiceEl: HTMLElement;
  private readonly installEl: HTMLElement;
  private readonly chapterStrip: HTMLElement;
  private readonly chapterNote: HTMLElement;
  private mode: ModeId = 'classic';
  installState: InstallState = 'none';
  /** Grid Journey showcase: board size shown in the current loop. */
  private growDemo = 2;

  // Showcase state.
  private showcase: gsap.core.Timeline | null = null;
  private startDelay: gsap.core.Tween | null = null;
  private cameraT = 0;
  private active = false;
  motionScale = 1;

  constructor(
    private readonly grid: GridManager,
    private readonly save: SaveManager,
    private readonly actions: HomeActions,
  ) {
    // --- App bar --------------------------------------------------------------------
    const mark = h('span', { class: 'logo-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
    this.streakChip = h('span', { class: 'chip chip-streak' });
    this.bellDot = h('i', { class: 'dot', hidden: true });
    const bell = h('button', { class: 'icon-btn', type: 'button', 'data-i18n-label': 'inbox' }, icon('bell', 20), this.bellDot);
    const gear = h('button', { class: 'icon-btn', type: 'button', 'data-i18n-label': 'settings' }, icon('settings', 20));
    const streakBtn = h('button', { class: 'chip-btn', type: 'button', 'data-i18n-label': 'dayStreak' }, this.streakChip);
    onPress(bell, () => actions.openInbox());
    onPress(gear, () => actions.openSettings());
    onPress(streakBtn, () => actions.goTab('profile'));
    const appbar = h(
      'header',
      { class: 'appbar' },
      h('div', { class: 'logo' }, mark, h('span', { class: 'logo-text' }, 'MEMORY', h('b', {}, 'GRID'))),
      h('div', { class: 'appbar-actions' }, streakBtn, bell, gear),
    );

    // --- Greeting + daily goal ------------------------------------------------------
    this.greetEl = h('p', { class: 'greet-hi' });
    this.nameEl = h('h1', { class: 'greet-name' });
    const avBtn = h('button', { class: 'avatar-btn', type: 'button', 'data-i18n-label': 'profile' }, this.av.el);
    onPress(avBtn, () => actions.goTab('profile'));
    this.goalRing = h('span', { class: 'goal-ring' }, h('span', { class: 'goal-ring-text' }));
    this.goalText = h('span', { class: 'goal-title' });
    this.goalSub = h('span', { class: 'goal-sub' });
    const goal = h(
      'button',
      { class: 'goal-btn', type: 'button', 'data-i18n-label': 'dailyGoal' },
      this.goalRing,
      h('span', { class: 'goal-cap', 'data-i18n': 'dailyGoal' }),
    );
    onPress(goal, () => actions.goTab('quests'));

    // --- Hero play card ---------------------------------------------------------------
    this.heroMode = h('span', { class: 'hero-mode' });
    const infoBtn = h('button', { class: 'link-btn', type: 'button' }, h('span', { 'data-i18n': 'rules' }), icon('chevron', 16));
    onPress(infoBtn, () => actions.openModeInfo(this.mode));
    this.slot = h('div', { class: 'grid-slot hero-slot', 'data-slot': 'menu', role: 'button', tabindex: '-1', 'aria-hidden': 'true' });
    // Tapping the board starts the selected mode, like the main button.
    onPress(this.slot, () => this.primary());
    this.heroStats = h('div', { class: 'hero-stats' });
    this.heroNote = h('p', { class: 'hero-note' });
    this.actionsEl = h('div', { class: 'hero-actions' });
    const hero = h(
      'section',
      { class: 'hero', 'aria-label': 'Memory Grid' },
      h('div', { class: 'hero-head' }, this.heroMode, infoBtn),
      this.slot,
      this.heroNote,
      this.heroStats,
      this.actionsEl,
    );

    // --- Sections ------------------------------------------------------------------------
    this.modeGrid = h('div', { class: 'mode-grid' });
    this.questList = h('div', { class: 'card quest-mini' });
    const allQuests = h('button', { class: 'link-btn', type: 'button' }, h('span', { 'data-i18n': 'seeAll' }), icon('chevron', 16));
    onPress(allQuests, () => actions.goTab('quests'));
    this.badgeRow = h('div', { class: 'card badge-row' });
    const allBadges = h('button', { class: 'link-btn', type: 'button' }, h('span', { 'data-i18n': 'seeAll' }), icon('chevron', 16));
    onPress(allBadges, () => actions.goTab('profile'));
    this.perf = h('div', { class: 'card perf-card' });
    attachTooltip(this.perf);
    const allStats = h('button', { class: 'link-btn', type: 'button' }, h('span', { 'data-i18n': 'seeAll' }), icon('chevron', 16));
    onPress(allStats, () => actions.goTab('stats'));
    this.practiceEl = h('div', { class: 'card practice-card' });
    const practiceSetup = h('button', { class: 'link-btn', type: 'button' }, h('span', { 'data-i18n': 'customize' }), icon('chevron', 16));
    onPress(practiceSetup, () => actions.openPractice());
    this.installEl = h('div', { class: 'install-card', hidden: true });
    this.chapterStrip = h('div', { class: 'chapter-strip', role: 'list' });
    this.chapterNote = h('span', { class: 'chapter-note' });

    const greeting = h(
      'div',
      { class: 'greet' },
      avBtn,
      h('div', { class: 'greet-texts' }, this.greetEl, this.nameEl, h('p', { class: 'greet-sub' }, this.goalText, this.goalSub)),
      goal,
    );
    const inner = h(
      'div',
      { class: 'page-inner home-inner' },
      h('div', { class: 'home-col home-main' }, greeting, hero),
      h(
        'div',
        { class: 'home-col home-side' },
        this.installEl,
        h('section', { class: 'section' }, sectionHead('modes'), this.modeGrid),
        h('section', { class: 'section section-chapters' }, sectionHead('chapters', this.chapterNote), this.chapterStrip),
        h('section', { class: 'section' }, sectionHead('practiceArea', practiceSetup), this.practiceEl),
        h('section', { class: 'section' }, sectionHead('dailyQuests', allQuests), this.questList),
        h('section', { class: 'section' }, sectionHead('badges', allBadges), this.badgeRow),
        h('section', { class: 'section' }, sectionHead('weeklyPerf', allStats), this.perf),
      ),
    );
    this.scroller = h('div', { class: 'page-scroll' }, inner);
    this.el = h('section', { class: 'page page-home', 'data-page': 'home' }, appbar, this.scroller);
  }

  private primary(): void {
    if (this.save.run(this.mode)) this.actions.continueRun(this.mode);
    else this.actions.play(this.mode);
  }

  setMode(m: ModeId): void {
    const changed = m !== this.mode;
    this.mode = m;
    this.render();
    if (changed && this.active) this.restartShowcase();
  }

  get selectedMode(): ModeId {
    return this.mode;
  }

  /** Rebuild every dynamic part from the save (cheap; called on enter / data change). */
  render(): void {
    const save = this.save;
    const now = new Date();
    const hr = now.getHours();
    this.greetEl.textContent = t(hr < 5 ? 'night' : hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening');
    this.nameEl.textContent = save.profile.name || t('player');
    const lv = levelFromXp(save.profile.xp);
    this.av.set(save.profile.name || t('player'), lv.level, lv.into / lv.need);
    const streak = dayStreak(save);
    this.streakChip.replaceChildren(icon('flame', 16), h('span', {}, String(streak)));
    this.streakChip.classList.toggle('on', streak > 0);
    this.streakChip.parentElement?.setAttribute('aria-label', `${t('dayStreak')}: ${tf('days', { n: streak })}`);
    this.bellDot.hidden = !save.inbox.some((i) => !i.seen);

    // Daily goal = today's quests.
    const q = save.quests.daily;
    const done = q.filter((x) => x.done).length;
    const total = q.length || 3;
    this.goalRing.style.setProperty('--p', `${(done / total) * 360}deg`);
    (this.goalRing.firstChild as HTMLElement).textContent = `${done}/${total}`;
    this.goalRing.classList.toggle('complete', done >= total);
    this.goalText.textContent = done >= total ? t('goalDone') : tf('goalProgress', { done, total });
    const last = save.history[save.history.length - 1];
    this.goalSub.textContent = ` · ${last ? tf('lastGame', { score: formatNumber(last.s), level: last.l }) : t('noGameYet')}`;

    this.renderHero();
    this.renderModes();
    this.renderChapters();
    this.renderPractice();
    this.renderInstall();
    this.renderQuests();
    this.renderBadges();
    this.renderPerf();
  }

  private renderHero(): void {
    const m = this.mode;
    const ms = this.save.modeStats(m);
    this.heroMode.replaceChildren(h('span', { class: 'mode-icon' }, icon(MODE_ICON[m], 18)), h('span', {}, modeName(m)));
    const cell = (label: string, value: string): HTMLElement =>
      h('div', { class: 'hero-stat' }, h('span', { class: 'label' }, label), h('span', { class: 'value' }, value));
    const run = this.save.run(m);
    this.heroNote.textContent = '';
    this.heroNote.hidden = true;
    if (m === 'daily') {
      const today = this.save.daily[dayKey()];
      this.heroStats.replaceChildren(
        cell(t('bestToday'), today ? formatNumber(today.best) : '—'),
        cell(t('best'), ms.best ? formatNumber(ms.best) : '—'),
      );
      if (today?.done) {
        this.heroNote.hidden = false;
        this.heroNote.replaceChildren(icon('check', 16), h('span', {}, t('todayDone')));
      }
    } else if (m === 'practice') {
      const p = this.save.settings.practice;
      this.heroStats.replaceChildren(
        cell(t('board'), `${p.size}×${p.size}`),
        cell(t('length'), String(p.length)),
        cell(t('speed'), t(p.speed === 'slow' ? 'speedSlow' : p.speed === 'fast' ? 'speedFast' : 'speedNormal')),
      );
    } else {
      this.heroStats.replaceChildren(cell(t('lastLevel'), ms.lastLevel ? String(ms.lastLevel) : '—'), cell(t('best'), ms.best ? formatNumber(ms.best) : '—'));
    }

    const playBtn = h('button', { class: 'btn btn-primary btn-play', type: 'button' }, icon('play', 18), h('span', {}, t(m === 'daily' && this.save.daily[dayKey()]?.done ? 'playAgainToday' : 'play')));
    if (run) {
      const pips = '●'.repeat(run.lives) + '○'.repeat(Math.max(0, MODES[m].lives - run.lives));
      const cont = h(
        'button',
        { class: 'btn btn-primary btn-play btn-continue', type: 'button' },
        h('span', { class: 'btn-row' }, icon('play', 18), h('span', {}, t('continueRun'))),
        h('small', { class: 'continue-info' }, `${t('level')} ${run.level}  ·  ${pips}`),
      );
      const fresh = h('button', { class: 'btn btn-ghost btn-new', type: 'button' }, icon('replay', 16), h('span', {}, t('newGame')));
      onPress(cont, () => this.actions.continueRun(m));
      onPress(fresh, () => this.actions.play(m));
      this.actionsEl.replaceChildren(cont, fresh);
    } else if (m === 'practice') {
      const setup = h('button', { class: 'btn btn-ghost btn-new', type: 'button' }, icon('settings', 16), h('span', {}, t('customize')));
      onPress(playBtn, () => this.actions.play(m));
      onPress(setup, () => this.actions.openPractice());
      this.actionsEl.replaceChildren(playBtn, setup);
    } else {
      onPress(playBtn, () => this.actions.play(m));
      this.actionsEl.replaceChildren(playBtn);
    }
  }

  private renderModes(): void {
    const today = this.save.daily[dayKey()];
    this.modeGrid.replaceChildren(
      ...MODE_ORDER.map((m) => {
        const ms = this.save.modeStats(m);
        const need = MODES[m].chapter ?? 0;
        const locked = need > chapterFor(this.save.profile.rounds);
        const sub = locked
          ? tf('chapterN', { n: need })
          :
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
            class: `mode-card${m === this.mode ? ' selected' : ''}${m === 'daily' && today?.done ? ' done' : ''}${locked ? ' locked' : ''}`,
            type: 'button',
            'aria-pressed': String(m === this.mode),
            'aria-disabled': locked ? 'true' : undefined,
            title: locked ? tf('modeLockedChapter', { n: need, name: tk(`chapter_${chapterDef(need).key}`) }) : undefined,
          },
          h('span', { class: 'mode-icon' }, icon(locked ? 'lock' : MODE_ICON[m], 20)),
          h('span', { class: 'mode-name' }, m === 'daily' ? tk('modeShort_daily') : modeName(m)),
          h('span', { class: 'mode-sub' }, sub),
          this.save.run(m) ? h('i', { class: 'mode-resume', 'aria-hidden': 'true' }) : null,
        );
        onPress(b, () => {
          if (locked) return;
          this.actions.selectMode(m);
          this.scroller.scrollTo({ top: 0, behavior: 'smooth' });
        });
        return b;
      }),
    );
  }

  /**
   * Chapters: a horizontal snap strip of glass cards. The selected chapter sits centred at
   * full scale; the others are smaller and desaturated. Locked ones show what they need.
   */
  private renderChapters(): void {
    const rounds = this.save.profile.rounds;
    const reached = chapterFor(rounds);
    const pick = this.save.settings.chapter;
    const active = pick > 0 && pick <= reached ? pick : reached;
    this.chapterNote.textContent = tf('roundsTotal', { n: formatNumber(rounds) });
    let activeEl: HTMLElement | null = null;
    this.chapterStrip.replaceChildren(
      ...CHAPTERS.map((c) => {
        const locked = c.id > reached;
        const isActive = c.id === active;
        const prev = c.rounds;
        const nextC = CHAPTERS[c.id] as (typeof CHAPTERS)[number] | undefined;
        const into = locked ? Math.min(1, rounds / Math.max(1, prev)) : nextC ? Math.min(1, (rounds - prev) / Math.max(1, nextC.rounds - prev)) : 1;
        const bar = progressBar('chapter-bar');
        bar.set(into);
        const card = h(
          'button',
          {
            class: `chapter-card glass${isActive ? ' active' : ''}${locked ? ' locked' : ''}`,
            type: 'button',
            role: 'listitem',
            style: `--ch:${hexCss(c.color)}`,
            'aria-pressed': String(isActive),
            'aria-disabled': locked ? 'true' : undefined,
            'aria-label': `${tf('chapterN', { n: c.id })} · ${tk(`chapter_${c.key}`)}${locked ? ` · ${tf('chapterNeed', { n: c.rounds })}` : ''}`,
          },
          h('span', { class: 'chapter-medal', 'aria-hidden': 'true' }, locked ? icon('lock', 16) : h('b', {}, String(c.id))),
          h('span', { class: 'chapter-kicker' }, tf('chapterN', { n: c.id })),
          h('span', { class: 'chapter-name' }, tk(`chapter_${c.key}`)),
          h('span', { class: 'chapter-desc' }, tk(`chapterDesc_${c.key}`)),
          h(
            'span',
            { class: 'chapter-foot' },
            locked ? tf('chapterNeed', { n: c.rounds }) : isActive ? t('chapterActive') : t('chapterChoose'),
          ),
          bar.el,
        );
        if (isActive) activeEl = card;
        onPress(card, () => {
          if (locked) return;
          this.actions.pickChapter(c.id);
        });
        return card;
      }),
    );
    // Centre the selected chapter without moving the page.
    requestAnimationFrame(() => {
      const el = activeEl as HTMLElement | null;
      if (!el) return;
      const strip = this.chapterStrip;
      const sr = strip.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      if (!sr.width) return;
      strip.scrollLeft += er.left + er.width / 2 - (sr.left + sr.width / 2);
    });
  }

  /** Practice area: one chip per board size (locked sizes show the level that opens them). */
  private renderPractice(): void {
    const p = this.save.settings.practice;
    const level = levelFromXp(this.save.profile.xp).level;
    const chips = GRID_SIZES.map((n) => {
      const need = rewardLevel('grid', String(n));
      const locked = level < need;
      const on = this.mode === 'practice' && p.size === n;
      const mini = h('span', { class: 'size-mini', style: `--n:${n}`, 'aria-hidden': 'true' }, ...Array.from({ length: n * n }, () => h('i')));
      const b = h(
        'button',
        { class: `size-chip${on ? ' on' : ''}${locked ? ' locked' : ''}`, type: 'button', 'aria-pressed': String(on), 'aria-label': `${n}×${n}${locked ? ` · ${tf('unlockAt', { n: need })}` : ''}` },
        mini,
        h('span', { class: 'size-name' }, `${n}×${n}`),
        locked ? h('span', { class: 'size-lock' }, icon('lock', 11), h('span', {}, tf('unlockAt', { n: need }))) : null,
      );
      if (locked) b.disabled = true;
      onPress(b, () => {
        if (locked) return;
        this.actions.practiceSize(n);
        this.scroller.scrollTo({ top: 0, behavior: 'smooth' });
      });
      return b;
    });
    const ms = this.save.modeStats('practice');
    this.practiceEl.replaceChildren(
      h('p', { class: 'practice-lead' }, t('practiceLead')),
      h('div', { class: 'size-row' }, ...chips),
      h('p', { class: 'practice-meta' }, ms.levels ? tf('practiceRounds', { n: formatNumber(ms.levels) }) : t('practiceRewards')),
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

  private renderQuests(): void {
    const rows = this.save.quests.daily.map((q) => {
      const def = questDef(q.id);
      const target = def?.target ?? 1;
      const bar = progressBar();
      bar.set(q.p / target);
      return h(
        'div',
        { class: `quest-row${q.done ? ' done' : ''}` },
        h('span', { class: 'quest-check' }, q.done ? icon('check', 14) : null),
        h('span', { class: 'quest-main' }, h('span', { class: 'quest-name' }, tk(`q_${q.id}`)), bar.el),
        h('span', { class: 'quest-count' }, `${Math.min(q.p, target)}/${target}`),
      );
    });
    this.questList.replaceChildren(...rows);
  }

  private renderBadges(): void {
    const earned = Object.entries(this.save.badges)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    if (earned.length === 0) {
      // Show the nearest goal instead of an empty box.
      const next = BADGES.map((b) => ({ b, p: b.progress(this.save) }))
        .filter((x) => !this.save.badges[x.b.id])
        .sort((a, b) => b.p[0] / b.p[1] - a.p[0] / a.p[1])[0];
      this.badgeRow.replaceChildren(
        h(
          'div',
          { class: 'badge-empty' },
          badgeMedal(next?.b.id ?? 'first_game', false),
          h('span', {}, h('strong', {}, tk(`badge_${next?.b.id ?? 'first_game'}`)), h('small', {}, tk(`badgeDesc_${next?.b.id ?? 'first_game'}`))),
        ),
      );
      return;
    }
    this.badgeRow.replaceChildren(
      ...earned.map(([id]) => h('div', { class: 'badge-chip' }, badgeMedal(id, true), h('span', {}, tk(`badge_${id}`)))),
    );
  }

  private renderPerf(): void {
    const sum = periodSummary(this.save, 7);
    const days = lastDays(this.save, 7);
    const wd = (d: Date): string => d.toLocaleDateString(document.documentElement.lang === 'tr' ? 'tr-TR' : 'en-US', { weekday: 'narrow' });
    const kpi = (label: string, value: string): HTMLElement => h('div', { class: 'kpi' }, h('span', { class: 'value' }, value), h('span', { class: 'label' }, label));
    const kpis = h('div', { class: 'kpis' }, kpi(t('gamesPlayed'), String(sum.games)), kpi(t('accuracy'), formatPercent(sum.accuracy)), kpi(t('avgReaction'), formatMs(sum.avgReactionMs)));
    const any = days.some((d) => d.a.g > 0);
    const chart = any
      ? columnChart(
          days.map((d) => ({ label: wd(d.date), value: d.a.s, tip: `${d.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })} · ${formatNumber(d.a.s)} ${t('score').toLowerCase()} · ${tf('periodGames', { n: d.a.g })}` })),
          t('weeklyPerf'),
          (v) => formatNumber(v),
        )
      : h('p', { class: 'empty-note' }, t('noDataHint'));
    this.perf.replaceChildren(kpis, chart);
  }

  // ----------------------------------------------------------------------------------
  // Living board showcase: each mode previews its own rule on the real grid.
  // ----------------------------------------------------------------------------------

  private demo(): gsap.core.Timeline {
    const m = this.mode;
    // Every mode previews itself on its own board size.
    if (m === 'grow') {
      this.actions.setBoard(this.growDemo);
      this.growDemo = this.growDemo >= 6 ? 2 : this.growDemo + 1;
    } else this.actions.setBoard(m === 'practice' ? this.save.settings.practice.size : m === 'precision' || m === 'ghost' || m === 'deep' || m === 'zen' ? 3 : 4);
    const tiles = this.grid.tiles;
    const cols = this.grid.cols;
    const pick = (n: number): number[] => {
      const all = Array.from({ length: tiles.length }, (_, k) => k);
      for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [all[i], all[j]] = [all[j], all[i]];
      }
      return all.slice(0, n);
    };
    const tl = gsap.timeline({ onComplete: () => this.runShowcase() });
    const flashOne = (k: number, at: number, num: number | null, hold = 0.42): void => {
      tl.add(() => {
        tiles[k].setNumber(num);
        TileAnimations.open(tiles[k], 0.26);
      }, at);
      tl.add(() => TileAnimations.close(tiles[k], 0.3), at + hold);
    };
    if (m === 'visual') {
      const set = pick(5);
      set.forEach((k) => flashOne(k, 0, null, 1.1));
    } else if (m === 'endless') {
      const seq = pick(4);
      let at = 0;
      for (let len = 2; len <= 4; len++) {
        for (let i = 0; i < len; i++) flashOne(seq[i], at + i * 0.5, i + 1, 0.36);
        at += len * 0.5 + 0.6;
      }
    } else if (m === 'reverse') {
      const seq = pick(4);
      seq.forEach((k, i) => flashOne(k, i * 0.55, i + 1));
      [...seq].reverse().forEach((k, i) => flashOne(k, seq.length * 0.55 + 0.7 + i * 0.4, seq.length - i, 0.3));
    } else if (m === 'timed') {
      const seq = pick(4);
      seq.forEach((k, i) => flashOne(k, i * 0.34, i + 1, 0.28));
    } else if (m === 'daily' || m === 'grow') {
      // Centre ripple (Grid Journey: on a board that grows every loop).
      const mid = (cols - 1) / 2;
      for (let k = 0; k < tiles.length; k++) {
        const r = Math.floor(k / cols);
        const c = k % cols;
        const ring = Math.round(Math.max(Math.abs(r - mid), Math.abs(c - mid)) * 2);
        tl.add(() => TileAnimations.shimmer(tiles[k], 0, 0.45, 0.7), ring * 0.16);
      }
      if (m === 'grow') {
        const seq = pick(Math.min(tiles.length - 1, cols));
        seq.forEach((k, i) => flashOne(k, 1.2 + i * 0.5, i + 1));
      }
    } else if (m === 'mirror') {
      // A tile, then its mirror image on the other side of the board.
      const seq = pick(3);
      const mirror = (k: number): number => Math.floor(k / cols) * cols + (cols - 1 - (k % cols));
      seq.forEach((k, i) => flashOne(k, i * 0.55, i + 1));
      seq.forEach((k, i) => flashOne(mirror(k), seq.length * 0.55 + 0.6 + i * 0.45, i + 1, 0.32));
    } else if (m === 'color') {
      const seq = pick(5);
      const cols4 = [0, 1, 0, 2, 0];
      seq.forEach((k, i) =>
        tl.add(() => {
          tiles[k].setNumber(null);
          TileAnimations.open(tiles[k], 0.26);
          tiles[k].tintColor = COLOR_SET[cols4[i]];
          tiles[k].s.tintMix = 1;
          tiles[k].markDirty();
        }, i * 0.5),
      );
      seq.forEach((k, i) => tl.add(() => TileAnimations.close(tiles[k], 0.3), i * 0.5 + 0.42));
      seq.filter((_, i) => cols4[i] === 0).forEach((k, i) => {
        tl.add(() => {
          tiles[k].setNumber(i + 1);
          TileAnimations.open(tiles[k], 0.26);
          tiles[k].tintColor = COLOR_SET[0];
          tiles[k].s.tintMix = 1;
          tiles[k].markDirty();
        }, seq.length * 0.5 + 0.6 + i * 0.4);
        tl.add(() => TileAnimations.close(tiles[k], 0.3), seq.length * 0.5 + 0.9 + i * 0.4);
      });
    } else if (m === 'precision') {
      // Quick, decisive picks: each one lands inside its own short clock.
      const seq = pick(4);
      seq.forEach((k, i) => flashOne(k, i * 0.5, i + 1, 0.34));
      seq.forEach((k, i) => tl.add(() => TileAnimations.tap(tiles[k]), seq.length * 0.5 + 0.5 + i * 0.32));
    } else if (m === 'ghost' || m === 'deep') {
      // Shown once, then only a faint memory of it.
      const seq = pick(4);
      seq.forEach((k, i) => flashOne(k, i * 0.55, i + 1));
      const order = m === 'deep' ? [...seq].reverse() : seq;
      order.forEach((k, i) => tl.add(() => TileAnimations.shimmer(tiles[k], 0, 0.22, 0.6), seq.length * 0.55 + 0.9 + i * 0.5));
    } else if (m === 'zen') {
      // Breathing: the sequence slowly grows and shrinks.
      const seq = pick(4);
      let at = 0;
      for (const len of [2, 3, 4, 3]) {
        for (let i = 0; i < len; i++) flashOne(seq[i], at + i * 0.8, null, 0.62);
        at += len * 0.8 + 0.5;
      }
    } else if (m === 'relax') {
      const seq = pick(4);
      seq.forEach((k, i) => flashOne(k, i * 0.85, i + 1, 0.7));
    } else if (m === 'practice') {
      const p = this.save.settings.practice;
      const seq = pick(Math.min(tiles.length, Math.max(2, p.length)));
      seq.forEach((k, i) => flashOne(k, i * 0.55, i + 1));
    } else {
      const seq = pick(5);
      seq.forEach((k, i) => flashOne(k, i * 0.55, i + 1));
    }
    tl.to({}, { duration: 1.6 });
    return tl;
  }

  private runShowcase(): void {
    if (!this.active) return;
    this.showcase = this.demo();
  }

  private restartShowcase(): void {
    this.showcase?.kill();
    this.grid.resetAll();
    this.startDelay?.kill();
    this.startDelay = gsap.delayedCall(0.3, () => this.runShowcase());
  }

  /** Per-frame camera drift; gives the board a slow, living parallax. */
  update(dt: number): void {
    if (!this.active || this.motionScale <= 0) return;
    this.cameraT += dt;
    const k = this.cameraT;
    const a = this.motionScale;
    this.grid.setCamera(Math.sin(k * 0.45) * 0.55 * a, (Math.sin(k * 0.32 + 1.1) * 0.4 - 0.1) * a);
  }

  enter(): void {
    this.active = true;
    this.render();
    this.restartShowcase();
  }

  leave(): void {
    this.active = false;
    this.showcase?.kill();
    this.showcase = null;
    this.startDelay?.kill();
    this.startDelay = null;
  }
}
