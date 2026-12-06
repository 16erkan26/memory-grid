/**
 * Fully procedural sound design on the Web Audio API: no audio files, no licensing risk.
 *
 * Signal chain: voices → master gain → (dry + small generated reverb) → compressor → out.
 * The context is created lazily and unlocked on the first user gesture, which is what
 * iOS Safari requires. Every method is a no-op when muted or when Web Audio is missing.
 */

/** A-minor pentatonic across two octaves: every tile has its own pitch and any order sounds musical. */
const TILE_MIDI = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93];
const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

type Ctx = AudioContext;

export class AudioManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private enabled = true;
  private unlocked = false;

  /**
   * Silent looping <audio> element. On iOS, playing real media switches the audio session
   * to "playback", so Web Audio is heard even when the ringer/silent switch is on.
   */
  private mediaKeepAlive: HTMLAudioElement | null = null;
  private suspendedByPage = false;

  constructor(enabled: boolean) {
    this.enabled = enabled;
    // Only some events count as a user activation that may start audio. On touch screens
    // `pointerdown`/`touchstart` do NOT qualify, `touchend`/`pointerup`/`click` do. We listen to
    // all of them and keep listening (it is cheap and idempotent), so audio also recovers
    // after iOS interrupts it (phone call, Siri, another app taking the audio session).
    const unlock = (): void => this.unlock();
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
      window.addEventListener(type, unlock, { capture: true, passive: true });
    }
    // Safari 17+: declare this page as media playback (ignores the silent switch).
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch {
      /* not supported */
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(on ? 1 : 0, t, 0.02);
    }
    if (on) this.unlock();
    else this.mediaKeepAlive?.pause();
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Current context state, for diagnostics ("running" means sound can be heard). */
  get state(): string {
    return this.ctx ? this.ctx.state : 'none';
  }

  /** Called on every qualifying user gesture until audio is running. */
  unlock(): void {
    if (this.suspendedByPage) return;
    try {
      if (!this.ctx) this.build();
      const ctx = this.ctx;
      if (!ctx) return;
      if (ctx.state !== 'running') {
        ctx.resume().then(
          () => {
            this.unlocked = ctx.state === 'running';
          },
          () => {
            /* not a valid gesture yet; the next one will retry */
          },
        );
        // A one-sample silent buffer fully unlocks older iOS versions.
        const b = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = b;
        src.connect(ctx.destination);
        src.start(0);
      } else {
        this.unlocked = true;
      }
      if (this.enabled) this.startKeepAlive();
    } catch {
      /* Audio unsupported: stay silent. */
    }
  }

  private startKeepAlive(): void {
    if (!isIOS()) return;
    if (!this.mediaKeepAlive) {
      const a = document.createElement('audio');
      a.src = silentWavDataUri();
      a.loop = true;
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      a.setAttribute('x-webkit-airplay', 'deny');
      a.volume = 0.0001;
      this.mediaKeepAlive = a;
    }
    if (this.mediaKeepAlive.paused) this.mediaKeepAlive.play().catch(() => undefined);
  }

  suspend(): void {
    this.suspendedByPage = true;
    this.mediaKeepAlive?.pause();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    this.suspendedByPage = false;
    if (!this.ctx || !this.unlocked) return;
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    if (this.enabled) this.startKeepAlive();
  }

  private build(): void {
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 1 : 0;
    this.master.connect(comp);

    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(this.master);

    // Small, dark generated room so tones have air without sounding wet.
    const convolver = ctx.createConvolver();
    convolver.buffer = this.makeImpulse(ctx, 1.6, 3.2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.22;
    this.reverbSend.connect(convolver);
    convolver.connect(lp);
    lp.connect(this.master);

    // Shared white-noise buffer for clicks and thumps.
    const len = Math.floor(ctx.sampleRate * 0.5);
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private makeImpulse(ctx: Ctx, seconds: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  private ready(): Ctx | null {
    if (!this.enabled || !this.ctx || !this.bus) return null;
    if (this.ctx.state !== 'running') {
      // e.g. iOS "interrupted" after a call: try to recover, skip this one sound.
      if (this.unlocked && !this.suspendedByPage) void this.ctx.resume().catch(() => undefined);
      return null;
    }
    return this.ctx;
  }

  /** Bell-like voice: a few sine partials with an exponential decay. */
  private bell(freq: number, when: number, gain: number, decay: number, partials: number[][], send = 1): void {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(gain, when + 0.006);
    out.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(12000, freq * 7), when);
    lp.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.5), when + decay);
    out.connect(lp);
    lp.connect(this.bus!);
    if (send > 0 && this.reverbSend) {
      const s = ctx.createGain();
      s.gain.value = send;
      lp.connect(s);
      s.connect(this.reverbSend);
    }
    for (const [ratio, amp] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g);
      g.connect(out);
      o.start(when);
      o.stop(when + decay + 0.05);
    }
  }

  private noiseHit(when: number, gain: number, dur: number, freq: number, q = 0.8, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.bus!);
    src.start(when);
    src.stop(when + dur + 0.02);
  }

  /** Each tile has its own pitch. */
  tileOpen(tile: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.001;
    const f = mtof(TILE_MIDI[tile % TILE_MIDI.length]);
    this.bell(f, t, 0.3, 0.9, [
      [1, 1],
      [2, 0.22],
      [3.01, 0.07],
      [4.2, 0.025],
    ]);
    this.noiseHit(t, 0.025, 0.03, 6000, 1.2);
  }

  tileClose(tile: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.001;
    const f = mtof(TILE_MIDI[tile % TILE_MIDI.length]) / 2;
    this.bell(f, t, 0.035, 0.14, [[1, 1]], 0.2);
    this.noiseHit(t, 0.012, 0.025, 1800, 0.9);
  }

  correct(tile: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.001;
    const f = mtof(TILE_MIDI[tile % TILE_MIDI.length]);
    this.bell(f, t, 0.26, 0.7, [
      [1, 1],
      [2, 0.25],
      [3.01, 0.06],
    ]);
    this.bell(f * 2, t + 0.055, 0.05, 0.45, [[1, 1]], 0.6);
  }

  wrong(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.001;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.16, t + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.45);
    out.connect(lp);
    lp.connect(this.bus!);
    for (const [f, type] of [
      [146.8, 'triangle'],
      [155.6, 'triangle'],
      [73.4, 'sine'],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.84, t + 0.45);
      o.connect(out);
      o.start(t);
      o.stop(t + 0.55);
    }
    this.noiseHit(t, 0.06, 0.09, 320, 0.7, 'lowpass');
  }

  levelUp(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    const notes = [69, 72, 76, 81];
    notes.forEach((m, i) => {
      this.bell(mtof(m), t + i * 0.075, 0.11, 0.9, [
        [1, 1],
        [2, 0.2],
        [3.01, 0.05],
      ]);
    });
    this.bell(mtof(88), t + notes.length * 0.075, 0.04, 1.2, [[1, 1]], 1);
  }

  gameStart(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.09, t + 0.25);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.exponentialRampToValueAtTime(3200, t + 0.5);
    out.connect(lp);
    lp.connect(this.bus!);
    if (this.reverbSend) lp.connect(this.reverbSend);
    for (const m of [57, 64, 69, 76]) {
      for (const det of [-5, 5]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = mtof(m);
        o.detune.value = det;
        o.connect(out);
        o.start(t);
        o.stop(t + 1.35);
      }
    }
  }

  /** Short, quiet UI click. */
  uiTap(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.001;
    this.noiseHit(t, 0.05, 0.035, 2600, 1.4);
    this.bell(1320, t, 0.025, 0.08, [[1, 1]], 0);
  }
}

function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

let silentUri = '';
/** 0.5 s of silent 8 kHz mono 8-bit PCM WAV as a data URI (generated, no asset file). */
function silentWavDataUri(): string {
  if (silentUri) return silentUri;
  const samples = 4000;
  const buf = new Uint8Array(44 + samples);
  const dv = new DataView(buf.buffer);
  const str = (o: number, t: string): void => {
    for (let i = 0; i < t.length; i++) buf[o + i] = t.charCodeAt(i);
  };
  str(0, 'RIFF');
  dv.setUint32(4, 36 + samples, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); // PCM
  dv.setUint16(22, 1, true); // mono
  dv.setUint32(24, 8000, true);
  dv.setUint32(28, 8000, true);
  dv.setUint16(32, 1, true);
  dv.setUint16(34, 8, true);
  str(36, 'data');
  dv.setUint32(40, samples, true);
  buf.fill(128, 44); // 8-bit silence
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  silentUri = `data:audio/wav;base64,${btoa(bin)}`;
  return silentUri;
}
