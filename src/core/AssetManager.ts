import { CanvasSource, Texture } from 'pixi.js';

/**
 * Generates every bitmap the game needs procedurally (no external image assets).
 * Textures are rasterised at the current tile size × render resolution so they stay
 * crisp on high-DPI screens, and are rebuilt only when that size actually changes.
 * All tiles share one texture set, so the whole grid batches into very few draw calls.
 */
export interface TileTextures {
  /** Logical (CSS px) tile edge length the set was built for. */
  size: number;
  /** Padding (CSS px) around the tile inside padded textures (shadow, halo, rim). */
  pad: number;
  /** Soft drop shadow (padded). */
  shadow: Texture;
  /** Plain white rounded rect, tinted per slice to build the extruded side. */
  side: Texture;
  /** Frosted glass top surface with inner shading and edge border. */
  face: Texture;
  /** Diagonal surface reflection. */
  sheen: Texture;
  /** Soft white lit surface (tinted for success / error). */
  lit: Texture;
  /** Radial inner light that spreads from the centre when a tile opens. */
  core: Texture;
  /** Thin glowing edge (padded). */
  rim: Texture;
  /** Wide soft outer glow (padded). */
  halo: Texture;
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  begin = true,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  if (begin) ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

/** Corner radius used by every tile texture. */
export const tileRadius = (size: number): number => Math.round(size * 0.2);

/** Theme + personalisation inputs of the procedural tile textures. */
export interface TileStyle {
  key: string;
  face: [string, string, string];
  border: [string, string, string];
  shadow: string;
  sheen: number;
  frost: number;
  /** glass: frosted, reflective · solid: flat matte surface with a crisp edge. */
  finish: 'glass' | 'solid';
}

const DEFAULT_STYLE: TileStyle = {
  key: 'default',
  face: ['#2D3039', '#252830', '#1F2228'],
  border: ['rgba(120,128,142,0.95)', '#454A55', 'rgba(52,56,64,0.9)'],
  shadow: 'rgba(0,0,0,0.85)',
  sheen: 1,
  frost: 7,
  finish: 'glass',
};

export class AssetManager {
  private style: TileStyle = DEFAULT_STYLE;
  private tileSet: TileTextures | null = null;
  private builtFor = '';
  private particle: Texture | null = null;

  /** Change the tile look; textures are rebuilt on the next getTileTextures call. */
  setTileStyle(style: TileStyle): void {
    this.style = style;
  }

  /** Returns tile textures for the given CSS size, rebuilding only when needed. */
  getTileTextures(size: number, resolution: number): TileTextures {
    const s = Math.round(size);
    // Never rasterise more pixels than useful: cap at 3x.
    const res = Math.min(3, Math.max(1, resolution));
    const key = `${s}@${res.toFixed(2)}#${this.style.key}`;
    if (this.tileSet && this.builtFor === key) return this.tileSet;
    const old = this.tileSet;
    this.tileSet = this.buildTileSet(s, res);
    this.builtFor = key;
    if (old) this.destroySet(old);
    return this.tileSet;
  }

  /** Small soft dot used by the particle system (size independent). */
  getParticleTexture(): Texture {
    if (this.particle) return this.particle;
    const size = 32;
    const res = 2;
    const [c, ctx] = this.canvas(size, size, res);
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    this.particle = this.toTexture(c, res);
    return this.particle;
  }

  private canvas(w: number, h: number, res: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * res);
    c.height = Math.ceil(h * res);
    const ctx = c.getContext('2d', { willReadFrequently: false })!;
    ctx.scale(res, res);
    return [c, ctx];
  }

  private toTexture(c: HTMLCanvasElement, res: number): Texture {
    const source = new CanvasSource({ resource: c, resolution: res, autoGenerateMipmaps: true });
    return new Texture({ source });
  }

  /**
   * Draws only the blurred shadow of a shape. The shape itself is drawn far off-canvas
   * and the shadow is offset back into view. shadowBlur/offset ignore the transform,
   * so they are given in device pixels.
   */
  private blurredShape(
    ctx: CanvasRenderingContext2D,
    res: number,
    blurCss: number,
    color: string,
    draw: () => void,
  ): void {
    const far = 20000;
    ctx.save();
    ctx.translate(-far, 0);
    ctx.shadowColor = color;
    ctx.shadowBlur = blurCss * res;
    ctx.shadowOffsetX = far * res;
    draw();
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.restore();
  }

  private buildTileSet(size: number, res: number): TileTextures {
    const st = this.style;
    const glass = st.finish === 'glass';
    const r = tileRadius(size);
    const pad = Math.ceil(size * 0.42);
    const full = size + pad * 2;

    // --- Shadow -------------------------------------------------------------
    const [shC, sh] = this.canvas(full, full, res);
    this.blurredShape(sh, res, size * 0.16, st.shadow, () =>
      roundRectPath(sh, pad + size * 0.04, pad + size * 0.04, size * 0.92, size * 0.92, r),
    );
    // Tight contact shadow for realism.
    this.blurredShape(sh, res, size * 0.035, 'rgba(0,0,0,0.6)', () =>
      roundRectPath(sh, pad + 1, pad + 1, size - 2, size - 2, r),
    );

    // --- Side (extrusion slice) --------------------------------------------
    const [sdC, sd] = this.canvas(size, size, res);
    roundRectPath(sd, 0, 0, size, size, r);
    sd.fillStyle = '#ffffff';
    sd.fill();

    // --- Face: matte glass -------------------------------------------------
    const [fC, f] = this.canvas(size, size, res);
    roundRectPath(f, 0, 0, size, size, r);
    const base = f.createLinearGradient(0, 0, size * 0.25, size);
    base.addColorStop(0, st.face[0]);
    base.addColorStop(0.55, st.face[1]);
    base.addColorStop(1, glass ? st.face[2] : st.face[1]);
    f.fillStyle = base;
    f.fill();
    f.save();
    roundRectPath(f, 0, 0, size, size, r);
    f.clip();
    // Soft top light falloff.
    const topLight = f.createLinearGradient(0, 0, 0, size * 0.6);
    topLight.addColorStop(0, glass ? 'rgba(255,255,255,0.075)' : 'rgba(255,255,255,0.03)');
    topLight.addColorStop(1, 'rgba(255,255,255,0)');
    f.fillStyle = topLight;
    f.fillRect(0, 0, size, size);
    // Inner shadow: an inverted shape whose shadow falls inward.
    f.beginPath();
    f.rect(-size, -size, size * 3, size * 3);
    roundRectPath(f, 0, 0, size, size, r, false);
    f.shadowColor = glass ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.25)';
    f.shadowBlur = size * 0.09 * res;
    f.shadowOffsetY = -size * 0.03 * res;
    f.fillStyle = '#000';
    f.fill('evenodd');
    f.restore();
    if (glass && st.frost > 0) this.frost(f, size, res, st.frost);
    // Border: brighter where light hits (top), darker at the bottom.
    roundRectPath(f, 0.5, 0.5, size - 1, size - 1, r - 0.5);
    const border = f.createLinearGradient(0, 0, 0, size);
    border.addColorStop(0, st.border[0]);
    border.addColorStop(0.25, st.border[1]);
    border.addColorStop(1, st.border[2]);
    f.strokeStyle = border;
    f.lineWidth = glass ? 1 : 1.4;
    f.stroke();
    // Hairline specular highlight on the top edge.
    f.save();
    roundRectPath(f, 1.5, 1.5, size - 3, size - 3, r - 1.5);
    f.clip();
    const hl = f.createLinearGradient(0, 0, size, 0);
    hl.addColorStop(0, 'rgba(255,255,255,0)');
    hl.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    f.strokeStyle = hl;
    f.lineWidth = 1;
    f.beginPath();
    f.moveTo(r, 1.5);
    f.lineTo(size - r, 1.5);
    f.stroke();
    f.restore();

    // --- Sheen ---------------------------------------------------------------
    const [snC, sn] = this.canvas(size, size, res);
    sn.save();
    roundRectPath(sn, 0, 0, size, size, r);
    sn.clip();
    const sg = sn.createLinearGradient(0, 0, size, size);
    const sh2 = glass ? st.sheen : st.sheen * 0.25;
    sg.addColorStop(0, `rgba(255,255,255,${(0.11 * sh2).toFixed(3)})`);
    sg.addColorStop(0.32, `rgba(255,255,255,${(0.035 * sh2).toFixed(3)})`);
    sg.addColorStop(0.42, 'rgba(255,255,255,0)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    sn.fillStyle = sg;
    sn.fillRect(0, 0, size, size);
    const spot = sn.createRadialGradient(size * 0.28, size * 0.18, 0, size * 0.28, size * 0.18, size * 0.45);
    spot.addColorStop(0, `rgba(255,255,255,${(0.07 * sh2).toFixed(3)})`);
    spot.addColorStop(1, 'rgba(255,255,255,0)');
    sn.fillStyle = spot;
    sn.fillRect(0, 0, size, size);
    sn.restore();

    // --- Lit (active) surface -------------------------------------------------
    const [lC, l] = this.canvas(size, size, res);
    roundRectPath(l, 0, 0, size, size, r);
    const lg = l.createRadialGradient(size * 0.5, size * 0.38, 0, size * 0.5, size * 0.5, size * 0.75);
    lg.addColorStop(0, 'rgba(248,249,251,1)');
    lg.addColorStop(0.6, 'rgba(230,233,238,0.97)');
    lg.addColorStop(1, 'rgba(200,205,214,0.95)');
    l.fillStyle = lg;
    l.fill();
    l.save();
    roundRectPath(l, 0, 0, size, size, r);
    l.clip();
    l.beginPath();
    l.rect(-size, -size, size * 3, size * 3);
    roundRectPath(l, 0, 0, size, size, r, false);
    l.shadowColor = 'rgba(110,118,135,0.22)';
    l.shadowBlur = size * 0.05 * res;
    l.shadowOffsetY = -size * 0.015 * res;
    l.fillStyle = '#000';
    l.fill('evenodd');
    l.restore();

    // --- Core: inner light bloom -------------------------------------------
    const [cC, cx] = this.canvas(size, size, res);
    cx.save();
    roundRectPath(cx, 0, 0, size, size, r);
    cx.clip();
    const cg = cx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.62);
    cg.addColorStop(0, 'rgba(255,255,255,0.95)');
    cg.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = cg;
    cx.fillRect(0, 0, size, size);
    cx.restore();

    // --- Rim: glowing edge (padded) ----------------------------------------
    const [rC, rx] = this.canvas(full, full, res);
    rx.save();
    rx.shadowColor = 'rgba(255,255,255,0.9)';
    rx.shadowBlur = size * 0.06 * res;
    roundRectPath(rx, pad + 0.75, pad + 0.75, size - 1.5, size - 1.5, r);
    rx.strokeStyle = 'rgba(255,255,255,0.95)';
    rx.lineWidth = 1.5;
    rx.stroke();
    rx.restore();

    // --- Halo: wide outer glow (padded) --------------------------------------
    const [hC, hx] = this.canvas(full, full, res);
    this.blurredShape(hx, res, size * 0.22, 'rgba(255,255,255,0.75)', () =>
      roundRectPath(hx, pad, pad, size, size, r),
    );

    return {
      size,
      pad,
      shadow: this.toTexture(shC, res),
      side: this.toTexture(sdC, res),
      face: this.toTexture(fC, res),
      sheen: this.toTexture(snC, res),
      lit: this.toTexture(lC, res),
      core: this.toTexture(cC, res),
      rim: this.toTexture(rC, res),
      halo: this.toTexture(hC, res),
    };
  }

  /** Very fine luminance noise inside the tile: gives the glass a matte, frosted feel. */
  private frost(ctx: CanvasRenderingContext2D, size: number, res: number, amount: number): void {
    const w = Math.ceil(size * res);
    const img = ctx.getImageData(0, 0, w, w);
    const d = img.data;
    let seed = 1337;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const n = (rand() - 0.5) * amount;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
  }

  private destroySet(set: TileTextures): void {
    for (const key of ['shadow', 'side', 'face', 'sheen', 'lit', 'core', 'rim', 'halo'] as const) {
      set[key].destroy(true);
    }
  }
}
