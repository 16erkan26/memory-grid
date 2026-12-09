import { gsap } from 'gsap';
import type { GridManager } from '../../grid/GridManager';
import { GRID_SIZE } from '../../grid/GridManager';
import { TileAnimations } from '../../grid/TileAnimations';
import { dayKey, MODE_ORDER, MODES, type ModeId } from '../../config/modes';
import type { SaveManager } from '../../storage/SaveManager';
import { BADGES, dayStreak, levelFromXp, questDef } from '../../progress/Progression';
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
}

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
  private mode: ModeId = 'classic';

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
        h('section', { class: 'section' }, sectionHead('modes'), this.modeGrid),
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
        const sub =
          m === 'daily'
            ? today?.done
              ? t('todayDone')
              : tf('levelsN', { n: MODES.daily.finalLevel })
            : ms.best
              ? `${t('best')} ${formatNumber(ms.best)}`
              : tk(`modeTag_${m}`);
        const b = h(
          'button',
          { class: `mode-card${m === this.mode ? ' selected' : ''}${m === 'daily' && today?.done ? ' done' : ''}`, type: 'button', 'aria-pressed': String(m === this.mode) },
          h('span', { class: 'mode-icon' }, icon(MODE_ICON[m], 20)),
          h('span', { class: 'mode-name' }, m === 'daily' ? tk('modeShort_daily') : modeName(m)),
          h('span', { class: 'mode-sub' }, sub),
          this.save.run(m) ? h('i', { class: 'mode-resume', 'aria-hidden': 'true' }) : null,
        );
        onPress(b, () => {
          this.actions.selectMode(m);
          this.scroller.scrollTo({ top: 0, behavior: 'smooth' });
        });
        return b;
      }),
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
    const tiles = this.grid.tiles;
    const pick = (n: number): number[] => {
      const all = Array.from({ length: GRID_SIZE }, (_, k) => k);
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
    const m = this.mode;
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
    } else if (m === 'daily') {
      // Centre ripple.
      for (let k = 0; k < GRID_SIZE; k++) {
        const r = Math.floor(k / 4);
        const c = k % 4;
        const ring = Math.round(Math.max(Math.abs(r - 1.5), Math.abs(c - 1.5)) * 2);
        tl.add(() => TileAnimations.shimmer(tiles[k], 0, 0.45, 0.7), ring * 0.16);
      }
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
