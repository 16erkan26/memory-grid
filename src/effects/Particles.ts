import { Container, Sprite, type Texture } from 'pixi.js';

interface Particle {
  sprite: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

const POOL_SIZE = 160;

/**
 * Lightweight additive particle system. Every particle sprite is created once up front
 * and recycled, so bursts cause zero allocations and zero GC pressure during play.
 * Integration is delta-time based, so speed is identical at 60 and 120 Hz.
 */
export class Particles {
  readonly root = new Container();
  private readonly pool: Particle[] = [];
  private readonly active: Particle[] = [];

  constructor(texture: Texture) {
    this.root.label = 'particles';
    this.root.eventMode = 'none';
    for (let i = 0; i < POOL_SIZE; i++) {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.visible = false;
      this.root.addChild(sprite);
      this.pool.push({ sprite, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1 });
    }
  }

  get activeCount(): number {
    return this.active.length;
  }

  /** Radial burst at (x, y) in stage coordinates. */
  burst(x: number, y: number, color: number, count: number, speed: number, size = 6): void {
    for (let i = 0; i < count; i++) {
      const p = this.pool.pop();
      if (!p) return; // Pool exhausted: drop silently instead of allocating.
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v;
      p.maxLife = 0.45 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.size = size * (0.5 + Math.random() * 0.7);
      p.sprite.tint = color;
      p.sprite.visible = true;
      this.active.push(p);
    }
  }

  /** Particles spawned along a rectangle's outline (used for level-complete sweeps). */
  outline(cx: number, cy: number, half: number, color: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.pool.pop();
      if (!p) return;
      const side = i % 4;
      const t = Math.random() * 2 - 1;
      const px = side < 2 ? t * half : (side === 2 ? -half : half);
      const py = side < 2 ? (side === 0 ? -half : half) : t * half;
      const len = Math.hypot(px, py) || 1;
      const v = speed * (0.4 + Math.random() * 0.6);
      p.x = cx + px;
      p.y = cy + py;
      p.vx = (px / len) * v;
      p.vy = (py / len) * v;
      p.maxLife = 0.6 + Math.random() * 0.5;
      p.life = p.maxLife;
      p.size = 3 + Math.random() * 4;
      p.sprite.tint = color;
      p.sprite.visible = true;
      this.active.push(p);
    }
  }

  update(dt: number): void {
    const list = this.active;
    // Exponential drag, frame-rate independent.
    const drag = Math.exp(-3.2 * dt);
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        list[i] = list[list.length - 1];
        list.pop();
        this.pool.push(p);
        continue;
      }
      p.vx *= drag;
      p.vy *= drag;
      p.vy += 24 * dt; // a hint of gravity
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = p.life / p.maxLife;
      const s = p.sprite;
      s.position.set(p.x, p.y);
      s.alpha = k * k * 0.9;
      s.scale.set((p.size / 16) * (0.6 + 0.4 * k));
    }
  }

  clear(): void {
    for (const p of this.active) {
      p.sprite.visible = false;
      this.pool.push(p);
    }
    this.active.length = 0;
  }
}
