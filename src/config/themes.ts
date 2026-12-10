/**
 * Design tokens for every theme. One object drives the DOM (CSS custom properties), the
 * PixiJS tiles (procedural textures + tints) and the GLSL background, so a theme switch
 * changes every screen consistently — not just the board.
 */
export type ThemeId = 'obsidian' | 'midnight' | 'arctic' | 'violet' | 'solar' | 'light' | 'contrast';

type RGB = [number, number, number];

export interface Theme {
  id: ThemeId;
  /** Player level that unlocks the theme (1 = available from the start). */
  unlockLevel: number;
  dark: boolean;
  css: {
    bg: string;
    bg2: string;
    surface: string;
    surface2: string;
    text: string;
    text2: string;
    text3: string;
    accent: string;
    accent2: string;
    accent3: string;
    onAccent: string;
    success: string;
    warning: string;
    error: string;
    hairline: string;
    hairlineStrong: string;
  };
  scene: {
    top: RGB;
    bottom: RGB;
    lightA: RGB;
    lightB: RGB;
    focus: RGB;
    vignette: number;
    lightGain: number;
  };
  tile: {
    face: [string, string, string];
    border: [string, string, string];
    sideDark: number;
    sideLight: number;
    /** Colour of a lit (active) tile. */
    active: number;
    /** Order number printed on a lit tile. */
    number: number;
    shadow: string;
    sheen: number;
    frost: number;
  };
  success: number;
  error: number;
}

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const darkCss = (accent: string, accent2: string, accent3: string, bg: string, bg2: string, surface: string, surface2: string) => ({
  bg,
  bg2,
  surface,
  surface2,
  text: '#F4F7FA',
  text2: '#8996A7',
  text3: '#5F6B7B',
  accent,
  accent2,
  accent3,
  onAccent: '#04130F',
  success: '#55DDA5',
  warning: '#FFB85C',
  error: '#FF647C',
  hairline: 'rgba(255,255,255,0.07)',
  hairlineStrong: 'rgba(255,255,255,0.13)',
});

export const THEMES: Record<ThemeId, Theme> = {
  obsidian: {
    id: 'obsidian',
    unlockLevel: 1,
    dark: true,
    css: { ...darkCss('#1FF7CB', '#12DDB6', '#5FDCFF', '#03090C', '#071619', '#091B20', '#0D262C'), text2: '#9DB0BC', hairline: 'rgba(90,255,225,0.13)', hairlineStrong: 'rgba(110,255,230,0.2)' },
    scene: {
      top: hex('#08141A'),
      bottom: hex('#04090D'),
      lightA: [0.3, 0.85, 0.8],
      lightB: [0.35, 0.7, 0.95],
      focus: [0.35, 0.95, 0.8],
      vignette: 0.55,
      lightGain: 1,
    },
    tile: {
      face: ['#1A2533', '#141D29', '#101821'],
      border: ['rgba(140,170,190,0.75)', '#2A3747', 'rgba(36,48,62,0.9)'],
      sideDark: 0x04070b,
      sideLight: 0x1b2635,
      active: 0x3df2d0,
      number: 0x05261d,
      shadow: 'rgba(0,0,0,0.9)',
      sheen: 1,
      frost: 6,
    },
    success: 0x55dda5,
    error: 0xff647c,
  },
  midnight: {
    id: 'midnight',
    unlockLevel: 1,
    dark: true,
    css: { ...darkCss('#7C95FF', '#5A76FF', '#A9BBFF', '#070A16', '#0C1128', '#121937', '#172045'), onAccent: '#070B1F' },
    scene: {
      top: hex('#0C1128'),
      bottom: hex('#070A16'),
      lightA: [0.45, 0.55, 1],
      lightB: [0.6, 0.5, 0.95],
      focus: [0.5, 0.6, 1],
      vignette: 0.55,
      lightGain: 1,
    },
    tile: {
      face: ['#1A2246', '#141B3A', '#10162F'],
      border: ['rgba(150,165,230,0.7)', '#28315C', 'rgba(36,44,84,0.9)'],
      sideDark: 0x04061a,
      sideLight: 0x1b2350,
      active: 0x8ea3ff,
      number: 0x0a1040,
      shadow: 'rgba(0,0,10,0.9)',
      sheen: 1,
      frost: 6,
    },
    success: 0x55dda5,
    error: 0xff647c,
  },
  arctic: {
    id: 'arctic',
    unlockLevel: 3,
    dark: true,
    css: { ...darkCss('#69D9F2', '#36C2E8', '#C2F1FB', '#061117', '#0A1B24', '#0F2531', '#13303E'), onAccent: '#032029' },
    scene: {
      top: hex('#0A1B24'),
      bottom: hex('#061117'),
      lightA: [0.45, 0.85, 1],
      lightB: [0.75, 0.9, 1],
      focus: [0.5, 0.88, 1],
      vignette: 0.5,
      lightGain: 1,
    },
    tile: {
      face: ['#17303D', '#122733', '#0E1F29'],
      border: ['rgba(170,225,240,0.75)', '#21414F', 'rgba(30,56,68,0.9)'],
      sideDark: 0x020b10,
      sideLight: 0x173341,
      active: 0x7fe3f7,
      number: 0x03262f,
      shadow: 'rgba(0,4,8,0.9)',
      sheen: 1.2,
      frost: 5,
    },
    success: 0x55dda5,
    error: 0xff647c,
  },
  violet: {
    id: 'violet',
    unlockLevel: 5,
    dark: true,
    css: { ...darkCss('#B48CFF', '#9161FF', '#E3B0FF', '#0B0814', '#140E24', '#1B1431', '#21193C'), onAccent: '#180A33' },
    scene: {
      top: hex('#140E24'),
      bottom: hex('#0B0814'),
      lightA: [0.75, 0.5, 1],
      lightB: [1, 0.5, 0.85],
      focus: [0.72, 0.55, 1],
      vignette: 0.55,
      lightGain: 1,
    },
    tile: {
      face: ['#251C3E', '#1D1633', '#18122A'],
      border: ['rgba(200,170,245,0.7)', '#372A58', 'rgba(48,36,78,0.9)'],
      sideDark: 0x07040f,
      sideLight: 0x261d42,
      active: 0xbf9cff,
      number: 0x1d0b40,
      shadow: 'rgba(4,0,10,0.9)',
      sheen: 1,
      frost: 6,
    },
    success: 0x55dda5,
    error: 0xff647c,
  },
  solar: {
    id: 'solar',
    unlockLevel: 8,
    dark: true,
    css: { ...darkCss('#FFC55C', '#FFA63D', '#FFE4A3', '#0C0A07', '#17130C', '#201A11', '#282016'), onAccent: '#2A1A02' },
    scene: {
      top: hex('#17130C'),
      bottom: hex('#0C0A07'),
      lightA: [1, 0.75, 0.4],
      lightB: [1, 0.6, 0.35],
      focus: [1, 0.78, 0.45],
      vignette: 0.55,
      lightGain: 0.95,
    },
    tile: {
      face: ['#2A2216', '#221B11', '#1B160E'],
      border: ['rgba(240,205,150,0.7)', '#3D3220', 'rgba(56,45,28,0.9)'],
      sideDark: 0x080602,
      sideLight: 0x2b2316,
      active: 0xffcb6b,
      number: 0x2e1c02,
      shadow: 'rgba(6,3,0,0.9)',
      sheen: 1,
      frost: 6,
    },
    success: 0x55dda5,
    error: 0xff647c,
  },
  light: {
    id: 'light',
    unlockLevel: 1,
    dark: false,
    css: {
      bg: '#F2F4F7',
      bg2: '#E7EBF0',
      surface: '#FFFFFF',
      surface2: '#F6F8FA',
      text: '#0E141C',
      text2: '#556170',
      text3: '#8691A0',
      accent: '#0FB98E',
      accent2: '#0A9C78',
      accent3: '#1D9FC4',
      onAccent: '#FFFFFF',
      success: '#11A36F',
      warning: '#D9861A',
      error: '#E0435C',
      hairline: 'rgba(14,20,28,0.07)',
      hairlineStrong: 'rgba(14,20,28,0.13)',
    },
    scene: {
      top: hex('#F6F8FA'),
      bottom: hex('#E6EAF0'),
      lightA: [0.6, 0.95, 0.85],
      lightB: [0.7, 0.85, 1],
      focus: [0.75, 1, 0.92],
      vignette: 0.12,
      lightGain: 0.35,
    },
    tile: {
      face: ['#FFFFFF', '#F7F9FB', '#EEF1F5'],
      border: ['rgba(255,255,255,1)', '#DCE2EA', 'rgba(196,205,216,1)'],
      sideDark: 0xaab4c1,
      sideLight: 0xd7dde5,
      active: 0x2fd3a6,
      number: 0x033a2b,
      shadow: 'rgba(40,56,80,0.45)',
      sheen: 0.4,
      frost: 3,
    },
    success: 0x18b07a,
    error: 0xe8485f,
  },
  contrast: {
    // Accessibility: maximum contrast, and feedback colours that stay distinct for the
    // common colour-vision deficiencies (blue = correct, orange = wrong; Okabe–Ito pair).
    id: 'contrast',
    unlockLevel: 1,
    dark: true,
    css: {
      bg: '#000000',
      bg2: '#0A0A0A',
      surface: '#111111',
      surface2: '#1C1C1C',
      text: '#FFFFFF',
      text2: '#D0D4DA',
      text3: '#A3A9B2',
      accent: '#FFD60A',
      accent2: '#FFC300',
      accent3: '#56B4E9',
      onAccent: '#000000',
      success: '#56B4E9',
      warning: '#FFD60A',
      error: '#FF8C1A',
      hairline: 'rgba(255,255,255,0.22)',
      hairlineStrong: 'rgba(255,255,255,0.45)',
    },
    scene: {
      top: hex('#0A0A0A'),
      bottom: hex('#000000'),
      lightA: [0.5, 0.5, 0.5],
      lightB: [0.4, 0.4, 0.45],
      focus: [0.6, 0.6, 0.6],
      vignette: 0.3,
      lightGain: 0.4,
    },
    tile: {
      face: ['#2A2A2A', '#222222', '#1A1A1A'],
      border: ['rgba(255,255,255,0.95)', '#8A8A8A', 'rgba(140,140,140,0.9)'],
      sideDark: 0x000000,
      sideLight: 0x3a3a3a,
      active: 0xffd60a,
      number: 0x000000,
      shadow: 'rgba(0,0,0,0.95)',
      sheen: 0.4,
      frost: 2,
    },
    success: 0x56b4e9,
    error: 0xff8c1a,
  },
};

export const THEME_ORDER: ThemeId[] = ['obsidian', 'midnight', 'arctic', 'violet', 'solar', 'light', 'contrast'];

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && v in THEMES;
}

/** Push a theme's tokens into CSS custom properties on <html>. */
export function applyThemeCss(theme: Theme): void {
  const root = document.documentElement;
  const c = theme.css;
  const map: Record<string, string> = {
    '--bg': c.bg,
    '--bg-2': c.bg2,
    '--surface': c.surface,
    '--surface-2': c.surface2,
    '--text': c.text,
    '--text-2': c.text2,
    '--text-3': c.text3,
    '--accent': c.accent,
    '--accent-2': c.accent2,
    '--accent-3': c.accent3,
    '--on-accent': c.onAccent,
    '--success': c.success,
    '--warning': c.warning,
    '--error': c.error,
    '--hairline': c.hairline,
    '--hairline-strong': c.hairlineStrong,
  };
  for (const [k, v] of Object.entries(map)) root.style.setProperty(k, v);
  root.dataset.theme = theme.id;
  root.classList.toggle('theme-light', !theme.dark);
  root.style.colorScheme = theme.dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', c.bg);
}
