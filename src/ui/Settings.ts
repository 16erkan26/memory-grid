import type { Quality } from '../core/Renderer';
import type { Lang, Settings as SettingsData } from '../storage/SaveManager';
import { h, onPress } from './dom';
import { t, type TKey } from './i18n';
import { Sheet } from './Sheet';

export interface DevInfo {
  instantFps: number;
  averageFps: number;
  frameMs: number;
  averageMs: number;
  worstMs: number;
  refreshHz: number;
  rendersPerSec: number;
  pixelWidth: number;
  pixelHeight: number;
  resolution: number;
  backend: string;
  gpu: string;
  audio: string;
}

export interface SettingsActions {
  change(patch: Partial<SettingsData>): void;
  resetStats(): void;
  devInfo(): DevInfo;
  hapticsSupported: boolean;
  storageAvailable: boolean;
}

/** Settings sheet: sound, haptics, language, graphics quality and the developer panel. */
export class SettingsPanel {
  readonly sheet = new Sheet('settings');
  private readonly toggles = new Map<string, HTMLButtonElement>();
  private readonly segments = new Map<string, HTMLElement>();
  private readonly dev = new Map<string, HTMLElement>();
  private readonly resetBtn: HTMLButtonElement;
  private resetArmed = false;
  private devTimer = 0;

  constructor(private readonly actions: SettingsActions) {
    const body = this.sheet.body;
    const toggle = (id: keyof SettingsData, label: TKey, note?: TKey): HTMLElement => {
      const sw = h('button', { class: 'switch', role: 'switch', type: 'button', 'aria-checked': 'false' }, h('i'));
      this.toggles.set(id, sw);
      onPress(sw, () => {
        const on = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', String(on));
        this.actions.change({ [id]: on } as Partial<SettingsData>);
      });
      return h(
        'div',
        { class: 'set-row' },
        h('div', { class: 'set-label' }, h('span', { 'data-i18n': label }), note ? h('small', { 'data-i18n': note }) : null),
        sw,
      );
    };
    const segmented = <V extends string>(id: string, label: TKey, opts: Array<[V, TKey | string]>, onPick: (v: V) => void): HTMLElement => {
      const seg = h('div', { class: 'segmented', role: 'radiogroup' });
      for (const [v, key] of opts) {
        const b = h('button', { class: 'seg', type: 'button', role: 'radio', 'data-value': v });
        if (key.startsWith('@')) b.textContent = key.slice(1);
        else b.dataset.i18n = key;
        onPress(b, () => {
          this.selectSegment(id, v);
          onPick(v);
        });
        seg.appendChild(b);
      }
      this.segments.set(id, seg);
      return h('div', { class: 'set-row set-row-col' }, h('div', { class: 'set-label' }, h('span', { 'data-i18n': label })), seg);
    };

    body.append(
      h(
        'div',
        { class: 'set-group' },
        toggle('sound', 'sound'),
        toggle('haptics', 'haptics', actions.hapticsSupported ? undefined : 'hapticsUnsupported'),
      ),
      h(
        'div',
        { class: 'set-group' },
        segmented<Lang>('lang', 'language', [['tr', '@Türkçe'], ['en', '@English']], (v) => this.actions.change({ lang: v })),
        segmented<Quality>('quality', 'quality', [['auto', 'qAuto'], ['high', 'qHigh'], ['low', 'qLow']], (v) =>
          this.actions.change({ quality: v }),
        ),
      ),
    );

    const devRows: Array<[string, TKey]> = [
      ['fps', 'instantFps'],
      ['avg', 'avgFps'],
      ['ft', 'frameTime'],
      ['worst', 'worstFrame'],
      ['hz', 'refresh'],
      ['rps', 'rendersPerSec'],
      ['res', 'resolution'],
      ['backend', 'renderer'],
      ['gpu', 'gpu'],
      ['audio', 'audioState'],
    ];
    const devList = h('dl', { class: 'dev-list' });
    for (const [id, key] of devRows) {
      const v = h('dd', {}, '—');
      this.dev.set(id, v);
      devList.appendChild(h('div', {}, h('dt', { 'data-i18n': key }), v));
    }
    this.resetBtn = h('button', { class: 'btn btn-danger', type: 'button' }, h('span', { 'data-i18n': 'resetStats' }));
    onPress(this.resetBtn, () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.resetBtn.classList.add('armed');
        (this.resetBtn.firstChild as HTMLElement).textContent = t('confirmReset');
        window.setTimeout(() => this.disarm(), 3000);
        return;
      }
      this.disarm();
      this.actions.resetStats();
    });

    body.append(
      h(
        'div',
        { class: 'set-group' },
        h('p', { class: 'set-heading', 'data-i18n': 'developer' }),
        toggle('showFps', 'fpsOverlay'),
        devList,
      ),
      this.resetBtn,
    );
    if (!actions.storageAvailable) body.appendChild(h('p', { class: 'set-note', 'data-i18n': 'storageOff' }));

    this.sheet.onClose = () => this.stopDev();
  }

  private disarm(): void {
    this.resetArmed = false;
    this.resetBtn.classList.remove('armed');
    (this.resetBtn.firstChild as HTMLElement).textContent = t('resetStats');
  }

  private selectSegment(id: string, v: string): void {
    const seg = this.segments.get(id);
    if (!seg) return;
    for (const b of Array.from(seg.children) as HTMLElement[]) {
      const on = b.dataset.value === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
  }

  sync(s: Readonly<SettingsData>): void {
    for (const [id, sw] of this.toggles) sw.setAttribute('aria-checked', String(Boolean(s[id as keyof SettingsData])));
    this.selectSegment('lang', s.lang);
    this.selectSegment('quality', s.quality);
  }

  open(): void {
    this.sheet.show();
    this.refreshDev();
    this.stopDev();
    this.devTimer = window.setInterval(() => this.refreshDev(), 250);
  }

  private stopDev(): void {
    if (this.devTimer) window.clearInterval(this.devTimer);
    this.devTimer = 0;
  }

  private refreshDev(): void {
    const d = this.actions.devInfo();
    const set = (id: string, v: string): void => {
      this.dev.get(id)!.textContent = v;
    };
    set('fps', d.instantFps.toFixed(0));
    set('avg', d.averageFps.toFixed(1));
    set('ft', `${d.averageMs.toFixed(2)} ms`);
    set('worst', `${d.worstMs.toFixed(1)} ms`);
    set('hz', `${d.refreshHz} Hz`);
    set('rps', d.rendersPerSec.toFixed(0));
    set('res', `${d.pixelWidth}×${d.pixelHeight} @${d.resolution.toFixed(2)}x`);
    set('backend', d.backend);
    set('gpu', d.gpu);
    set('audio', d.audio);
  }
}
