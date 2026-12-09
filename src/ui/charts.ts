/**
 * Small, dependency-free SVG charts. Every colour comes from CSS custom properties, so the
 * charts follow the active theme. Specs: thin columns (≤ 24 px) with 4 px rounded data
 * ends on a single baseline, 2 px lines, ≥ 8 px end markers with a surface ring,
 * hairline recessive grid, sparing direct labels, a hover/tap tooltip on every mark.
 */
import { h } from './dom';

const NS = 'http://www.w3.org/2000/svg';

function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function svgRoot(w: number, hgt: number, label: string): SVGSVGElement {
  const root = s('svg', { viewBox: `0 0 ${w} ${hgt}`, width: '100%', role: 'img', 'aria-label': label });
  root.classList.add('chart-svg');
  root.style.aspectRatio = `${w} / ${hgt}`;
  return root;
}

/** Column path with a 4 px rounded top and a square base. */
function columnPath(x: number, y: number, w: number, hgt: number, r = 4): string {
  const rr = Math.min(r, w / 2, hgt);
  const b = y + hgt;
  if (hgt <= 0.5) return '';
  return `M${x},${b}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${b}Z`;
}

export interface BarDatum {
  label: string;
  value: number;
  tip: string;
}

/** Vertical columns, e.g. score per day. Labels the maximum only; the rest via tooltip. */
export function columnChart(data: BarDatum[], label: string, formatMax: (v: number) => string): SVGSVGElement {
  const W = 320;
  const H = 150;
  const top = 18;
  const bottom = 22;
  const plotH = H - top - bottom;
  const root = svgRoot(W, H, label);
  const max = Math.max(1, ...data.map((d) => d.value));
  const band = W / data.length;
  const bw = Math.min(24, band * 0.56);
  const maxIdx = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);

  // Hairline grid at 50 % and baseline.
  root.append(
    s('line', { x1: 0, x2: W, y1: top + plotH / 2, y2: top + plotH / 2, class: 'chart-grid' }),
    s('line', { x1: 0, x2: W, y1: top + plotH, y2: top + plotH, class: 'chart-axis' }),
  );
  data.forEach((d, i) => {
    const hgt = (d.value / max) * plotH;
    const x = band * i + (band - bw) / 2;
    const y = top + plotH - hgt;
    const p = columnPath(x, y, bw, hgt);
    if (p) root.append(s('path', { d: p, class: d.value > 0 ? 'chart-bar' : 'chart-bar zero' }));
    const t = s('text', { x: band * i + band / 2, y: H - 6, class: 'chart-tick', 'text-anchor': 'middle' });
    t.textContent = d.label;
    root.append(t);
    // Hit target: the whole band, taller than the mark.
    const hit = s('rect', { x: band * i, y: 0, width: band, height: H - bottom, class: 'chart-hit' });
    hit.dataset.tip = d.tip;
    root.append(hit);
  });
  if (data[maxIdx].value > 0) {
    const hgt = (data[maxIdx].value / max) * plotH;
    const lbl = s('text', { x: band * maxIdx + band / 2, y: top + plotH - hgt - 6, class: 'chart-value', 'text-anchor': 'middle' });
    lbl.textContent = formatMax(data[maxIdx].value);
    root.append(lbl);
  }
  return root;
}

export interface LinePoint {
  label: string;
  /** null = no data that day (gap in the line). */
  value: number | null;
  tip: string;
}

/** Single-series line with gaps, a 10 % area wash and an end marker. Domain is [min, max]. */
export function lineChart(points: LinePoint[], label: string, min: number, max: number, tickFmt: (v: number) => string, every = 5): SVGSVGElement {
  const W = 320;
  const H = 150;
  const top = 14;
  const bottom = 22;
  const left = 30;
  const right = 10;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const root = svgRoot(W, H, label);
  const x = (i: number): number => left + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number): number => top + plotH - ((v - min) / Math.max(1e-9, max - min)) * plotH;

  for (const v of [min, (min + max) / 2, max]) {
    root.append(s('line', { x1: left, x2: W - right, y1: y(v), y2: y(v), class: v === min ? 'chart-axis' : 'chart-grid' }));
    const t = s('text', { x: left - 6, y: y(v) + 3.5, class: 'chart-tick', 'text-anchor': 'end' });
    t.textContent = tickFmt(v);
    root.append(t);
  }
  // Segments between consecutive known points.
  const segs: Array<Array<[number, number]>> = [];
  let cur: Array<[number, number]> = [];
  points.forEach((p, i) => {
    if (p.value === null) {
      if (cur.length) segs.push(cur);
      cur = [];
    } else cur.push([x(i), y(p.value)]);
  });
  if (cur.length) segs.push(cur);
  for (const seg of segs) {
    if (seg.length > 1) {
      const d = seg.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');
      const base = y(min);
      root.append(s('path', { d: `${d}L${seg[seg.length - 1][0].toFixed(1)},${base}L${seg[0][0].toFixed(1)},${base}Z`, class: 'chart-area' }));
      root.append(s('path', { d, class: 'chart-line' }));
    } else {
      root.append(s('circle', { cx: seg[0][0], cy: seg[0][1], r: 3, class: 'chart-dot small' }));
    }
  }
  points.forEach((p, i) => {
    if (i % every === 0 || i === points.length - 1) {
      const t = s('text', { x: x(i), y: H - 6, class: 'chart-tick', 'text-anchor': i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle' });
      t.textContent = p.label;
      root.append(t);
    }
    const hit = s('rect', { x: x(i) - plotW / points.length / 2, y: 0, width: plotW / points.length, height: H - bottom, class: 'chart-hit' });
    hit.dataset.tip = p.tip;
    root.append(hit);
  });
  // End marker on the last known point.
  for (let i = points.length - 1; i >= 0; i--) {
    const v = points[i].value;
    if (v !== null) {
      root.append(s('circle', { cx: x(i), cy: y(v), r: 4.5, class: 'chart-dot' }));
      break;
    }
  }
  return root;
}

export interface HeatCell {
  date: string;
  value: number;
  tip: string;
  future: boolean;
}

/**
 * Calendar heatmap: columns are weeks (oldest → newest), rows Monday → Sunday.
 * Sequential single-hue scale in 5 steps (0 = empty surface).
 */
export function heatmap(weeks: HeatCell[][], label: string, rowLabels: string[]): SVGSVGElement {
  const cell = 18;
  const gap = 4;
  const left = 22;
  const W = left + weeks.length * (cell + gap);
  const H = 7 * (cell + gap);
  const root = svgRoot(W, H, label);
  const max = Math.max(1, ...weeks.flat().map((c) => c.value));
  rowLabels.forEach((l, r) => {
    if (r % 2 === 1) return;
    const t = s('text', { x: 0, y: r * (cell + gap) + cell - 5, class: 'chart-tick' });
    t.textContent = l;
    root.append(t);
  });
  weeks.forEach((col, c) => {
    col.forEach((d, r) => {
      if (d.future) return;
      const step = d.value <= 0 ? 0 : Math.min(4, Math.ceil((d.value / max) * 4));
      const rect = s('rect', { x: left + c * (cell + gap), y: r * (cell + gap), width: cell, height: cell, rx: 4, class: `heat heat-${step}` });
      rect.dataset.tip = d.tip;
      root.append(rect);
    });
  });
  return root;
}

/**
 * Board heat map: one square per tile of an n×n board, shaded by miss rate on the same
 * sequential ramp as the activity calendar. Tiles never shown stay empty (outline only);
 * the rate is printed in each square, so the colour is never the only cue.
 */
export function tileGrid(n: number, cells: Array<{ rate: number | null; tip: string; label: string }>, label: string): SVGSVGElement {
  const size = 240;
  const gap = 6;
  const cell = (size - gap * (n - 1)) / n;
  const root = svgRoot(size, size, label);
  cells.forEach((c, i) => {
    const x = (i % n) * (cell + gap);
    const y = Math.floor(i / n) * (cell + gap);
    const step = c.rate === null ? -1 : c.rate <= 0 ? 0 : c.rate < 0.1 ? 1 : c.rate < 0.2 ? 2 : c.rate < 0.35 ? 3 : 4;
    const rect = s('rect', { x, y, width: cell, height: cell, rx: Math.min(8, cell * 0.18), class: step < 0 ? 'heat heat-none' : `heat heat-${step}` });
    rect.dataset.tip = c.tip;
    root.append(rect);
    if (c.rate !== null && n <= 5) {
      const txt = s('text', { x: x + cell / 2, y: y + cell / 2 + 4, class: `tile-rate${step >= 3 ? ' strong' : ''}`, 'text-anchor': 'middle' });
      txt.textContent = c.label;
      txt.dataset.tip = c.tip;
      root.append(txt);
    }
  });
  return root;
}

/** Accuracy ring gauge with the value in the middle. */
export function ringGauge(ratio: number | null, center: string, label: string): SVGSVGElement {
  const S = 120;
  const r = 50;
  const c = 2 * Math.PI * r;
  const root = svgRoot(S, S, label);
  root.append(s('circle', { cx: S / 2, cy: S / 2, r, class: 'ring-track' }));
  if (ratio !== null) {
    const arc = s('circle', {
      cx: S / 2,
      cy: S / 2,
      r,
      class: 'ring-value',
      'stroke-dasharray': `${(c * Math.max(0, Math.min(1, ratio))).toFixed(1)} ${c.toFixed(1)}`,
      transform: `rotate(-90 ${S / 2} ${S / 2})`,
    });
    root.append(arc);
  }
  const t = s('text', { x: S / 2, y: S / 2 + 7, class: 'ring-text', 'text-anchor': 'middle' });
  t.textContent = center;
  root.append(t);
  return root;
}

export interface HBarRow {
  label: string;
  value: number;
  display: string;
  tip: string;
}

/** Horizontal bars (mode comparison): row label, a thin bar, the value at the tip. */
export function hbars(rows: HBarRow[]): HTMLElement {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const list = h('div', { class: 'hbars', role: 'list' });
  for (const r of rows) {
    const fill = h('i', { class: 'hbar-fill' });
    fill.style.width = `${(r.value / max) * 100}%`;
    const row = h('div', { class: 'hbar-row', role: 'listitem', 'data-tip': r.tip }, h('span', { class: 'hbar-label' }, r.label), h('span', { class: 'hbar-track' }, fill), h('span', { class: 'hbar-value' }, r.display));
    list.append(row);
  }
  return list;
}

/** Simple data table (the accessible / exact view of a chart). */
export function dataTable(head: string[], rows: string[][]): HTMLElement {
  const thead = h('thead', {}, h('tr', {}, ...head.map((c) => h('th', { scope: 'col' }, c))));
  const tbody = h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((c) => h('td', {}, c)))));
  return h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' }, thead, tbody));
}

/**
 * One floating tooltip per container: hover on desktop, tap on touch screens. Any element
 * with `data-tip` inside the container is a target.
 */
export function attachTooltip(container: HTMLElement): void {
  const tip = h('div', { class: 'chart-tip', role: 'tooltip' });
  container.append(tip);
  let active: Element | null = null;
  const show = (target: Element, cx: number, cy: number): void => {
    const text = (target as HTMLElement).dataset.tip;
    if (!text) return hide();
    active?.classList.remove('tip-on');
    active = target;
    target.classList.add('tip-on');
    tip.textContent = text;
    const box = container.getBoundingClientRect();
    tip.classList.add('visible');
    const tw = tip.offsetWidth;
    const x = Math.max(4, Math.min(box.width - tw - 4, cx - box.left - tw / 2));
    const y = Math.max(0, cy - box.top - tip.offsetHeight - 12);
    tip.style.transform = `translate(${x}px, ${y}px)`;
  };
  const hide = (): void => {
    active?.classList.remove('tip-on');
    active = null;
    tip.classList.remove('visible');
  };
  container.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const target = (e.target as Element).closest('[data-tip]');
    if (target && container.contains(target)) show(target, e.clientX, e.clientY);
    else hide();
  });
  container.addEventListener('pointerleave', hide);
  container.addEventListener('click', (e) => {
    const target = (e.target as Element).closest('[data-tip]');
    if (target && container.contains(target) && target !== active) show(target, (e as MouseEvent).clientX, (e as MouseEvent).clientY);
    else hide();
  });
}
