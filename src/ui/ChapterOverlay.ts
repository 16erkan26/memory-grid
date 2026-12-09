import { hexCss, type ChapterDef } from '../config/chapters';
import { h, icon, onPress } from './dom';
import { t, tf, tk } from './i18n';

/**
 * Chapter complete: a rare, celebratory glass card with the chapter's medallion.
 * No confetti: the medallion settles in, its light breathes, particles drift behind it (CSS).
 */
export class ChapterOverlay {
  readonly el: HTMLElement;
  private readonly card: HTMLElement;
  private readonly medal: HTMLElement;
  private readonly kicker: HTMLElement;
  private readonly name: HTMLElement;
  private readonly desc: HTMLElement;
  private readonly btn: HTMLButtonElement;
  private lastFocus: Element | null = null;

  constructor() {
    this.medal = h('div', { class: 'medallion', 'aria-hidden': 'true' });
    this.kicker = h('p', { class: 'chapter-ov-kicker' });
    this.name = h('h2', { class: 'chapter-ov-name', id: 'chapter-ov-title' });
    this.desc = h('p', { class: 'chapter-ov-desc' });
    this.btn = h('button', { class: 'btn btn-primary', type: 'button' }, h('span', {}));
    this.card = h(
      'div',
      { class: 'chapter-ov-card glass' },
      h('div', { class: 'chapter-ov-motes', 'aria-hidden': 'true' }, ...Array.from({ length: 8 }, () => h('i'))),
      this.medal,
      this.kicker,
      this.name,
      this.desc,
      this.btn,
    );
    this.el = h('section', { class: 'chapter-ov', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'chapter-ov-title', hidden: true }, this.card);
    onPress(this.btn, () => this.hide());
    onPress(this.el, (e) => {
      if (e.target === this.el) this.hide();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.el.hidden && e.key === 'Escape') {
        e.stopPropagation();
        this.hide();
      }
    }, true);
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }

  show(c: ChapterDef): void {
    this.lastFocus = document.activeElement;
    this.el.style.setProperty('--ch', hexCss(c.color));
    this.medal.replaceChildren(h('span', { class: 'medallion-ring' }), h('b', {}, String(c.id)), icon('medal', 18));
    this.kicker.textContent = `${t('chapterUnlocked')} · ${tf('chapterN', { n: c.id })}`;
    this.name.textContent = tk(`chapter_${c.key}`);
    this.desc.textContent = tk(`chapterDesc_${c.key}`);
    (this.btn.firstChild as HTMLElement).textContent = t('chapterContinue');
    this.el.hidden = false;
    this.el.classList.remove('open');
    void this.el.offsetWidth;
    this.el.classList.add('open');
    this.btn.focus({ preventScroll: true });
  }

  hide(): void {
    if (this.el.hidden) return;
    this.el.classList.remove('open');
    this.el.classList.add('closing');
    window.setTimeout(() => {
      this.el.hidden = true;
      this.el.classList.remove('closing');
      (this.lastFocus as HTMLElement | null)?.focus?.({ preventScroll: true });
    }, 220);
  }
}
