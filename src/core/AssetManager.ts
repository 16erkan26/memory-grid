import { CanvasSource, Texture } from 'pixi.js';

/**
 * Generates every bitmap the game needs procedurally (no external image assets).
 * Textures are rasterised at the current tile size × render resolution so they stay
 * crisp on high-DPI screens, and are rebuilt only when that size actually changes.
 */
export interface TileTextures {
  /** Logical (CSS px) tile edge length the set was built for. */
  size: number;
  /** Padding (CSS px) around the tile area inside padded textures. */
  pad: number;
  face: Texture;
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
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

export class AssetManager {
  private tileSet: TileTextures | null = null;
  private builtFor = '';

  /** Returns tile textures for the given CSS size, rebuilding only when needed. */
  getTileTextures(size: number, resolution: number): TileTextures {
    const key = `${Math.round(size)}@${resolution.toFixed(2)}`;
    if (this.tileSet && this.builtFor === key) return this.tileSet;
    const old = this.tileSet;
    this.tileSet = this.buildTileSet(Math.round(size), resolution);
    this.builtFor = key;
    if (old) this.destroySet(old);
    return this.tileSet;
  }

  private canvas(w: number, h: number, res: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * res);
    c.height = Math.ceil(h * res);
    const ctx = c.getContext('2d')!;
    ctx.scale(res, res);
    return [c, ctx];
  }

  private toTexture(c: HTMLCanvasElement, res: number): Texture {
    const source = new CanvasSource({ resource: c, resolution: res, autoGenerateMipmaps: true });
    return new Texture({ source });
  }

  private buildTileSet(size: number, res: number): TileTextures {
    const radius = Math.round(size * 0.18);
    const [c, ctx] = this.canvas(size, size, res);
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#2B2E37');
    g.addColorStop(1, '#22252C');
    roundRectPath(ctx, 0.5, 0.5, size - 1, size - 1, radius);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#454A55';
    ctx.lineWidth = 1;
    ctx.stroke();
    return { size, pad: 0, face: this.toTexture(c, res) };
  }

  private destroySet(set: TileTextures): void {
    set.face.destroy(true);
  }
}
