import { h, icon, onPress } from './dom';

/**
 * Modal bottom sheet (phones) / centred panel (larger screens) with a dimmed, blurred
 * backdrop. Closes on backdrop tap, the close button or Escape.
 */
export class Sheet {
  readonly el: HTMLElement;
  readonly body: HTMLElement;
  private readonly titleEl: HTMLElement;
  private open = false;
  onClose: (() => void) | null = null;

  constructor(titleKey: string, closable = true) {
    this.titleEl = h('h2', { class: 'sheet-title', 'data-i18n': titleKey });
    const closeBtn = h('button', { class: 'icon-btn sheet-close', 'data-i18n-label': 'close', type: 'button' }, icon('close', 20));
    this.body = h('div', { class: 'sheet-body' });
    const panel = h(
      'div',
      { class: 'sheet-panel', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'sheet-grabber' }),
      h('div', { class: 'sheet-head' }, this.titleEl, closable ? closeBtn : null),
      this.body,
    );
    this.el = h('div', { class: 'sheet', 'aria-hidden': 'true' }, h('div', { class: 'sheet-backdrop' }), panel);
    if (closable) {
      onPress(closeBtn, () => this.hide());
      this.el.querySelector('.sheet-backdrop')!.addEventListener('click', () => this.hide());
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.open) this.hide();
      });
    }
  }

  get isOpen(): boolean {
    return this.open;
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.el.classList.add('open');
    this.el.setAttribute('aria-hidden', 'false');
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('open');
    this.el.setAttribute('aria-hidden', 'true');
    this.onClose?.();
  }
}
