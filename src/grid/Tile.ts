import { Container, Rectangle, Sprite, Text } from 'pixi.js';
import type { TileTextures } from '../core/AssetManager';

/** Number of stacked slices that form the tile's extruded side. */
const SLICES = 6;
/** Scale of a closed tile; opening grows it to 1.0. */
export const REST_SCALE = 0.94;

const rgb = (c: number) => ({ r: (c >> 16) & 255, g: (c >> 8) & 255, b: c & 255 });

/**
 * Shared look of every tile, set from the active theme and the player's personalisation
 * (Game.applyLook). Mutating it and marking tiles dirty restyles the board instantly.
 */
export const TILE_LOOK = {
  /** Colour of a lit (active) tile. */
  active: 0xffffff,
  number: 0x1d2027,
  sideDark: rgb(0x0c0d10),
  sideLight: rgb(0x2a2d35),
  /** Multipliers for the active-tile effect (glow / pulse / minimal). */
  haloGain: 1,
  coreGain: 1,
  rimGain: 1,
  setSides(dark: number, light: number): void {
    this.sideDark = rgb(dark);
    this.sideLight = rgb(light);
  },
};

/**
 * Animatable state of a tile. GSAP tweens these plain numbers; the tile turns them into
 * sprite properties once per frame, and only when something actually changed.
 */
export interface TileState {
  /** 0 = resting on the board, 1 = fully raised. */
  lift: number;
  /** Lit (white) surface opacity. */
  light: number;
  /** Edge light opacity. */
  rim: number;
  /** Inner radial light (spreads from the centre). */
  core: number;
  /** Outer glow. */
  glow: number;
  /** Uniform scale of the tile body. */
  scale: number;
  /** Touch press amount (sinks the tile slightly). */
  press: number;
  /** 0 = white light, 1 = fully tinted with `tint`. */
  tintMix: number;
  /** Horizontal shake offset in CSS px (error feedback). */
  shake: number;
}

/** Containers shared by all tiles. Grouping by blend mode keeps the grid at a handful of draw calls. */
export interface TileLayers {
  shadow: Container;
  halo: Container;
  body: Container;
  glow: Container;
  hit: Container;
}

export class Tile {
  readonly index: number;
  readonly s: TileState = {
    lift: 0,
    light: 0,
    rim: 0,
    core: 0,
    glow: 0,
    scale: REST_SCALE,
    press: 0,
    tintMix: 0,
    shake: 0,
  };
  /** Target colour for success / error states. */
  tintColor = 0xffffff;
  /** Set whenever `s` changes; cleared by `update()`. */
  dirty = true;
  onTap: ((t: Tile) => void) | null = null;

  /** Grid-local cell centre (shake is applied on top of it). */
  readonly home = { x: 0, y: 0 };
  /** Normalised position relative to the grid camera (−1..1), set by the grid. */
  readonly view = { x: 0, y: 0 };

  /** Invisible interactive area covering the full cell. */
  readonly hit = new Container();
  private readonly shadow = new Sprite();
  private readonly halo = new Sprite();
  private readonly body = new Container();
  private readonly slices: Sprite[] = [];
  private readonly top = new Container();
  private readonly face = new Sprite();
  private readonly sheen = new Sprite();
  private readonly lit = new Sprite();
  /** Order number shown on the lit face (1 = first tile of the sequence). */
  private readonly numberText = new Text({
    text: '',
    style: {
      fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', 'Segoe UI', Roboto, sans-serif",
      fontWeight: '600',
      fontSize: 32,
      fill: 0x1d2027,
      align: 'center',
    },
  });
  private readonly glowTop = new Container();
  private readonly coreSprite = new Sprite();
  private readonly rimSprite = new Sprite();

  private cell = 64;
  private lastTint = -1;

  constructor(index: number, layers: TileLayers) {
    this.index = index;
    const sprites = [this.shadow, this.halo, this.face, this.sheen, this.lit, this.coreSprite, this.rimSprite];
    for (const s of sprites) s.anchor.set(0.5);
    this.halo.blendMode = 'add';
    this.coreSprite.blendMode = 'add';
    this.rimSprite.blendMode = 'add';

    for (let i = 0; i < SLICES; i++) {
      const sl = new Sprite();
      sl.anchor.set(0.5);
      this.slices.push(sl);
      this.body.addChild(sl);
    }
    this.numberText.anchor.set(0.5);
    this.numberText.visible = false;
    this.top.addChild(this.face, this.sheen, this.lit, this.numberText);
    this.body.addChild(this.top);
    this.glowTop.addChild(this.coreSprite, this.rimSprite);

    layers.shadow.addChild(this.shadow);
    layers.halo.addChild(this.halo);
    layers.body.addChild(this.body);
    layers.glow.addChild(this.glowTop);
    layers.hit.addChild(this.hit);

    this.hit.label = `tile-${index}`;
    this.hit.eventMode = 'static';
    this.hit.cursor = 'pointer';
    this.hit.on('pointerdown', () => this.onTap?.(this));
  }

  /** Tiles outside the current board size are hidden and never hit-tested. */
  setEnabled(on: boolean): void {
    for (const v of [this.shadow, this.halo, this.body, this.glowTop, this.hit]) v.visible = on;
    this.hit.eventMode = on ? 'static' : 'none';
    this.enabled = on;
    this.dirty = true;
  }

  enabled = true;

  markDirty = (): void => {
    this.dirty = true;
  };

  /** Show an order number on the tile's lit face, or clear it with null. */
  setNumber(n: number | string | null): void {
    const txt = n === null ? '' : String(n);
    if (this.numberText.text !== txt) this.numberText.text = txt;
    this.dirty = true;
  }

  /** Force a full restyle on the next update (theme change). */
  restyle(): void {
    this.numberText.style.fill = TILE_LOOK.number;
    this.lastTint = -1;
    this.dirty = true;
  }

  applyTextures(tex: TileTextures, cell: number, gap: number): void {
    this.cell = cell;
    // Rasterise the digits at the same density as the tile textures so they stay crisp.
    this.numberText.style.fontSize = Math.round(cell * 0.4);
    this.numberText.resolution = (tex.face.source.resolution || 1) * 1.25;
    this.shadow.texture = tex.shadow;
    this.halo.texture = tex.halo;
    for (const sl of this.slices) sl.texture = tex.side;
    this.face.texture = tex.face;
    this.sheen.texture = tex.sheen;
    this.lit.texture = tex.lit;
    this.coreSprite.texture = tex.core;
    this.rimSprite.texture = tex.rim;
    // The hit area covers the whole cell including half of each gap (plus 1px overlap),
    // so there are no dead seams between tiles.
    const half = (cell + gap) / 2 + 1;
    this.hit.position.set(this.home.x, this.home.y);
    this.hit.hitArea = new Rectangle(-half, -half, half * 2, half * 2);
    this.dirty = true;
    this.lastTint = -1;
  }

  /** Push state into sprites. Cheap; skipped entirely when nothing changed. */
  update(force = false): void {
    if (!this.dirty && !force) return;
    this.dirty = false;
    if (!this.enabled) return;
    const s = this.s;
    const c = this.cell;

    const hx = this.home.x + s.shake;
    const hy = this.home.y;

    // Height of the top face above the board (CSS px).
    const height = c * (0.055 + s.lift * 0.075) * (1 - s.press * 0.6);
    // 2.5D projection: the top face shifts away from the camera and up, revealing the
    // side facing the viewer. Perspective grows with distance from the camera.
    const persp = 0.38;
    const ox = height * this.view.x * persp;
    const oy = height * (-1 + this.view.y * persp);
    const scale = s.scale * (1 - s.press * 0.035);

    this.body.position.set(hx, hy);
    this.top.position.set(ox, oy);
    this.top.scale.set(scale);
    this.glowTop.position.set(hx + ox, hy + oy);
    this.glowTop.scale.set(scale);

    for (let i = 0; i < SLICES; i++) {
      const t = i / SLICES; // 0 = board level, → top
      const sl = this.slices[i];
      sl.position.set(ox * t, oy * t);
      sl.scale.set(scale * (0.985 + 0.015 * t));
      const k = t * t;
      const D = TILE_LOOK.sideDark;
      const L = TILE_LOOK.sideLight;
      const r = D.r + (L.r - D.r) * k;
      const g = D.g + (L.g - D.g) * k;
      const b = D.b + (L.b - D.b) * k;
      sl.tint = ((r | 0) << 16) | ((g | 0) << 8) | (b | 0);
    }

    // Shadow spreads and softens as the tile rises.
    this.shadow.position.set(hx - ox * 0.35, hy + c * 0.05 + height * 0.7);
    this.shadow.scale.set(scale * (1 + s.lift * 0.07));
    this.shadow.alpha = 0.55 + s.lift * 0.3;

    this.halo.position.set(hx + ox, hy + oy);
    this.halo.scale.set(scale * (1 + s.glow * 0.04));
    this.halo.alpha = s.glow * 0.42 * TILE_LOOK.haloGain;

    this.lit.alpha = s.light;
    // The number only exists on the lit side: it fades and grows in with the light.
    const hasNumber = this.numberText.text !== '' && s.light > 0.02;
    this.numberText.visible = hasNumber;
    if (hasNumber) {
      this.numberText.alpha = Math.min(1, s.light * 1.15);
      this.numberText.scale.set(0.82 + 0.18 * s.light);
    }
    this.sheen.alpha = 1 - s.light * 0.55;
    this.coreSprite.alpha = s.core * 0.45 * TILE_LOOK.coreGain;
    this.coreSprite.scale.set(0.35 + s.core * 0.65);
    this.coreSprite.visible = s.core > 0.003;
    this.rimSprite.visible = s.rim > 0.003;
    this.halo.visible = s.glow > 0.003;
    this.lit.visible = s.light > 0.003;
    this.rimSprite.alpha = s.rim * TILE_LOOK.rimGain;

    const base = TILE_LOOK.active;
    const tint = mixColor(base, this.tintColor, s.tintMix);
    if (tint !== this.lastTint) {
      this.lastTint = tint;
      this.lit.tint = tint;
      this.rimSprite.tint = tint;
      this.halo.tint = tint;
      this.coreSprite.tint = mixColor(mixColor(base, 0xffffff, 0.5), this.tintColor, s.tintMix * 0.6);
    }
  }
}

export function mixColor(a: number, b: number, t: number): number {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}
