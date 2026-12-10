import { DEV_MODE } from './devMode';
import { Container } from 'pixi.js';
import { gsap } from 'gsap';
import { AssetManager } from './AssetManager';
import { GameLoop } from './GameLoop';
import { Renderer } from './Renderer';
import { GridManager, type Rect } from '../grid/GridManager';
import { FX_COLORS, MOTION, TileAnimations } from '../grid/TileAnimations';
import { TILE_LOOK } from '../grid/Tile';
import { Lighting } from '../effects/Lighting';
import { Particles } from '../effects/Particles';
import { GameController } from '../game/GameController';
import { Phase, type RunSummary, type SavedRun, type Session } from '../game/GameState';
import { AudioManager } from '../audio/AudioManager';
import { Haptics } from '../audio/Haptics';
import { SaveManager, type Settings } from '../storage/SaveManager';
import { applyThemeCss, THEMES } from '../config/themes';
import { levelConfig, MODES, type LevelConfig, type ModeId, type PracticeConfig } from '../config/modes';
import { afterRun, levelFromXp, startup, type ProgressEvent } from '../progress/Progression';
import { PracticeSheet } from '../ui/PracticeSheet';
import { AppShell, type TabId } from '../ui/AppShell';
import { HomePage } from '../ui/pages/HomePage';
import { ModesPage } from '../ui/pages/ModesPage';
import { StatsPage } from '../ui/pages/StatsPage';
import { QuestsPage } from '../ui/pages/QuestsPage';
import { ProfilePage } from '../ui/pages/ProfilePage';
import { GameHUD } from '../ui/GameHUD';
import { ResultScreen } from '../ui/ResultScreen';
import { SettingsPanel, type DevInfo } from '../ui/Settings';
import { ModeSheet } from '../ui/ModeSheet';
import { InboxSheet } from '../ui/InboxSheet';
import { Toasts } from '../ui/Toasts';
import { DevOverlay } from '../ui/DevOverlay';
import { Sheet } from '../ui/Sheet';
import { h, icon, onPress } from '../ui/dom';
import { applyI18n, setLang, t, tf, tk } from '../ui/i18n';
import { SETTLE, SPRING } from '../ui/motion';

type ScreenId = 'menu' | 'game' | 'result';

/** Redraw interval while the scene is static (≈30 Hz). */
const IDLE_RENDER_MS = 33;

const INTENSITY_SCALE = { high: 1.35, normal: 1, low: 0.45 } as const;

/**
 * Root object. Owns every subsystem and the screen flow:
 * dashboard (4 tabs) ⇄ game → result → (game | dashboard), plus pause, tab visibility,
 * theming, personalisation and auto quality.
 */
export class Game {
  readonly renderer = new Renderer();
  readonly loop = new GameLoop();
  readonly assets = new AssetManager();
  readonly save = new SaveManager();
  readonly audio = new AudioManager(this.save.settings.sound);
  readonly haptics = new Haptics(this.save.settings.haptics, (k) => this.audio.thump(k));
  grid!: GridManager;
  lighting!: Lighting;
  particles!: Particles;
  controller!: GameController;
  shell!: AppShell;
  home!: HomePage;
  modesPage!: ModesPage;
  statsPage!: StatsPage;
  questsPage!: QuestsPage;
  profilePage!: ProfilePage;
  hud!: GameHUD;
  result!: ResultScreen;
  settings!: SettingsPanel;
  modeSheet!: ModeSheet;
  practiceSheet!: PracticeSheet;
  inbox!: InboxSheet;
  toasts!: Toasts;
  pause!: Sheet;
  devOverlay!: DevOverlay;
  screen: ScreenId = 'menu';
  mode: ModeId = 'classic';

  private host!: HTMLElement;
  private finishBtn!: HTMLButtonElement;
  private layoutQueued = false;
  private readonly camera = { x: 0, y: 0 };
  private cameraTween: gsap.core.Animation | null = null;
  private lowFpsSeconds = 0;
  private perfTimer = 0;
  private transitionUntil = 0;
  private lastRender = 0;
  private idleFrames = 0;
  /** Restart the frame loop after it went to sleep on a static screen. */
  private readonly wake = (): void => {
    this.idleFrames = 0;
    this.forceRenderFrames = Math.max(this.forceRenderFrames, 1);
    if (!this.loop.isRunning && !document.hidden) {
      this.loop.perf.reset();
      this.loop.start();
    }
  };
  private forceRenderFrames = 2;
  /** Effect multiplier from animation intensity, reduced motion and device performance. */
  private fx = 1;

  private get transition(): number {
    return this.save.settings.reduceMotion ? 0.35 : 0.75;
  }

  /** Dev diagnostics: how long start-up and the last game launch took. */
  initMs = 0;
  playMs = 0;

  async start(host: HTMLElement, ui: HTMLElement): Promise<void> {
    const t0 = performance.now();
    this.host = host;
    const st = this.save.settings;
    setLang(st.lang);
    applyThemeCss(THEMES[st.theme]);
    startup(this.save);
    this.mode = st.mode;
    await this.renderer.init(host, st.quality);

    // --- Scene -------------------------------------------------------------------
    const world = new Container();
    this.renderer.app.stage.addChild(world);
    this.lighting = new Lighting(world);
    this.grid = new GridManager(this.assets);
    world.addChild(this.grid.root);
    this.particles = new Particles(this.assets.getParticleTexture());
    world.addChild(this.particles.root);
    this.applyLook(false);

    // --- Rules -------------------------------------------------------------------
    this.controller = new GameController(this.grid, this.controllerHooks(), () => this.loop.time);
    this.controller.slowReplay = st.slowReplay;
    this.controller.assist = st.assist;
    this.grid.onTileTap = (i) => this.onTileTap(i);
    this.grid.onInputChange = (on) => this.hud?.setInputEnabled(on);

    // --- UI ----------------------------------------------------------------------
    this.home = new HomePage(this.save, {
      play: (m) => this.play(m),
      continueRun: (m) => this.continueRun(m),
      selectMode: (m) => this.selectMode(m),
      openModeInfo: (m) => this.openModeInfo(m),
      openSettings: () => this.openSettings(),
      openInbox: () => {
        this.audio.uiTap();
        this.inbox.open();
      },
      goTab: (tab) => this.shell.go(tab),
    });
    this.home.setMode(this.mode);
    this.modesPage = new ModesPage(this.save, () => this.mode, {
      open: (m) => this.openModeInfo(m),
      practiceSize: (n) => {
        const p = this.save.settings.practice;
        this.applySettings({ practice: { ...p, size: n as PracticeConfig['size'] } });
        this.selectMode('practice');
        this.modesPage.render();
        this.home.render();
      },
      openPractice: () => {
        this.audio.uiTap();
        this.practiceSheet.open();
      },
    });
    this.statsPage = new StatsPage(this.save, (size) => {
      // "Practise these tiles": practice on that board with weak-tile focus on.
      this.applySettings({ practice: { ...this.save.settings.practice, size: size as PracticeConfig['size'], focus: true } });
      this.selectMode('practice');
      this.shell.go('home');
      this.practiceSheet.open();
    });
    this.questsPage = new QuestsPage(this.save);
    this.profilePage = new ProfilePage(this.save);
    this.shell = new AppShell({ home: this.home, modes: this.modesPage, stats: this.statsPage, quests: this.questsPage, profile: this.profilePage });
    this.shell.onChange = (tab, prev) => this.onTab(tab, prev);
    // The tab bar stays usable above an open menu sheet: a tab press closes the sheet.
    this.shell.tabbar.addEventListener(
      'click',
      () => {
        for (const sh of [this.settings.sheet, this.modeSheet.sheet, this.practiceSheet.sheet, this.inbox.sheet]) sh.hide();
      },
      { capture: true },
    );
    this.hud = new GameHUD(() => this.openPause());
    this.hud.onTile = (i) => this.onTileTap(i);
    this.hud.setBoard(this.grid.cols);
    this.result = new ResultScreen(
      () => this.replay(),
      () => this.toMenu(),
    );
    this.settings = new SettingsPanel({
      change: (patch) => this.applySettings(patch),
      resetStats: () => {
        this.save.resetStats();
        startup(this.save);
        this.refreshPages();
        this.settings.sync(this.save.settings);
      },
      devInfo: () => this.devInfo(),
      playerLevel: () => levelFromXp(this.save.profile.xp).level,
      autoReduced: () => this.autoReduced,
      hapticsSupported: this.haptics.isSupported,
      storageAvailable: this.save.storageAvailable,
    });
    this.modeSheet = new ModeSheet(this.save, (m) => {
      this.selectMode(m);
      if (this.save.run(m)) this.continueRun(m);
      else this.play(m);
    });
    this.practiceSheet = new PracticeSheet(this.save, {
      change: (p) => {
        this.applySettings({ practice: p });
        if (this.screen === 'menu') {
          this.home.render();
          if (this.shell.current === 'modes') this.modesPage.render();
        }
      },
      start: () => {
        this.selectMode('practice');
        this.play('practice');
      },
    });
    this.inbox = new InboxSheet(this.save);
    this.inbox.sheet.onClose = () => this.home.render();
    this.toasts = new Toasts();
    this.pause = this.buildPauseSheet();
    this.devOverlay = new DevOverlay(this.loop.perf, () => {
      const r = this.renderer;
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return (
        `${r.backendName} · ${Math.round(r.width * r.resolution)}×${Math.round(r.height * r.resolution)}\n` +
        `init ${this.initMs.toFixed(0)} ms · play() ${this.playMs.toFixed(1)} ms` +
        (mem ? `\nheap ${(mem.usedJSHeapSize / 1048576).toFixed(1)} MB` : '')
      );
    });

    ui.append(
      this.shell.el,
      this.hud.el,
      this.result.el,
      this.modeSheet.sheet.el,
      this.practiceSheet.sheet.el,
      this.inbox.sheet.el,
      this.settings.sheet.el,
      this.pause.el,
      this.toasts.el,
      this.devOverlay.el,
    );
    applyI18n(document);
    this.devOverlay.setVisible(st.showFps && DEV_MODE);
    this.applyMotion();
    this.audio.setPack(st.soundPack);
    this.audio.setVolume(st.volume);
    this.hud.assist = st.assist;
    this.applyQuality();
    document.documentElement.classList.toggle('text-large', st.textSize === 'large');

    // --- Layout & lifecycle --------------------------------------------------------
    this.installLifecycle();
    this.installKeyboard();
    Sheet.onToggle = (open) => {
      this.audio.whoosh(open);
      this.sheetHistory(open);
    };
    this.layout();

    this.loop.add((dt, time) => this.frame(dt, time));
    this.loop.start();
    // Input only restarts the loop; it does not force a redraw (a touch on a menu changes
    // nothing on the canvas, and a full-screen redraw would cost the first frame of a swipe).
    const wakeInput = (): void => {
      this.idleFrames = 0;
      if (!this.loop.isRunning && !document.hidden) {
        this.loop.perf.reset();
        this.loop.start();
      }
    };
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) document.addEventListener(ev, wakeInput, { capture: true, passive: true });

    this.shell.show();
    this.setGridVisible(false);
    this.menuLight();
    this.home.enter();
    this.grid.setInput(false);
    this.lighting.setEnergy(1);
    this.updateTabDots();
    this.initMs = performance.now() - t0;
  }

  // ----------------------------------------------------------------------------------
  // Frame
  // ----------------------------------------------------------------------------------

  private frame(dt: number, time: number): void {
    const inGame = this.screen !== 'menu';
    if (inGame) this.grid.setCamera(this.camera.x, this.camera.y);
    // Static screens: nothing moves and the board is hidden, so only redraw when asked to.
    if (!inGame && !this.particles.activeCount && this.forceRenderFrames <= 0 && !this.lighting.isAnimating) {
      // Nothing to draw. After half a second of this (and no GSAP work pending) the loop
      // sleeps entirely: no requestAnimationFrame at all until the player touches something.
      if (++this.idleFrames > 30 && gsap.globalTimeline.getChildren(true, true, true).length === 0) this.loop.stop();
      return;
    }
    this.idleFrames = 0;
    this.lighting.update(time);
    const gridChanged = this.grid.update();
    const particles = this.particles.activeCount > 0;
    this.particles.update(dt);

    // Timed mode countdown.
    if (this.screen === 'game') {
      const left = this.controller.timeLeft;
      const limit = this.controller.levelCfg.timeLimit;
      if (this.hud.setTimer(left, left === null || !limit ? 1 : left / limit)) this.audio.clockTick();
    }

    // Render-on-demand: when only the slow ambient drift changes, redraw at ~30 Hz.
    const now = performance.now();
    const active = gridChanged || particles || this.lighting.isAnimating || this.forceRenderFrames > 0;
    if (this.forceRenderFrames > 0) this.forceRenderFrames--;
    if (active || now - this.lastRender >= IDLE_RENDER_MS) {
      this.lastRender = now;
      this.renderer.render();
      this.loop.perf.countRender(now);
    }
    this.autoQuality();
  }

  /**
   * Auto quality: if frames are consistently missed (well below the measured refresh rate
   * for 3 s), lower the render resolution a step and reduce effects. Never mid-transition.
   */
  private autoQuality(): void {
    const now = performance.now();
    if (now - this.perfTimer < 1000) return;
    this.perfTimer = now;
    if (this.renderer.getQuality() !== 'auto' || now < this.transitionUntil) {
      this.lowFpsSeconds = 0;
      return;
    }
    const p = this.loop.perf;
    const struggling = p.averageFps < p.refreshHz * 0.8;
    this.lowFpsSeconds = struggling ? this.lowFpsSeconds + 1 : 0;
    if (this.lowFpsSeconds >= 3) {
      this.lowFpsSeconds = 0;
      if (this.renderer.degrade()) {
        this.applyMotion();
        this.layout();
        p.reset();
      }
    }
  }

  get autoReduced(): boolean {
    return this.renderer.isDegraded || this.renderer.getQuality() === 'low';
  }

  // ----------------------------------------------------------------------------------
  // Look & motion
  // ----------------------------------------------------------------------------------

  /** Push theme + personalisation into the PixiJS scene (tiles, shader, particles). */
  private applyLook(rebuild = true): void {
    const st = this.save.settings;
    const th = THEMES[st.theme];
    TILE_LOOK.active = th.tile.active;
    TILE_LOOK.number = th.tile.number;
    TILE_LOOK.setSides(th.tile.sideDark, th.tile.sideLight);
    const effect = st.effect;
    TILE_LOOK.haloGain = effect === 'minimal' ? 0 : th.dark ? 1 : 0.6;
    TILE_LOOK.coreGain = effect === 'minimal' ? 0.4 : 1;
    TILE_LOOK.rimGain = effect === 'minimal' ? 0.7 : 1;
    FX_COLORS.success = th.success;
    FX_COLORS.error = th.error;
    this.assets.setTileStyle({
      key: `${th.id}/${st.finish}`,
      face: th.tile.face,
      border: th.tile.border,
      shadow: th.tile.shadow,
      sheen: th.tile.sheen,
      frost: th.tile.frost,
      finish: st.finish,
    });
    this.lighting.setScene(th.scene);
    this.renderer.setBackground(parseInt(th.css.bg.slice(1), 16));
    for (const tile of this.grid.tiles) tile.restyle();
    if (rebuild) this.layout();
  }

  private applyMotion(): void {
    const st = this.save.settings;
    const reduced = st.reduceMotion;
    this.fx = INTENSITY_SCALE[st.intensity] * (this.autoReduced ? 0.5 : 1) * (reduced ? 0.6 : 1);
    MOTION.shake = reduced ? 0 : 1;
    if (reduced) this.grid.setCamera(0, 0);
    this.lighting.flashGain = reduced ? 0.5 : st.intensity === 'high' ? 1.15 : st.intensity === 'low' ? 0.6 : 1;
    document.documentElement.classList.toggle('reduce-motion', reduced);
  }

  private particleCount(base: number): number {
    return Math.round(base * this.fx);
  }

  // ----------------------------------------------------------------------------------
  // Layout
  // ----------------------------------------------------------------------------------

  private slotRect(el: HTMLElement): Rect {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }

  private queueLayout = (): void => {
    if (this.layoutQueued) return;
    this.layoutQueued = true;
    requestAnimationFrame(() => {
      this.layoutQueued = false;
      this.layout();
    });
  };

  layout(): void {
    const w = this.host.clientWidth;
    const hgt = this.host.clientHeight;
    this.renderer.resize(w, hgt);
    this.lighting.resize(w, hgt);
    const game = this.slotRect(this.hud.slot);
    const box = Math.max(Math.min(game.w, game.h), 120);
    this.grid.build(GridManager.cellFor(box, this.grid.cols), this.renderer.resolution);
    this.grid.place(game);
    if (this.screen === 'menu') this.menuLight();
    else this.focusLight(game, true);
    this.forceRenderFrames = 2;
  }

  /** Switch the real board to `n` tiles per side (rebuilds the tile layout instantly). */
  private setBoardSize(n: number): void {
    if (!this.grid.setSize(n)) return;
    this.audio.boardTiles = n * n;
    this.hud.setBoard(n);
    this.layout();
    // A short ripple so the new board reads as "grown", not as a glitch.
    if (!this.save.settings.reduceMotion) {
      const mid = (n - 1) / 2;
      this.grid.tiles.forEach((tile, k) => {
        const ring = Math.max(Math.abs(Math.floor(k / n) - mid), Math.abs((k % n) - mid));
        gsap.delayedCall(ring * 0.07, () => TileAnimations.shimmer(tile, 0, 0.3, 0.45));
      });
    }
  }

  /** Menu screens: a soft glow from the top-right corner, like the reference artwork. */
  private menuLight(): void {
    const w = this.host.clientWidth;
    this.lighting.setFocus(w * 0.82, this.host.clientHeight * 0.12, w * 0.85, true);
  }

  private focusLight(r: Rect, instant = false): void {
    this.lighting.setFocus(r.x + r.w / 2, r.y + r.h / 2, Math.min(r.w, r.h) * 0.85, instant);
  }

  private moveGridTo(slot: HTMLElement, instant = false): void {
    const r = this.slotRect(slot);
    if (instant) {
      this.grid.place(r);
      this.focusLight(r, true);
      this.forceRenderFrames = 2;
      return;
    }
    this.grid.place(r, this.transition);
    this.focusLight(r);
    this.transitionUntil = performance.now() + this.transition * 1000 + 500;
  }

  /** The board exists only in play: shown at once (no slide, no fade-in), hidden on every tab. */
  private setGridVisible(on: boolean): void {
    gsap.killTweensOf(this.grid.root, 'alpha');
    this.grid.root.alpha = 1;
    this.grid.root.visible = on;
    this.forceRenderFrames = 2;
  }

  private onTab(tab: TabId, prev: TabId): void {
    this.wake();
    this.audio.uiTap();
    if (tab === 'home') this.home.enter();
    this.lighting.setEnergy(tab === 'home' ? 1 : 0.6);
    this.forceRenderFrames = 2;
    void prev;
  }

  // ----------------------------------------------------------------------------------
  // Flow
  // ----------------------------------------------------------------------------------

  private openModeInfo(m: ModeId): void {
    this.audio.uiTap();
    if (m === 'practice') this.practiceSheet.open();
    else this.modeSheet.open(m);
  }

  private selectMode(m: ModeId): void {
    if (m === this.mode) return;
    this.audio.uiTap();
    this.haptics.tap();
    this.mode = m;
    this.save.updateSettings({ mode: m });
    this.home.setMode(m);
  }

  private continueRun(m: ModeId): void {
    const run = this.save.run(m);
    if (!run) return this.play(m);
    this.play(m, { ...run });
  }

  private play(m: ModeId, resume: SavedRun | null = null): void {
    if (this.screen !== 'menu') return;
    this.wake();
    const t0 = performance.now();
    if (this.mode !== m) {
      this.mode = m;
      this.save.updateSettings({ mode: m });
      this.home.setMode(m);
    }
    if (!resume) this.save.clearRun(m);
    this.audio.uiTap();
    this.haptics.tap();
    for (const s of [this.settings.sheet, this.modeSheet.sheet, this.inbox.sheet]) s.hide();
    if (this.shell.current !== 'home') this.shell.go('home');
    this.shell.hide();
    this.setGridVisible(true);
    this.grid.resetAll();
    this.screen = 'game';
    this.controller.practice = { ...this.save.settings.practice };
    this.controller.zen.length = 3;
    this.hud.practiceOrder = this.save.settings.practice.order;
    this.setBoardSize(levelConfig(m, resume?.level ?? 1, this.controller.practice, this.controller.zen).size);
    this.hud.reset(m, MODES[m].lives, this.save.modeStats(m).best);
    this.pushGameHistory();
    if (resume) {
      this.hud.setLevel(resume.level);
      this.hud.setLives(resume.lives);
      this.hud.setScoreInstant(resume.score);
      this.hud.setStreak(resume.streak);
    }
    this.hud.enter();
    this.cameraTween?.kill();
    this.camera.x = 0;
    this.camera.y = 0;
    this.moveGridTo(this.hud.slot, true);
    this.lighting.setEnergy(0.55);
    this.lighting.setStreak(0);
    this.audio.gameStart();
    this.ambient(true);
    this.controller.start(m, 0.5, resume);
    this.playMs = performance.now() - t0;
  }

  private replay(): void {
    if (this.screen !== 'result') return;
    this.audio.uiTap();
    this.result.hide();
    this.screen = 'game';
    this.setBoardSize(levelConfig(this.mode, 1, this.controller.practice, { length: 3 }).size);
    this.hud.reset(this.mode, MODES[this.mode].lives, this.save.modeStats(this.mode).best);
    this.particles.clear();
    this.lighting.setStreak(0);
    this.audio.gameStart();
    this.ambient(true);
    this.controller.start(this.mode, 0.6);
  }

  private restart(): void {
    if (this.screen !== 'game') return;
    this.loop.setClockPaused(false);
    this.pause.hide();
    this.save.clearRun(this.mode);
    this.particles.clear();
    this.controller.abort();
    this.setBoardSize(levelConfig(this.mode, 1, this.controller.practice, { length: 3 }).size);
    this.hud.reset(this.mode, MODES[this.mode].lives, this.save.modeStats(this.mode).best);
    this.lighting.setStreak(0);
    this.audio.gameStart();
    this.controller.start(this.mode, 0.5);
  }

  private toMenu(): void {
    this.wake();
    this.audio.uiTap();
    this.loop.setClockPaused(false);
    this.pause.hide();
    this.result.hide();
    this.controller.abort();
    this.particles.clear();
    this.hud.leave();
    this.hud.setTimer(null, 1);
    this.ambient(false);
    this.lighting.setStreak(0);
    this.screen = 'menu';
    this.setBoardSize(this.mode === 'practice' ? this.save.settings.practice.size : 4);
    this.shell.show();
    this.setGridVisible(false);
    this.menuLight();
    this.home.enter();
    this.grid.setInput(false);
    this.lighting.setEnergy(1);
    this.updateTabDots();
  }

  /** Practice focus: miss rate of every tile (only tiles with enough data count). */
  private tileWeights(size: number): number[] | undefined {
    const st = this.save.tileStats(size);
    if (!st) return undefined;
    const w = st.shown.map((n, k) => (n >= 3 ? st.missed[k] / n : 0));
    return w.some((v) => v > 0) ? w : undefined;
  }

  /**
   * Android back button / browser back: during a game it pauses instead of leaving the
   * page; on the result screen it returns to the menu.
   */
  /**
   * Android back button on menus: an open sheet gets its own history entry, so Back closes
   * the sheet instead of leaving the app. A sheet closed from the UI drops that entry again.
   */
  private sheetHistory(open: boolean): void {
    if (this.screen !== 'menu') return;
    const menuSheets = [this.settings.sheet, this.modeSheet.sheet, this.practiceSheet.sheet, this.inbox.sheet];
    try {
      if (open) {
        if (history.state?.mg !== 'sheet') history.pushState({ mg: 'sheet' }, '');
        return;
      }
      // Wait a tick: the close may be part of starting a game (which pushes its own entry)
      // or of switching to another sheet.
      window.setTimeout(() => {
        if (this.screen === 'menu' && history.state?.mg === 'sheet' && !menuSheets.some((sh) => sh.isOpen)) history.back();
      }, 0);
    } catch {
      /* history unavailable (file://) */
    }
  }

  private pushGameHistory(): void {
    try {
      if (history.state?.mg !== 'game') history.pushState({ mg: 'game' }, '');
    } catch {
      /* history unavailable (file://) */
    }
  }

  private onBack = (): void => {
    if (this.screen === 'game') {
      if (this.pause.isOpen) this.pause.hide();
      else this.openPause();
      this.pushGameHistory();
    } else if (this.screen === 'result') this.toMenu();
    else {
      for (const s of [this.settings.sheet, this.modeSheet.sheet, this.practiceSheet.sheet, this.inbox.sheet]) s.hide();
    }
  };

  /**
   * Full keyboard play: Tab moves through the UI; arrows step onto the board and move
   * between tiles (Enter / Space pick); Esc pauses, resumes, or goes back.
   */
  private installKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'Escape') {
        if (this.screen === 'game') {
          e.preventDefault();
          if (this.pause.isOpen) this.pause.hide();
          else this.openPause();
        } else if (this.screen === 'result') {
          e.preventDefault();
          this.toMenu();
        }
        return;
      }
      if (this.screen === 'game' && !this.pause.isOpen && e.key.startsWith('Arrow') && this.hud.focusBoard()) e.preventDefault();
    });
  }

  private onTileTap(i: number): void {
    if (this.screen === 'game') this.controller.handleTap(i);
  }

  private buildPauseSheet(): Sheet {
    const sheet = new Sheet('paused');
    const resume = h('button', { class: 'btn btn-primary', type: 'button' }, icon('play', 20), h('span', { 'data-i18n': 'resume' }));
    const restart = h('button', { class: 'btn btn-secondary', type: 'button' }, icon('replay', 20), h('span', { 'data-i18n': 'restart' }));
    const menu = h('button', { class: 'btn btn-secondary', type: 'button' }, icon('home', 20), h('span', { 'data-i18n': 'mainMenu' }));
    this.finishBtn = h('button', { class: 'btn btn-secondary', type: 'button', hidden: true }, icon('check', 20), h('span', { 'data-i18n': 'finishSave' }));
    sheet.body.append(h('div', { class: 'pause-actions' }, resume, this.finishBtn, restart, menu));
    onPress(this.finishBtn, () => {
      sheet.onClose = null;
      sheet.hide();
      this.loop.setClockPaused(false);
      this.audio.resume();
      sheet.onClose = () => {
        this.loop.setClockPaused(false);
        this.audio.resume();
      };
      this.controller.endRun();
    });
    onPress(resume, () => sheet.hide());
    onPress(restart, () => this.restart());
    onPress(menu, () => this.toMenu());
    sheet.onClose = () => {
      this.loop.setClockPaused(false);
      this.audio.resume();
    };
    return sheet;
  }

  private openPause(): void {
    if (this.screen !== 'game' || this.pause.isOpen) return;
    this.audio.uiTap();
    this.loop.setClockPaused(true);
    // Unlimited modes end only when the player says so: offer "finish and save".
    this.finishBtn.hidden = !this.controller.unlimited || this.controller.session.correct + this.controller.session.wrong === 0;
    this.pause.show();
  }

  private openSettings(): void {
    this.audio.uiTap();
    this.settings.sync(this.save.settings);
    this.settings.open();
  }

  private refreshPages(): void {
    this.home.render();
    const page = this.shell.page(this.shell.current);
    if (page !== this.home) page.render();
    this.updateTabDots();
  }

  private updateTabDots(): void {
    this.shell.setDot('quests', this.save.inbox.some((i) => !i.seen && i.k === 'quest'));
    this.shell.setDot('profile', this.save.inbox.some((i) => !i.seen && (i.k === 'badge' || i.k === 'level')));
  }

  // ----------------------------------------------------------------------------------
  // Controller → presentation
  // ----------------------------------------------------------------------------------

  private controllerHooks() {
    return {
      onPhase: (p: Phase) => {
        switch (p) {
          case Phase.Intro:
            this.hud.setStatus('getReady');
            break;
          case Phase.Input: {
            this.hud.setStatus('yourTurn');
            const c = this.controller.targetColor;
            if (c !== null) this.hud.setColorTarget(c);
            break;
          }
          case Phase.Showing:
            this.hud.setStatus('watch');
            this.hud.setColorTarget(null);
            break;
          case Phase.LevelComplete:
            this.hud.setStatus('perfect', 'good');
            this.hud.setTimer(null, 1);
            break;
          case Phase.Failed:
            this.hud.setStatus('missed', 'bad');
            this.hud.setTimer(null, 1);
            break;
          default:
            break;
        }
      },
      onRoundStart: (cfg: LevelConfig, s: Session, seq: readonly number[], replay: boolean) => {
        this.hud.setLevel(s.level);
        this.hud.setLives(s.lives);
        this.hud.setDots(s.sequenceLength, 0);
        if (!replay) this.save.noteTiles(cfg.size, seq);
      },
      onBoardSize: (size: number) => this.setBoardSize(size),
      tileWeights: (size: number) => this.tileWeights(size),
      onRetry: (s: Session) => {
        this.hud.setStatus(s.lives === 1 && s.maxLives > 1 ? 'lastLife' : 'tryAgain', s.lives === 1 ? 'bad' : 'neutral');
        this.hud.setDots(s.sequenceLength, 0);
      },
      onCheckpoint: (run: SavedRun) => this.save.saveRun(run),
      onShowTile: (tile: number, step: number) => {
        this.audio.tileOpen(tile);
        this.hud.announce(`${step + 1}. ${this.hud.tileName(tile)}`);
        if (this.save.settings.effect === 'pulse' && this.fx > 0.3) {
          const p = this.grid.tileScreenPos(tile);
          const half = (this.grid.cell / 2) * this.grid.screenScale;
          this.particles.outline(p.x, p.y, half, TILE_LOOK.active, this.particleCount(14), 26);
        }
      },
      onHideTile: (tile: number) => this.audio.tileClose(tile),
      onCorrect: (tile: number, pts: number, s: Session) => {
        this.audio.correct(tile, s.streak);
        this.haptics.correct();
        const p = this.grid.tileScreenPos(tile);
        const sc = this.grid.screenScale;
        const n = this.particleCount(12);
        if (n >= 2) this.particles.burst(p.x, p.y, FX_COLORS.success, n, 150 * sc + 40, 7 * Math.max(0.6, sc));
        this.hud.setScore(s.score, pts);
        this.hud.setDots(s.sequenceLength, s.progress);
        this.hud.setStreak(s.streak);
        this.lighting.setStreak(Math.min(1, s.streak / 20));
      },
      onWrong: (_tile: number, expected: number, s: Session, timeout: boolean) => {
        this.hud.setLives(s.lives, true);
        if (expected >= 0) this.save.noteTiles(this.controller.boardSize, [], expected);
        if (timeout) this.hud.setStatus('timeUp', 'bad');
        this.audio.wrong();
        this.haptics.wrong();
        this.lighting.flash(FX_COLORS.error, 1, 1.1);
        this.lighting.setStreak(0);
        this.hud.aberration();
        this.hud.setDots(s.sequenceLength, s.progress, s.progress);
        this.hud.setStreak(s.streak);
      },
      onLevelComplete: (bonus: number, s: Session) => {
        gsap.delayedCall(0.12, () => this.audio.levelUp(s.level));
        this.haptics.levelUp();
        this.lighting.flash(FX_COLORS.success, 0.85, 1.2);
        const c = this.grid.root.position;
        const half = (this.grid.extent / 2) * this.grid.screenScale;
        const n = this.particleCount(40);
        if (n >= 4) this.particles.outline(c.x, c.y, half, this.chapterColor, n, 70);
        this.hud.setScore(s.score, bonus);
        this.hud.bloom();
        this.tiltBoard();
      },
      onGameOver: (run: RunSummary) => this.gameOver(run),
    };
  }

  private gameOver(run: RunSummary): void {
    const day = run.mode === 'daily' ? this.controller.challengeDay : undefined;
    const xpBefore = this.save.profile.xp;
    const rec = this.save.recordRun(run, day);
    let dailyDone = false;
    if (run.mode === 'daily' && day) dailyDone = this.save.recordDaily(day, run.score, run.win).firstCompletion;
    const newRecord = rec.newBestScore && rec.previousBest > 0 && !MODES[run.mode].casual;
    const prog = afterRun(this.save, run, newRecord, dailyDone, day ?? this.controller.challengeDay);
    this.screen = 'result';
    this.ambient(false);
    this.lighting.setStreak(0);
    this.result.show(run, rec, this.save.modeStats(run.mode), prog, xpBefore);
    this.celebrate(prog.events);
  }

  // ----------------------------------------------------------------------------------
  // Chapters, ambient, feel
  // ----------------------------------------------------------------------------------

  /** Accent colour of the board effects (the brand mint). */
  get chapterColor(): number {
    return 0x55f2c2;
  }

  /** Graphics quality drives CSS effects too: blur / grain / shadows scale with it. */
  private applyQuality(): void {
    const q = this.save.settings.quality;
    const cls = document.documentElement.classList;
    for (const k of ['auto', 'high', 'balanced', 'low']) cls.toggle(`q-${k}`, k === q);
    this.forceRenderFrames = 2;
  }

  /** Ambient drone while playing (off with sound, the setting, or reduced motion). */
  private ambient(on: boolean): void {
    const st = this.save.settings;
    this.audio.setAmbient(on && st.music && !st.reduceMotion, 1);
  }

  /** Level complete: the board tilts up a few degrees and settles back. */
  private tiltBoard(): void {
    if (this.save.settings.reduceMotion) return;
    this.cameraTween?.kill();
    this.cameraTween = gsap
      .timeline()
      .to(this.camera, { y: 0.32, duration: 0.32, ease: SETTLE })
      .to(this.camera, { y: 0, duration: 0.6, ease: SPRING }, 0.5);
  }

  /** Toasts, a reward sound and a haptic for badges, quests, level-ups and unlocks. */
  private celebrate(events: ProgressEvent[]): void {
    let delay = 900;
    let any = false;
    for (const e of events) {
      if (e.k === 'quest') this.toasts.show('target', t('questCompleted'), `${tk(`q_${e.id}`)} · +${e.xp} XP`, 'accent', delay);
      else if (e.k === 'badge') this.toasts.show('trophy', t('badgeUnlocked'), `${tk(`badge_${e.id}`)} · +${e.xp} XP`, 'gold', delay);
      else if (e.k === 'level') this.toasts.show('star', t('levelReached'), tf('levelUpTo', { n: e.level }), 'gold', delay);
      else continue;
      any = true;
      delay += 650;
    }
    if (any) {
      gsap.delayedCall(0.9, () => {
        this.audio.reward();
        this.haptics.levelUp();
      });
    }
  }

  // ----------------------------------------------------------------------------------
  // Settings
  // ----------------------------------------------------------------------------------

  private applySettings(patch: Partial<Settings>): void {
    this.wake();
    this.save.updateSettings(patch);
    if (patch.sound !== undefined) {
      this.audio.setEnabled(patch.sound);
      if (patch.sound) this.audio.uiTap();
    }
    if (patch.soundPack !== undefined) {
      this.audio.setPack(patch.soundPack);
      this.audio.correct(7);
    }
    if (patch.haptics !== undefined) {
      this.haptics.enabled = patch.haptics;
      this.haptics.tap();
    }
    if (patch.quality !== undefined) {
      this.renderer.setQuality(patch.quality);
      this.applyQuality();
      this.loop.perf.reset();
      this.applyMotion();
      this.layout();
    }
    if (patch.theme !== undefined) applyThemeCss(THEMES[patch.theme]);
    if (patch.theme !== undefined || patch.finish !== undefined || patch.effect !== undefined) {
      this.applyLook();
      if (this.screen === 'menu') this.home.render();
    }
    if (patch.intensity !== undefined || patch.reduceMotion !== undefined) this.applyMotion();
    if (patch.showFps !== undefined) this.devOverlay.setVisible(patch.showFps && DEV_MODE);
    if (patch.slowReplay !== undefined) this.controller.slowReplay = patch.slowReplay;
    if (patch.volume !== undefined) this.audio.setVolume(patch.volume);
    if (patch.music !== undefined || patch.reduceMotion !== undefined || patch.sound !== undefined) this.ambient(this.screen === 'game');
    if (patch.assist !== undefined) {
      this.controller.assist = patch.assist;
      this.hud.assist = patch.assist;
    }
    if (patch.textSize !== undefined) {
      document.documentElement.classList.toggle('text-large', patch.textSize === 'large');
      this.queueLayout();
    }
    if (patch.lang !== undefined) {
      setLang(patch.lang);
      applyI18n(document);
      this.hud.refreshLang();
      this.refreshPages();
      this.modeSheet.render();
      if (this.practiceSheet.sheet.isOpen) this.practiceSheet.render();
    }
    this.settings.sync(this.save.settings);
  }

  private devInfo(): DevInfo {
    const p = this.loop.perf;
    const r = this.renderer;
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return {
      instantFps: p.instantFps,
      averageFps: p.averageFps,
      frameMs: p.frameMs,
      averageMs: p.averageMs,
      worstMs: p.worstMs,
      refreshHz: p.refreshHz,
      rendersPerSec: p.rendersPerSec,
      pixelWidth: Math.round(r.width * r.resolution),
      pixelHeight: Math.round(r.height * r.resolution),
      resolution: r.resolution,
      backend: r.backendName,
      gpu: r.gpuName,
      audio: this.audio.isEnabled ? this.audio.state : 'off',
      memory: mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(1)} MB` : '—',
    };
  }

  // ----------------------------------------------------------------------------------
  // Lifecycle: resize, orientation, visibility, scroll/zoom prevention
  // ----------------------------------------------------------------------------------

  private installLifecycle(): void {
    window.addEventListener('popstate', this.onBack);
    new ResizeObserver(this.queueLayout).observe(this.host);
    window.addEventListener('resize', this.queueLayout);
    window.visualViewport?.addEventListener('resize', this.queueLayout);
    window.addEventListener('orientationchange', () => {
      this.queueLayout();
      window.setTimeout(this.queueLayout, 350);
    });
    const watchDpr = (): void => {
      const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mq.addEventListener(
        'change',
        () => {
          this.renderer.refreshDpr();
          this.layout();
          watchDpr();
        },
        { once: true },
      );
    };
    watchDpr();

    const onHidden = (): void => {
      if (this.screen === 'game' && this.controller.currentPhase !== Phase.Idle) this.openPause();
      this.loop.stop();
      this.audio.suspend();
    };
    const onVisible = (): void => {
      if (this.loop.isRunning) return;
      this.loop.perf.reset();
      this.renderer.refreshDpr();
      this.queueLayout();
      this.loop.start();
      if (!this.pause.isOpen) this.audio.resume();
      // A new day may have started while the page was in the background.
      if (this.screen === 'menu' && startupRefresh(this.save)) this.refreshPages();
    };
    document.addEventListener('visibilitychange', () => (document.hidden ? onHidden() : onVisible()));
    window.addEventListener('pagehide', onHidden);
    window.addEventListener('pageshow', () => {
      if (!document.hidden) onVisible();
    });

    // No page rubber-banding, pinch or double-tap zoom. Pages and sheets scroll natively.
    document.addEventListener(
      'touchmove',
      (e) => {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('.sheet-body, .page-scroll, .result-card')) e.preventDefault();
      },
      { passive: false },
    );
    for (const type of ['gesturestart', 'gesturechange', 'dblclick']) {
      document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
    }
    document.addEventListener('contextmenu', (e) => {
      if (!(e.target as HTMLElement | null)?.closest('input')) e.preventDefault();
    });

    this.renderer.app.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      window.setTimeout(() => window.location.reload(), 300);
    });
  }
}

/** Roll quests over if the date changed; returns true when something changed. */
function startupRefresh(save: SaveManager): boolean {
  const before = `${save.quests.day}|${save.quests.week}`;
  startup(save);
  return `${save.quests.day}|${save.quests.week}` !== before;
}
