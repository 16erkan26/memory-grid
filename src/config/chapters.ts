/**
 * Chapters: a light progression layer on top of the modes. They unlock by cumulative
 * cleared rounds (levels completed in any mode) and never gate a mode: every mode stays
 * playable from the start. A chapter tints the ambient light and the particles, adds one
 * layer to the ambient drone, and two of them add a mode feature.
 */

/** "Liquid Glass Dark" palette: the single source of truth for JS (mirrored as CSS vars). */
export const PALETTE = {
  bg0: 0x05070b,
  bg1: 0x0b0f16,
  bg2: 0x111826,
  bg3: 0x1a2333,
  ink0: 0xf4f8ff,
  ink1: 0x9aa7bc,
  ink2: 0x56637a,
  mint: 0x55f2c2,
  amber: 0xffb86b,
  rose: 0xff6b8a,
  violet: 0x8b7cff,
  white: 0xe8f1ff,
} as const;

export type ChapterId = 1 | 2 | 3 | 4 | 5;

export interface ChapterDef {
  id: ChapterId;
  /** i18n key suffix: chapter_<key>, chapterDesc_<key>. */
  key: 'signal' | 'echo' | 'refraction' | 'depth' | 'silence';
  /** Cumulative cleared rounds needed. */
  rounds: number;
  color: number;
  /** Board size the chapter is "about" (shown on the card). */
  focus: number;
}

export const CHAPTERS: readonly ChapterDef[] = [
  { id: 1, key: 'signal', rounds: 0, color: PALETTE.mint, focus: 2 },
  { id: 2, key: 'echo', rounds: 30, color: PALETTE.violet, focus: 3 },
  { id: 3, key: 'refraction', rounds: 80, color: PALETTE.amber, focus: 4 },
  { id: 4, key: 'depth', rounds: 160, color: PALETTE.rose, focus: 5 },
  { id: 5, key: 'silence', rounds: 300, color: PALETTE.white, focus: 6 },
];

/** Highest chapter reached with `rounds` cleared rounds. */
export function chapterFor(rounds: number): ChapterId {
  let id: ChapterId = 1;
  for (const c of CHAPTERS) if (rounds >= c.rounds) id = c.id;
  return id;
}

export const chapterDef = (id: number): ChapterDef => CHAPTERS[Math.max(0, Math.min(CHAPTERS.length - 1, id - 1))];

/** Chapter 4 unlocks Deep Ghost (Ghost + reverse recall). */
export const DEEP_CHAPTER = 4;
/** Chapter 5 lets Zen grow to the 6×6 board. */
export const ZEN_END_CHAPTER = 5;

export const hexCss = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
export const rgbArr = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
