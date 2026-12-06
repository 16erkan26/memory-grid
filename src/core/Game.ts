import { Container } from 'pixi.js';
import { gsap } from 'gsap';
import { AssetManager } from './AssetManager';
import { GameLoop } from './GameLoop';
import { Renderer } from './Renderer';
import { GridManager, type Rect } from '../grid/GridManager';
import { COLOR_ERROR, COLOR_SUCCESS, TileAnimations } from '../grid/TileAnimations';
import { Lighting } from '../effects/Lighting';
import { Particles } from '../effects/Particles';
import { GameController } from '../game/GameController';
import { Phase, type RunSummary, type SavedRun } from '../game/GameState';
import { AudioManager } from '../audio/AudioManager';
import { Haptics } from '../audio/Haptics';
import { SaveManager, type Settings } from '../storage/SaveManager';
import { MainMenu } from '../ui/MainMenu';
import { GameHUD } from '../ui/GameHUD';
import { ResultScreen } from '../ui/ResultScreen';
import { SettingsPanel, type DevInfo } from '../ui/Settings';
import { StatsPanel } from '../ui/StatsPanel';
import { DevOverlay } from '../ui/DevOverlay';
import { Sheet } from '../ui/Sheet';
import { h, icon, onPress } from '../ui/dom';
import { applyI18n, setLang } from '../ui/i18n';

type ScreenId = 'menu' | 'game' | 'result';

/** Duration of the board's glide between the menu and the game layout. */
const TRANSITION = 0.75;
/** Redraw interval while the scene is static (≈30 Hz). */
const IDLE_RENDER_MS = 33;

/**
 * Root object. Owns every subsystem and the screen flow:
 * menu ⇄ game → result → (game | menu), plus pause, tab visibility and auto quality.
 */
export class Game {
  readonly renderer = new Renderer();
  readonly loop = new GameLoop();
  readonly assets = new AssetManager();
  readonly save = new SaveManager();
  readonly audio = new AudioManager(this.save.settings.sound);
  readonly haptics = new Haptics(this.save.settings.haptics);
  grid!: GridManager;
  lighting!: Lighting;
  particles!: Particles;
  controller!: GameController;
  menu!: MainMenu;
  hud!: GameHUD;
  result!: ResultScreen;
  settings!: SettingsPanel;
  stats!: StatsPanel;
  pause!: Sheet;
  devOverlay!: DevOverlay;
  screen: ScreenId = 'menu';

  private host!: HTMLElement;
  private layoutQueued = false;
  private readonly camera = { x: 0, y: 0 };
  private cameraTween: gsap.core.Tween | null = null;
  private lowFpsSeconds = 0;
  private perfTimer = 0;
  private transitionUntil = 0;
  private lastRender = 0;
  /** Frames that must render at full rate regardless of scene activity (after resize etc.). */
  private forceRenderFrames = 2;

  async start(host: HTMLElement, ui: HTMLElement): Promise<void> {
    this.host = host;
    setLang(this.save.settings.lang);
    await this.renderer.init(host, this.save.settings.quality);

    // --- Scene ---------------------------------------------------------------
    const world = new Container();
    this.renderer.app.stage.addChild(world);
    this.lighting = new Lighting(world);
    this.grid = new GridManager(this.assets);
    world.addChild(this.grid.root);
    this.particles = new Particles(this.assets.getParticleTexture());
    world.addChild(this.particles.root);

    // --- Rules -------------------------------------------------------------------
    this.controller = new GameController(this.grid, this.controllerHooks(), () => this.loop.time);
    this.grid.onTileTap = (i) => this.onTileTap(i);

    // --- UI ------------------------------------------------------------------------
    this.menu = new MainMenu(this.grid, {
      play: () => this.play(),
      continueRun: () => this.continueRun(),
      openStats: () => {
        this.audio.uiTap();
        this.stats.update(this.save.stats);
        this.stats.sheet.show();
      },
      openSettings: () => {
        this.audio.uiTap();
        this.settings.sync(this.save.settings);
        this.settings.open();
      },
    });
    this.hud = new GameHUD(() => this.openPause());
    this.result = new ResultScreen(
      () => this.replay(),
      () => this.toMenu(),
    );
    this.settings = new SettingsPanel({
      change: (patch) => this.applySettings(patch),
      resetStats: () => {
        this.save.resetStats();
        this.menu.setStats(this.save.stats);
      },
      devInfo: () => this.devInfo(),
      hapticsSupported: this.haptics.isSupported,
      storageAvailable: this.save.storageAvailable,
    });
    this.stats = new StatsPanel();
    this.pause = this.buildPauseSheet();
    this.devOverlay = new DevOverlay(this.loop.perf, () => {
      const r = this.renderer;
      return `${r.backendName} · ${Math.round(r.width * r.resolution)}×${Math.round(r.height * r.resolution)}`;
    });

    ui.append(
      this.menu.el,
      this.hud.el,
      this.result.el,
      this.stats.sheet.el,
      this.settings.sheet.el,
      this.pause.el,
      this.devOverlay.el,
    );
    applyI18n(document);
    this.menu.setStats(this.save.stats);
    this.menu.setRun(this.save.run);
    this.devOverlay.setVisible(this.save.settings.showFps);

    // --- Layout & lifecycle -------------------------------------------------
    this.installLifecycle();
    this.layout();

    this.loop.add((dt, time) => this.frame(dt, time));
    this.loop.start();

    // Enter the menu after the first layout so the grid starts in place.
    this.menu.enter();
    this.grid.setInput(true);
    this.lighting.setEnergy(1);
  }

  // ----------------------------------------------------------------------------------
  // Frame
  // ----------------------------------------------------------------------------------

  private frame(dt: number, time: number): void {
    this.menu.update(dt);
    if (this.screen !== 'menu') this.grid.setCamera(this.camera.x, this.camera.y);
    this.lighting.update(time);
    const gridChanged = this.grid.update();
    const particles = this.particles.activeCount > 0;
    this.particles.update(dt);

    // Render-on-demand: when nothing but the slow ambient drift changes (e.g. the player
    // is thinking), redraw at ~30 Hz instead of the full refresh rate. Any tap, tween,
    // particle or transition switches straight back to full-rate rendering.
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
   * for 3 s), lower the render resolution a step. Never during screen transitions.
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
    const struggling = p.averageFps < Math.min(50, p.refreshHz * 0.8);
    this.lowFpsSeconds = struggling ? this.lowFpsSeconds + 1 : 0;
    if (this.lowFpsSeconds >= 3) {
      this.lowFpsSeconds = 0;
      if (this.renderer.degrade()) {
        this.layout();
        p.reset();
      }
    }
  }

  // ----------------------------------------------------------------------------------
  // Layout
  // ----------------------------------------------------------------------------------

  private slotRect(el: HTMLElement): Rect {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }

  private activeSlot(): HTMLElement {
    return this.screen === 'menu' ? this.menu.slot : this.hud.slot;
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
    const h = this.host.clientHeight;
    this.renderer.resize(w, h);
    this.lighting.resize(w, h);
    // Tile textures are rasterised for the largest (in-game) board size, so the board is
    // pixel-sharp during play and only ever downscaled (with mipmaps) on the menu.
    const game = this.slotRect(this.hud.slot);
    const menu = this.slotRect(this.menu.slot);
    const box = Math.max(Math.min(game.w, game.h), Math.min(menu.w, menu.h));
    this.grid.build(GridManager.cellFor(box), this.renderer.resolution);
    const active = this.slotRect(this.activeSlot());
    this.grid.place(active);
    this.focusLight(active);
    this.forceRenderFrames = 2;
  }

  private focusLight(r: Rect): void {
    this.lighting.setFocus(r.x + r.w / 2, r.y + r.h / 2, Math.min(r.w, r.h) * 0.85);
  }

  private moveGridTo(slot: HTMLElement): void {
    const r = this.slotRect(slot);
    this.grid.place(r, TRANSITION);
    this.focusLight(r);
    this.transitionUntil = performance.now() + TRANSITION * 1000 + 500;
  }

  private easeCamera(x: number, y: number): void {
    this.cameraTween?.kill();
    this.camera.x = this.grid.camera.x;
    this.camera.y = this.grid.camera.y;
    this.cameraTween = gsap.to(this.camera, { x, y, duration: TRANSITION, ease: 'power3.inOut' });
  }

  // ----------------------------------------------------------------------------------
  // Flow
  // ----------------------------------------------------------------------------------

  /** Continue the saved run from the level it reached, with its remaining lives. */
  private continueRun(): void {
    const run = this.save.run;
    if (!run) return this.play();
    this.play({ ...run });
  }

  private play(resume: SavedRun | null = null): void {
    if (this.screen !== 'menu') return;
    if (!resume) this.save.clearRun();
    this.audio.uiTap();
    this.haptics.tap();
    this.stats.sheet.hide();
    this.settings.sheet.hide();
    this.menu.leave();
    this.grid.resetAll();
    this.screen = 'game';
    this.hud.reset();
    if (resume) {
      this.hud.setLevel(resume.level);
      this.hud.setLives(resume.lives);
      this.hud.setScoreInstant(resume.score);
      this.hud.setStreak(resume.streak);
    }
    this.hud.enter();
    this.easeCamera(0, 0);
    this.moveGridTo(this.hud.slot);
    this.lighting.setEnergy(0.55);
    this.audio.gameStart();
    this.controller.start(TRANSITION + 0.2, resume);
  }

  private replay(): void {
    if (this.screen !== 'result') return;
    this.audio.uiTap();
    this.result.hide();
    this.screen = 'game';
    this.hud.reset();
    this.particles.clear();
    this.audio.gameStart();
    this.controller.start(0.6);
  }

  private toMenu(): void {
    this.audio.uiTap();
    this.loop.setClockPaused(false);
    this.pause.hide();
    this.result.hide();
    this.controller.abort();
    this.particles.clear();
    this.hud.leave();
    this.screen = 'menu';
    this.moveGridTo(this.menu.slot);
    this.menu.setStats(this.save.stats);
    this.menu.setRun(this.save.run);
    this.menu.enter();
    this.grid.setInput(true);
    this.lighting.setEnergy(1);
  }

  private onTileTap(i: number): void {
    if (this.screen === 'menu') {
      TileAnimations.tap(this.grid.tiles[i]);
      this.audio.tileOpen(i);
      this.haptics.tap();
      return;
    }
    if (this.screen === 'game') this.controller.handleTap(i);
  }

  private buildPauseSheet(): Sheet {
    const sheet = new Sheet('paused');
    const resume = h('button', { class: 'btn btn-primary', type: 'button' }, icon('play', 20), h('span', { 'data-i18n': 'resume' }));
    const menu = h('button', { class: 'btn btn-secondary', type: 'button' }, icon('home', 20), h('span', { 'data-i18n': 'mainMenu' }));
    sheet.body.append(h('div', { class: 'pause-actions' }, resume, menu));
    onPress(resume, () => sheet.hide());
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
    this.pause.show();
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
          case Phase.Showing:
            this.hud.setStatus('watch');
            break;
          case Phase.Input:
            this.hud.setStatus('yourTurn');
            break;
          case Phase.LevelComplete:
            this.hud.setStatus('perfect', 'good');
            break;
          case Phase.Failed:
            this.hud.setStatus('missed', 'bad');
            break;
          default:
            break;
        }
      },
      onRoundStart: (cfg: { count: number }, s: { level: number; lives: number }) => {
        this.hud.setLevel(s.level);
        this.hud.setLives(s.lives);
        this.hud.setDots(cfg.count, 0);
      },
      onRetry: (s: { lives: number; sequenceLength: number }) => {
        this.hud.setStatus(s.lives === 1 ? 'lastLife' : 'tryAgain', s.lives === 1 ? 'bad' : 'neutral');
        this.hud.setDots(s.sequenceLength, 0);
      },
      onCheckpoint: (run: SavedRun) => this.save.saveRun(run),
      onShowTile: (tile: number) => this.audio.tileOpen(tile),
      onHideTile: (tile: number) => this.audio.tileClose(tile),
      onCorrect: (tile: number, pts: number, s: { score: number; progress: number; sequenceLength: number; streak: number }) => {
        this.audio.correct(tile);
        this.haptics.correct();
        const p = this.grid.tileScreenPos(tile);
        const sc = this.grid.screenScale;
        this.particles.burst(p.x, p.y, COLOR_SUCCESS, 12, 150 * sc + 40, 7 * Math.max(0.6, sc));
        this.hud.setScore(s.score, pts);
        this.hud.setDots(s.sequenceLength, s.progress);
        this.hud.setStreak(s.streak);
      },
      onWrong: (_tile: number, _expected: number, s: { progress: number; sequenceLength: number; streak: number; lives: number }) => {
        this.hud.setLives(s.lives, true);
        this.audio.wrong();
        this.haptics.wrong();
        this.lighting.flash(COLOR_ERROR, 1, 1.1);
        this.hud.setDots(s.sequenceLength, s.progress, s.progress);
        this.hud.setStreak(s.streak);
      },
      onLevelComplete: (bonus: number, s: { score: number }) => {
        gsap.delayedCall(0.12, () => this.audio.levelUp());
        this.haptics.levelUp();
        this.lighting.flash(COLOR_SUCCESS, 0.85, 1.2);
        const c = this.grid.root.position;
        const half = (this.grid.extent / 2) * this.grid.screenScale;
        this.particles.outline(c.x, c.y, half, COLOR_SUCCESS, 40, 70);
        this.hud.setScore(s.score, bonus);
      },
      onGameOver: (run: RunSummary) => {
        const rec = this.save.recordRun(run);
        this.menu.setStats(this.save.stats);
        this.menu.setRun(this.save.run);
        this.screen = 'result';
        this.result.show(run, rec, this.save.stats);
      },
    };
  }

  // ----------------------------------------------------------------------------------
  // Settings
  // ----------------------------------------------------------------------------------

  private applySettings(patch: Partial<Settings>): void {
    this.save.updateSettings(patch);
    if (patch.sound !== undefined) {
      this.audio.setEnabled(patch.sound);
      if (patch.sound) this.audio.uiTap();
    }
    if (patch.haptics !== undefined) {
      this.haptics.enabled = patch.haptics;
      this.haptics.tap();
    }
    if (patch.quality !== undefined) {
      this.renderer.setQuality(patch.quality);
      this.loop.perf.reset();
      this.layout();
    }
    if (patch.showFps !== undefined) this.devOverlay.setVisible(patch.showFps);
    if (patch.lang !== undefined) {
      setLang(patch.lang);
      applyI18n(document);
      this.hud.refreshLang();
      this.menu.setStats(this.save.stats);
      this.menu.setRun(this.save.run);
      this.stats.update(this.save.stats);
    }
    this.settings.sync(this.save.settings);
  }

  private devInfo(): DevInfo {
    const p = this.loop.perf;
    const r = this.renderer;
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
    };
  }

  // ----------------------------------------------------------------------------------
  // Lifecycle: resize, orientation, visibility, scroll/zoom prevention
  // ----------------------------------------------------------------------------------

  private installLifecycle(): void {
    new ResizeObserver(this.queueLayout).observe(this.host);
    window.addEventListener('resize', this.queueLayout);
    window.visualViewport?.addEventListener('resize', this.queueLayout);
    // iOS reports final sizes a moment after rotation.
    window.addEventListener('orientationchange', () => {
      this.queueLayout();
      window.setTimeout(this.queueLayout, 350);
    });
    // DPR can change when a window moves between displays or the page is zoomed.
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
    };
    document.addEventListener('visibilitychange', () => (document.hidden ? onHidden() : onVisible()));
    window.addEventListener('pagehide', onHidden);
    window.addEventListener('pageshow', () => {
      if (!document.hidden) onVisible();
    });

    // No page scrolling, rubber-banding, pinch or double-tap zoom. Sheets may scroll.
    document.addEventListener(
      'touchmove',
      (e) => {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('.sheet-body')) e.preventDefault();
      },
      { passive: false },
    );
    for (const type of ['gesturestart', 'gesturechange', 'dblclick']) {
      document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
    }
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    // WebGL context loss (rare on mobile under memory pressure): reload cleanly.
    this.renderer.app.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      window.setTimeout(() => window.location.reload(), 300);
    });
  }
}
