import type { Quality } from '../core/Renderer';
import type { Effect, Finish, Intensity, Lang, Settings as SettingsData, TextSize } from '../storage/SaveManager';
import type { InstallState } from './pages/HomePage';
import type { SoundPack } from '../audio/AudioManager';
import { THEME_ORDER, THEMES } from '../config/themes';
import { rewardLevel, type RewardKind } from '../progress/Progression';
import { h, icon, onPress } from './dom';
import { t, tf, tk, type TKey } from './i18n';
import { Sheet } from './Sheet';
import { APP_VERSION } from '../config/version';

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
  memory: string;
}

export interface SettingsActions {
  change(patch: Partial<SettingsData>): void;
  resetStats(): void;
  devInfo(): DevInfo;
  playerLevel(): number;
  autoReduced(): boolean;
  hapticsSupported: boolean;
  storageAvailable: boolean;
  install(): void;
}

/**
 * Settings: appearance (theme, tile finish, active-tile effect), motion, sound & haptics,
 * language & quality, data and the developer panel. Locked rewards are shown with the
 * player level that unlocks them and cannot be selected.
 */
export class SettingsPanel {
  readonly sheet = new Sheet('settings');
  private readonly toggles = new Map<keyof SettingsData, HTMLButtonElement>();
  private readonly segments = new Map<string, HTMLElement>();
  private readonly lockable: Array<{ el: HTMLButtonElement; kind: RewardKind; id: string }> = [];
  private readonly dev = new Map<string, HTMLElement>();
  private readonly themeGrid: HTMLElement;
  private readonly autoNote: HTMLElement;
  private readonly resetBtn: HTMLButtonElement;
  private resetArmed = false;
  private readonly installRow: HTMLElement;
  private devTimer = 0;
  private readonly volume: HTMLInputElement;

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
    const segmented = <V extends string>(id: string, label: TKey, opts: Array<[V, string]>, onPick: (v: V) => void, kind?: RewardKind): HTMLElement => {
      const seg = h('div', { class: `segmented${opts.length > 3 ? ' wrap' : ''}`, role: 'radiogroup' });
      for (const [v, key] of opts) {
        const b = h('button', { class: 'seg', type: 'button', role: 'radio', 'data-value': v });
        if (key.startsWith('@')) b.textContent = key.slice(1);
        else b.dataset.i18n = key;
        onPress(b, () => {
          if (b.disabled) return;
          this.selectSegment(id, v);
          onPick(v);
        });
        if (kind) this.lockable.push({ el: b, kind, id: v });
        seg.appendChild(b);
      }
      this.segments.set(id, seg);
      return h('div', { class: 'set-row set-row-col' }, h('div', { class: 'set-label' }, h('span', { 'data-i18n': label })), seg);
    };

    // Theme swatches.
    this.themeGrid = h('div', { class: 'theme-grid', role: 'radiogroup' });
    for (const id of THEME_ORDER) {
      const th = THEMES[id];
      const sw = h(
        'button',
        { class: 'theme-swatch', type: 'button', role: 'radio', 'data-value': id },
        h(
          'span',
          { class: 'swatch-art', 'aria-hidden': 'true', style: `background:${th.css.bg}` },
          h('i', { style: `background:${th.tile.face[1]}` }),
          h('i', { style: `background:${th.css.accent};box-shadow:0 0 10px ${th.css.accent}` }),
          h('i', { style: `background:${th.tile.face[1]}` }),
          h('i', { style: `background:${th.tile.face[1]}` }),
        ),
        h('span', { class: 'swatch-name', 'data-i18n': `theme_${id}` }),
        h('span', { class: 'swatch-lock' }, icon('lock', 12), h('span', {})),
      );
      onPress(sw, () => {
        if (sw.disabled) return;
        this.actions.change({ theme: id });
      });
      this.lockable.push({ el: sw, kind: 'theme', id });
      this.themeGrid.append(sw);
    }

    this.autoNote = h('p', { class: 'set-note', hidden: true }, t('autoReduced'));
    this.volume = h('input', { class: 'slider', type: 'range', min: 0, max: 100, step: 5, 'data-i18n-label': 'volume' });
    this.volume.addEventListener('input', () => {
      this.volume.style.setProperty('--v', `${this.volume.value}%`);
      this.actions.change({ volume: Number(this.volume.value) / 100 });
    });
    const volumeRow = h(
      'div',
      { class: 'set-row set-row-col' },
      h('div', { class: 'set-label' }, h('span', { 'data-i18n': 'volume' })),
      h('div', { class: 'slider-row' }, icon('volume', 18), this.volume),
    );
    this.installRow = h('div', { class: 'set-row', hidden: true });
    body.append(
      h('p', { class: 'set-heading', 'data-i18n': 'appearance' }),
      h(
        'div',
        { class: 'set-group' },
        h('div', { class: 'set-row set-row-col' }, h('div', { class: 'set-label' }, h('span', { 'data-i18n': 'theme' })), this.themeGrid),
        segmented<Finish>('finish', 'tileFinish', [['glass', 'finish_glass'], ['solid', 'finish_solid']], (v) => this.actions.change({ finish: v }), 'finish'),
        segmented<Effect>('effect', 'activeEffect', [['glow', 'effect_glow'], ['pulse', 'effect_pulse'], ['minimal', 'effect_minimal']], (v) => this.actions.change({ effect: v }), 'effect'),
      ),
      h('p', { class: 'set-heading', 'data-i18n': 'motion' }),
      h(
        'div',
        { class: 'set-group' },
        segmented<Intensity>('intensity', 'intensity', [['high', 'iHigh'], ['normal', 'iNormal'], ['low', 'iLow']], (v) => this.actions.change({ intensity: v })),
        toggle('reduceMotion', 'reduceMotion', 'reduceMotionNote'),
        this.autoNote,
      ),
      h('p', { class: 'set-heading', 'data-i18n': 'gameplay' }),
      h('div', { class: 'set-group' }, toggle('slowReplay', 'slowReplay', 'slowReplayNote')),
      h('p', { class: 'set-heading', 'data-i18n': 'accessibility' }),
      h(
        'div',
        { class: 'set-group' },
        segmented<TextSize>('textSize', 'textSize', [['normal', 'textNormal'], ['large', 'textLarge']], (v) => this.actions.change({ textSize: v })),
        toggle('assist', 'assist', 'assistNote'),
        h('p', { class: 'set-note', 'data-i18n': 'a11yNote' }),
        h('p', { class: 'set-note', 'data-i18n': 'keyboardHelp' }),
      ),
      h('p', { class: 'set-heading', 'data-i18n': 'soundAndHaptics' }),
      h(
        'div',
        { class: 'set-group' },
        toggle('sound', 'sound'),
        volumeRow,
        toggle('music', 'music', 'musicNote'),
        segmented<SoundPack>(
          'soundPack',
          'soundPack',
          [['soft', 'sound_soft'], ['glass', 'sound_glass'], ['wood', 'sound_wood'], ['piano', 'sound_piano'], ['crystal', 'sound_crystal']],
          (v) => this.actions.change({ soundPack: v }),
          'sound',
        ),
        toggle('haptics', 'haptics', actions.hapticsSupported ? undefined : 'hapticsUnsupported'),
      ),
      h('p', { class: 'set-heading', 'data-i18n': 'general' }),
      h(
        'div',
        { class: 'set-group' },
        segmented<Lang>('lang', 'language', [['tr', '@Türkçe'], ['en', '@English']], (v) => this.actions.change({ lang: v })),
        segmented<Quality>('quality', 'quality', [['auto', 'qAuto'], ['high', 'qHigh'], ['low', 'qLow']], (v) => this.actions.change({ quality: v })),
        this.installRow,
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
      ['mem', 'memory'],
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
      h('p', { class: 'set-heading', 'data-i18n': 'data' }),
      h('div', { class: 'set-group set-pad' }, h('p', { class: 'set-text', 'data-i18n': 'dataNote' }), this.resetBtn),
      h('p', { class: 'set-heading', 'data-i18n': 'about' }),
      h(
        'div',
        { class: 'set-group set-pad about-card' },
        h('div', { class: 'about-mark', 'aria-hidden': 'true' }, h('span', {}, 'MEMORY'), h('span', {}, 'GRID')),
        h('p', { class: 'set-text', 'data-i18n': 'aboutText' }),
        h('p', { class: 'about-version' }, h('span', { 'data-i18n': 'versionLabel' }), h('b', {}, ` v${APP_VERSION}`)),
      ),
      h('p', { class: 'set-heading', 'data-i18n': 'developer' }),
      h('div', { class: 'set-group' }, toggle('showFps', 'fpsOverlay'), devList),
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
    for (const [id, sw] of this.toggles) sw.setAttribute('aria-checked', String(Boolean(s[id])));
    this.selectSegment('lang', s.lang);
    this.selectSegment('quality', s.quality);
    this.selectSegment('finish', s.finish);
    this.selectSegment('effect', s.effect);
    this.selectSegment('intensity', s.intensity);
    this.selectSegment('soundPack', s.soundPack);
    this.selectSegment('textSize', s.textSize);
    this.volume.value = String(Math.round(s.volume * 100));
    this.volume.style.setProperty('--v', `${this.volume.value}%`);
    this.volume.disabled = !s.sound;
    for (const b of Array.from(this.themeGrid.children) as HTMLElement[]) {
      const on = b.dataset.value === s.theme;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
    // Locks.
    const lv = this.actions.playerLevel();
    for (const { el, kind, id } of this.lockable) {
      const need = rewardLevel(kind, id);
      const locked = lv < need;
      el.disabled = locked;
      el.classList.toggle('locked', locked);
      el.title = locked ? `${t('locked')} · ${tf('unlockAt', { n: need })}` : '';
      const lockLabel = el.querySelector('.swatch-lock span');
      if (lockLabel) lockLabel.textContent = tf('unlockAt', { n: need });
      if (el.classList.contains('seg')) {
        const base = tk(el.dataset.i18n ?? '');
        el.textContent = locked ? `${base} · ${need}` : base;
        if (locked) el.prepend(icon('lock', 11));
      }
    }
    this.autoNote.hidden = !this.actions.autoReduced();
  }

  /** "Install as an app" row: a button where the browser offers it, steps on iOS. */
  setInstallState(st: InstallState): void {
    this.installRow.hidden = st === 'none';
    if (st === 'none') return;
    const label = h('div', { class: 'set-label' }, h('span', {}, t('installTitle')), h('small', {}, st === 'ios' ? t('installIos') : t('installSub')));
    if (st === 'prompt') {
      const b = h('button', { class: 'btn btn-primary btn-small', type: 'button' }, icon('download', 16), h('span', {}, t('installApp')));
      onPress(b, () => this.actions.install());
      this.installRow.replaceChildren(label, b);
    } else this.installRow.replaceChildren(label);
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
    set('mem', d.memory);
  }
}
