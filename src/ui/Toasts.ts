import { h, icon } from './dom';

/** Short, stacked notifications for badges, quests, level-ups and unlocks. */
export class Toasts {
  readonly el = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });

  show(ic: string, title: string, sub = '', tone: 'accent' | 'gold' = 'accent', delay = 0): void {
    window.setTimeout(() => {
      const item = h('div', { class: `toast tone-${tone}` }, h('span', { class: 'toast-icon' }, icon(ic, 18)), h('span', { class: 'toast-text' }, h('strong', {}, title), sub ? h('small', {}, sub) : null));
      this.el.append(item);
      while (this.el.children.length > 3) this.el.firstElementChild!.remove();
      requestAnimationFrame(() => item.classList.add('in'));
      window.setTimeout(() => {
        item.classList.remove('in');
        item.classList.add('out');
        window.setTimeout(() => item.remove(), 450);
      }, 2800);
    }, delay);
  }
}
