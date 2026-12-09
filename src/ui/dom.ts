type Attrs = Record<string, string | number | boolean | undefined>;
type Child = Node | string | null | undefined | false;

/** Tiny DOM builder: h('button', { class: 'btn' }, 'Play'). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'text') el.textContent = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(c));
  }
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Minimal line icons (24×24, stroke-based, one consistent 1.7 px weight). */
const ICONS: Record<string, string> = {
  stats: 'M5 20V11M12 20V5M19 20v-6',
  settings:
    'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM19.4 13.5l1.6 1.2-1.8 3.1-1.9-.6a7.4 7.4 0 0 1-2 1.2l-.4 2h-3.6l-.4-2a7.4 7.4 0 0 1-2-1.2l-1.9.6-1.8-3.1 1.6-1.2a7.6 7.6 0 0 1 0-3l-1.6-1.2 1.8-3.1 1.9.6a7.4 7.4 0 0 1 2-1.2l.4-2h3.6l.4 2a7.4 7.4 0 0 1 2 1.2l1.9-.6 1.8 3.1-1.6 1.2a7.6 7.6 0 0 1 0 3Z',
  pause: 'M9 6v12M15 6v12',
  mirror: 'M12 3v18M8 7 4 12l4 5M16 7l4 5-4 5',
  grow: 'M4 20h4v-4H4v4ZM4 13h7v7M4 8.5h11.5V20M4 4h16v16',
  relax: 'M3 14c2.5-2.5 4.5-2.5 7 0s4.5 2.5 7 0 3-1.5 4-1M3 9c2.5-2.5 4.5-2.5 7 0s4.5 2.5 7 0 3-1.5 4-1',
  practice: 'M6.5 8v8M17.5 8v8M3.5 10v4M20.5 10v4M6.5 12h11',
  download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  textsize: 'M4 18 8.5 6 13 18M5.6 14h5.8M15 18l2.8-7.5 2.7 7.5M15.9 16h3.8',
  access: 'M12 6.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2ZM5 8.5l7 1.5 7-1.5M12 10v4.5M12 14.5 9 21M12 14.5l3 6.5',
  close: 'M6 6l12 12M18 6L6 18',
  precision: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  ghost: 'M5.5 20.5V11a6.5 6.5 0 0 1 13 0v9.5l-2.2-1.6-2.1 1.6-2.2-1.6-2.2 1.6-2.1-1.6-2.2 1.6ZM9.5 11.5v.5M14.5 11.5v.5',
  deep: 'M12 3.5 3.5 8 12 12.5 20.5 8 12 3.5ZM3.5 12 12 16.5 20.5 12M3.5 16 12 20.5 20.5 16',
  zen: 'M12 20.5a8.5 8.5 0 1 1 8.5-8.5M20.5 12c0 1.6-1.3 2.9-2.9 2.9S14.7 13.6 14.7 12',
  music: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  volume: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.5M12 7.6v.4',
  medal: 'M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM8.5 10 5.5 3h4l2.5 5M15.5 10l3-7h-4l-2.5 5M12 12.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3 1-2Z',
  play: 'M8 5.5v13l10.5-6.5L8 5.5Z',
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1v-7.5Z',
  replay: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.7h3.7',
  flame: 'M12 21c3.6 0 6-2.4 6-5.7 0-3.6-2.6-5.5-3.6-8.8-.3-.9-1.4-1.1-1.9-.3-.8 1.3-1 2.8-2.5 3.8C8.4 8.9 9 7.5 8.6 6.6 6.9 8.3 6 10.6 6 13.3 6 18.6 8.4 21 12 21Z',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5ZM10 20.5a2.2 2.2 0 0 0 4 0',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c1-3.7 4-5.5 7.5-5.5s6.5 1.8 7.5 5.5',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 12.01V12',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 13v4M8.5 20h7M9.5 17h5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6v-9Z',
  chevron: 'M9.5 6l6 6-6 6',
  back: 'M14.5 6l-6 6 6 6',
  reverse: 'M7 7h11M7 7l3-3M7 7l3 3M17 17H6M17 17l-3-3M17 17l-3 3',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 9v4l2.5 2M9.5 2.5h5',
  infinity: 'M12 12c-2-2.8-3.6-4-5.5-4a4 4 0 0 0 0 8c1.9 0 3.5-1.2 5.5-4Zm0 0c2 2.8 3.6 4 5.5 4a4 4 0 0 0 0-8c-1.9 0-3.5 1.2-5.5 4Z',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  calendar: 'M4.5 6.5h15V20h-15V6.5ZM4.5 10.5h15M8.5 4v4M15.5 4v4',
  grid: 'M4.5 4.5h6v6h-6v-6ZM13.5 4.5h6v6h-6v-6ZM4.5 13.5h6v6h-6v-6ZM13.5 13.5h6v6h-6v-6Z',
  star: 'M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6L12 4Z',
  bolt: 'M13 3 5.5 13.5H12L11 21l7.5-10.5H12L13 3Z',
  edit: 'M4.5 19.5h4l10-10-4-4-10 10v4ZM13 7l4 4',
  palette: 'M12 20.5a8.5 8.5 0 1 1 8.5-8.5c0 2.4-1.9 3.5-3.8 3.5H15a1.8 1.8 0 0 0-1.3 3c.6.8 0 2-1.7 2ZM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01',
  gift: 'M4.5 10h15v10h-15V10ZM3.5 7h17v3h-17V7ZM12 7v13M12 7c-1.5-3.5-5.5-3.5-5 0M12 7c1.5-3.5 5.5-3.5 5 0',
};

export function icon(name: keyof typeof ICONS | string, size = 22): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', ICONS[name] ?? '');
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '1.7');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  return svg;
}

/**
 * Button press handler with immediate feedback. Uses `click`, which fires without delay
 * on mobile because the viewport is non-scalable and touch-action is `manipulation`.
 */
export function onPress(el: HTMLElement, fn: (e: Event) => void): void {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    fn(e);
  });
}
