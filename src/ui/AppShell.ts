import { h, icon, onPress } from './dom';

export type TabId = 'home' | 'modes' | 'stats' | 'quests' | 'profile';

interface Page {
  el: HTMLElement;
  scroller: HTMLElement;
  render(): void;
}

/** Bottom tab navigation between the four top-level pages. */
export class AppShell {
  readonly el: HTMLElement;
  readonly tabbar: HTMLElement;
  current: TabId = 'home';
  private readonly buttons = new Map<TabId, HTMLButtonElement>();
  private readonly badgeDots = new Map<TabId, HTMLElement>();
  onChange: ((tab: TabId, prev: TabId) => void) | null = null;

  constructor(private readonly pages: Record<TabId, Page>) {
    const tabs: Array<[TabId, string]> = [
      ['home', 'home'],
      ['modes', 'grid'],
      ['stats', 'stats'],
      ['quests', 'target'],
      ['profile', 'user'],
    ];
    this.tabbar = h('nav', { class: 'tabbar', 'aria-label': 'Zihin Oyunları' });
    for (const [id, ic] of tabs) {
      const dot = h('i', { class: 'dot', hidden: true });
      const b = h('button', { class: 'tab', type: 'button', 'data-tab': id }, h('span', { class: 'tab-icon' }, icon(ic, 22), dot), h('span', { class: 'tab-label', 'data-i18n': id === 'modes' ? 'tabModes' : id }));
      onPress(b, () => this.go(id));
      this.buttons.set(id, b);
      this.badgeDots.set(id, dot);
      this.tabbar.append(b);
    }
    this.el = h('div', { class: 'shell' }, ...Object.values(pages).map((p) => p.el), this.tabbar);
    this.sync();
  }

  page(id: TabId): Page {
    return this.pages[id];
  }

  go(id: TabId): void {
    if (id === this.current) {
      this.pages[id].scroller.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const prev = this.current;
    this.current = id;
    this.pages[id].render();
    this.pages[id].scroller.scrollTop = 0;
    this.sync();
    this.onChange?.(id, prev);
  }

  setDot(id: TabId, on: boolean): void {
    this.badgeDots.get(id)!.hidden = !on;
  }

  private sync(): void {
    for (const [id, b] of this.buttons) {
      const on = id === this.current;
      b.classList.toggle('on', on);
      b.setAttribute('aria-current', on ? 'page' : 'false');
      this.pages[id].el.classList.toggle('current', on);
      this.pages[id].el.setAttribute('aria-hidden', String(!on));
    }
  }

  show(): void {
    this.el.classList.add('active');
  }

  hide(): void {
    this.el.classList.remove('active');
  }
}
