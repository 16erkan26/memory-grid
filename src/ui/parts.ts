import type { ModeId } from '../config/modes';
import { h, icon } from './dom';
import { tk } from './i18n';

export const MODE_ICON: Record<ModeId, string> = {
  classic: 'grid',
  reverse: 'reverse',
  timed: 'timer',
  endless: 'infinity',
  visual: 'eye',
  daily: 'calendar',
  mirror: 'mirror',
  color: 'palette',
  grow: 'grow',
  relax: 'relax',
  practice: 'practice',
  precision: 'precision',
  ghost: 'ghost',
  deep: 'deep',
  zen: 'zen',
};

export const BADGE_ICON: Record<string, string> = {
  first_game: 'play',
  games_10: 'grid',
  games_100: 'grid',
  level_10: 'star',
  level_25: 'star',
  level_50: 'star',
  correct_100: 'check',
  correct_1000: 'check',
  streak_7: 'flame',
  streak_30: 'flame',
  flawless: 'bolt',
  record_breaker: 'trophy',
  grid_master: 'grow',
  practice_50: 'practice',
};

export const modeName = (m: ModeId): string => tk(`mode_${m}`);

/** Section heading with an optional trailing action. */
export function sectionHead(titleKey: string, action?: HTMLElement): HTMLElement {
  return h('div', { class: 'section-head' }, h('h2', { class: 'section-title', 'data-i18n': titleKey }, tk(titleKey)), action ?? null);
}

/** Thin progress bar; returns the element and a setter (0..1). */
export function progressBar(cls = ''): { el: HTMLElement; set: (r: number) => void } {
  const fill = h('i');
  const el = h('div', { class: `pbar ${cls}`, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, fill);
  return {
    el,
    set: (r: number) => {
      const v = Math.max(0, Math.min(1, r));
      fill.style.transform = `scaleX(${v})`;
      el.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    },
  };
}

/** Badge medallion (earned or locked). */
export function badgeMedal(id: string, earned: boolean, size = 'md'): HTMLElement {
  return h('span', { class: `medal medal-${size} ${earned ? 'earned' : 'locked'}`, 'aria-hidden': 'true' }, icon(BADGE_ICON[id] ?? 'star', size === 'sm' ? 16 : 22));
}

/** Avatar circle with the player's initial and a level ring. */
export function avatar(cls = ''): { el: HTMLElement; set: (name: string, level: number, ratio: number) => void } {
  const letter = h('span', { class: 'avatar-letter' });
  const lvl = h('span', { class: 'avatar-level' });
  const el = h('span', { class: `avatar ${cls}` }, letter, lvl);
  return {
    el,
    set: (name: string, level: number, ratio: number) => {
      letter.textContent = (name.trim()[0] ?? '·').toLocaleUpperCase();
      lvl.textContent = String(level);
      el.style.setProperty('--ring', `${Math.round(Math.max(0, Math.min(1, ratio)) * 360)}deg`);
    },
  };
}

/** Day-of-week short names, Monday first. */
export function weekdayShort(lang: string): string[] {
  const base = new Date(2024, 0, 1); // a Monday
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return d.toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-US', { weekday: 'short' }).replace('.', '');
  });
}
