import { Application, type Renderer as PixiRenderer, type WebGLRenderer } from 'pixi.js';

export type Quality = 'auto' | 'high' | 'balanced' | 'low';

const QUALITY_MAX_DPR: Record<Quality, number> = {
  high: 3,
  balanced: 2,
  auto: 2,
  low: 1.25,
};

/**
 * Owns the PixiJS Application. WebGL (WebGL 2 when the browser provides it) is the
 * primary backend. The custom shaders in this project are written in GLSL, so WebGPU is
 * deliberately not used: it would need parallel WGSL programs for every effect.
 */
export class Renderer {
  readonly app = new Application();
  private quality: Quality = 'auto';
  /** Extra multiplier applied by the adaptive resolution controller (auto quality). */
  private adaptiveScale = 1;
  width = 0;
  height = 0;

  async init(host: HTMLElement, quality: Quality): Promise<void> {
    this.quality = quality;
    await this.app.init({
      preference: 'webgl',
      powerPreference: 'high-performance',
      // MSAA buys nothing for these sprite-based visuals (edges are anti-aliased in the
      // textures) but costs a lot of fill and bandwidth on high-density phone screens.
      antialias: (window.devicePixelRatio || 1) < 2,
      backgroundAlpha: 1,
      background: 0x080b10,
      resolution: this.targetResolution(),
      autoDensity: true,
      autoStart: false,
      sharedTicker: false,
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
    });
    // We drive rendering from our own loop.
    this.app.ticker.stop();
    const canvas = this.app.canvas;
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    this.resize(host.clientWidth, host.clientHeight);
  }

  get renderer(): PixiRenderer {
    return this.app.renderer;
  }

  get resolution(): number {
    return this.app.renderer.resolution;
  }

  /** Human-readable backend description for the developer overlay. */
  get backendName(): string {
    const r = this.app.renderer;
    if (r.name === 'webgl') {
      const v = (r as WebGLRenderer).context.webGLVersion;
      return `WebGL ${v}`;
    }
    return r.name;
  }

  get gpuName(): string {
    const r = this.app.renderer;
    if (r.name !== 'webgl') return '—';
    const gl = (r as WebGLRenderer).gl;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return String(name ?? '—');
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.adaptiveScale = 1;
    this.applyResolution();
  }

  /** True once auto quality had to lower the resolution on this device. */
  get isDegraded(): boolean {
    return this.adaptiveScale < 1;
  }

  setBackground(color: number): void {
    this.app.renderer.background.color = color;
  }

  getQuality(): Quality {
    return this.quality;
  }

  /**
   * Called by the performance controller in auto quality when frames are being missed.
   * Returns true when the resolution actually changed.
   */
  degrade(): boolean {
    if (this.quality !== 'auto') return false;
    const before = this.targetResolution();
    this.adaptiveScale = Math.max(0.6, this.adaptiveScale - 0.15);
    const after = this.targetResolution();
    if (Math.abs(before - after) < 0.01) return false;
    this.applyResolution();
    return true;
  }

  private targetResolution(): number {
    const dpr = window.devicePixelRatio || 1;
    const max = QUALITY_MAX_DPR[this.quality];
    return Math.max(1, Math.min(dpr, max) * this.adaptiveScale);
  }

  private applyResolution(): void {
    this.resize(this.width, this.height);
  }

  resize(w: number, h: number): void {
    this.width = Math.max(1, Math.round(w));
    this.height = Math.max(1, Math.round(h));
    this.app.renderer.resize(this.width, this.height, this.targetResolution());
  }

  /** Re-evaluate devicePixelRatio (window moved between displays, zoom). */
  refreshDpr(): void {
    const res = this.targetResolution();
    if (Math.abs(res - this.app.renderer.resolution) > 0.01) this.applyResolution();
  }

  render(): void {
    this.app.render();
  }
}
