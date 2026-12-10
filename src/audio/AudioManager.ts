/**
 * Fully procedural sound design on the Web Audio API: no audio files, no licensing risk.
 *
 * Signal chain: voices → master gain → (dry + small generated reverb) → compressor → out.
 * The context is created lazily and unlocked on the first user gesture, which is what
 * iOS Safari requires. Every method is a no-op when muted or when Web Audio is missing.
 */

/**
 * C-major scale from C3 to D5: every tile has its own pitch, all in a warm middle register
 * (highest fundamental 587 Hz) so nothing sounds shrill on small phone speakers.
 */
const TILE_MIDI = [48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74];
const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

type Ctx = AudioContext;

export type SoundPack = 'soft' | 'glass' | 'wood' | 'piano' | 'crystal';

/** Voice of each sound pack: all short and soft, none of them shrill. */
const PACKS: Record<SoundPack, { wave: OscillatorType; partial: number; partialAmp: number; decay: number; cutoff: number; octave: number; third?: number; thirdAmp?: number }> = {
  // Felt mallet on a wooden key (the original voice).
  soft: { wave: 'sine', partial: 2, partialAmp: 0.3, decay: 1, cutoff: 1700, octave: 1 },
  // Small glass bell: inharmonic partial, a little longer ring, still filtered.
  glass: { wave: 'sine', partial: 2.76, partialAmp: 0.14, decay: 1.6, cutoff: 2300, octave: 1 },
  // Hollow wood block: an octave lower, very short and dry.
  wood: { wave: 'triangle', partial: 3, partialAmp: 0.12, decay: 0.7, cutoff: 1200, octave: 0.5 },
  // Soft upright piano: harmonic partials 2 and 3, a longer, warm decay.
  piano: { wave: 'triangle', partial: 2, partialAmp: 0.22, decay: 2.1, cutoff: 2000, octave: 1, third: 3, thirdAmp: 0.08 },
  // Crystal: a pure tone with a faint high inharmonic shimmer, kept well filtered.
  crystal: { wave: 'sine', partial: 4.07, partialAmp: 0.07, decay: 2.4, cutoff: 2800, octave: 1, third: 2, thirdAmp: 0.12 },
};

export class AudioManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private enabled = true;
  private unlocked = false;
  private volume = 0.8;
  private noiseBuf: AudioBuffer | null = null;
  /** Ambient drone: wanted state and the live voice graph. */
  private ambientWanted = { on: false, layers: 1 };
  private ambient: { out: GainNode; nodes: AudioScheduledSourceNode[]; layers: number } | null = null;
  private pack = PACKS.soft;

  setPack(p: SoundPack): void {
    this.pack = PACKS[p] ?? PACKS.soft;
  }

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

  private applyGain(): void {
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      // Perceptual curve: the slider feels even from quiet to loud.
      this.master.gain.setTargetAtTime(this.enabled ? this.volume * this.volume : 0, t, 0.02);
    }
  }

  /** Master volume 0…1. */
  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.applyGain();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.applyGain();
    if (!on) this.stopAmbient();
    else this.syncAmbient();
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

  /**
   * Build the (suspended) audio graph ahead of time, while nothing else is happening, so the
   * first touch only has to resume it instead of building it in the middle of a swipe.
   */
  prepare(): void {
    if (this.ctx || this.suspendedByPage || !this.enabled) return;
    try {
      this.build();
      // Stay silent until the player touches something, as before.
      const ctx = this.ctx as AudioContext | null;
      if (!this.unlocked && ctx) void ctx.suspend().catch(() => undefined);
    } catch {
      /* Audio unsupported: stay silent. */
    }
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
    // Brick-wall style limiter after the bus compressor: nothing can ever clip.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    comp.connect(limiter);
    limiter.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume * this.volume : 0;
    this.master.connect(comp);

    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(this.master);

    // Small, dark generated room so tones have air without sounding wet.
    const convolver = ctx.createConvolver();
    convolver.buffer = this.makeImpulse(ctx, 0.7, 4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.1;
    this.reverbSend.connect(convolver);
    convolver.connect(lp);
    lp.connect(this.master);
    this.syncAmbient();
  }

  private noise(ctx: Ctx): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 1);
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
    return b;
  }

  /** Short filtered noise burst (wrong answer, whoosh). */
  private noiseBurst(when: number, dur: number, gain: number, type: BiquadFilterType, f0: number, f1: number, q = 0.8): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, when);
    f.frequency.exponentialRampToValueAtTime(f1, when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.bus!);
    src.start(when, Math.random() * 0.5);
    src.stop(when + dur + 0.02);
  }

  /** Low sine "thump" (sub hit; also the best-effort haptic where vibration is missing). */
  private sub(when: number, freq: number, dur: number, gain: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.6, when);
    o.frequency.exponentialRampToValueAtTime(freq, when + Math.min(0.05, dur * 0.3));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g);
    g.connect(this.bus!);
    o.start(when);
    o.stop(when + dur + 0.02);
  }

  /**
   * Best-effort haptic for iOS Safari (no Vibration API): a very short, very low thump.
   * `strength` 1 = light … 3 = heavy.
   */
  thump(strength = 1): void {
    const t = this.now();
    if (t === null) return;
    this.sub(t, 58, 0.05 + strength * 0.015, 0.1 + strength * 0.05);
  }

  /** Soft filtered-noise whoosh for sheets and panels. */
  whoosh(open = true): void {
    const t = this.now();
    if (t === null) return;
    this.noiseBurst(t, open ? 0.26 : 0.18, 0.035, 'bandpass', open ? 500 : 1600, open ? 1800 : 600, 0.9);
  }

  // ---- ambient drone ------------------------------------------------------------------
  /**
   * Ambient bed during play: a 55 Hz filtered sine around −32 dB, plus one layer per
   * unlocked chapter (fifth, shimmer, slow pulse, air). Fades in and out, never clicks.
   */
  setAmbient(on: boolean, layers = 1): void {
    this.ambientWanted = { on, layers: Math.max(1, Math.min(5, layers)) };
    this.syncAmbient();
  }

  private syncAmbient(): void {
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const want = this.ambientWanted;
    if (!want.on || !this.enabled) {
      this.stopAmbient();
      return;
    }
    if (this.ambient && this.ambient.layers === want.layers) return;
    this.stopAmbient();
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(1, t + 2.2);
    out.connect(this.bus);
    const nodes: AudioScheduledSourceNode[] = [];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    lp.connect(out);
    const tone = (freq: number, db: number, dest: AudioNode = lp): GainNode => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = Math.pow(10, db / 20);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      nodes.push(o);
      return g;
    };
    const lfo = (rate: number, depth: number, param: AudioParam): void => {
      const o = ctx.createOscillator();
      o.frequency.value = rate;
      const g = ctx.createGain();
      g.gain.value = depth;
      o.connect(g);
      g.connect(param);
      o.start(t);
      nodes.push(o);
    };
    // 1 Signal: the 55 Hz bed with a slow breathing filter.
    tone(55, -32);
    tone(55.4, -40);
    lfo(0.045, 60, lp.frequency);
    // 2 Echo: a soft fifth.
    if (want.layers >= 2) tone(82.4, -40);
    // 3 Refraction: a faint high shimmer with slow tremolo.
    if (want.layers >= 3) {
      const g = tone(659.3, -56, out);
      lfo(0.13, Math.pow(10, -60 / 20), g.gain);
    }
    // 4 Depth: the bed pulses very slowly.
    if (want.layers >= 4) {
      const pulse = ctx.createGain();
      pulse.gain.value = 1;
      lfo(0.25, 0.25, pulse.gain);
      tone(41.2, -36, pulse);
      pulse.connect(lp);
    }
    // 5 Silence: band-limited air.
    if (want.layers >= 5) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise(ctx);
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.value = Math.pow(10, -50 / 20);
      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t);
      nodes.push(src);
    }
    this.ambient = { out, nodes, layers: want.layers };
  }

  private stopAmbient(): void {
    const a = this.ambient;
    if (!a || !this.ctx) return;
    this.ambient = null;
    const t = this.ctx.currentTime;
    a.out.gain.cancelScheduledValues(t);
    a.out.gain.setTargetAtTime(0.0001, t, 0.35);
    for (const n of a.nodes) n.stop(t + 2);
    window.setTimeout(() => a.out.disconnect(), 2200);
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

  /**
   * The single voice of the game: a short, soft "tick" — a sine with a gentle octave
   * overtone, a 3 ms attack (no click) and a fast exponential decay, filtered well below
   * the harsh range. Think of a felt mallet on a wooden key.
   */
  private tick(freq: number, when: number, gain: number, decay: number, send = 0.6): void {
    const ctx = this.ctx!;
    const pk = this.pack;
    freq *= pk.octave;
    decay *= pk.decay;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(gain, when + 0.003);
    out.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = pk.cutoff;
    lp.Q.value = 0.5;
    out.connect(lp);
    lp.connect(this.bus!);
    if (send > 0 && this.reverbSend) {
      const s = ctx.createGain();
      s.gain.value = send;
      lp.connect(s);
      s.connect(this.reverbSend);
    }
    const voices: Array<[number, number, number]> = [
      [1, 1, decay],
      [pk.partial, pk.partialAmp, decay * 0.45], // overtone that dies away first
    ];
    if (pk.third) voices.push([pk.third, pk.thirdAmp ?? 0.1, decay * 0.3]);
    for (const [ratio, amp, d] of voices) {
      const o = ctx.createOscillator();
      o.type = ratio === 1 ? pk.wave : 'sine';
      o.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + d);
      o.connect(g);
      g.connect(out);
      o.start(when);
      o.stop(when + decay + 0.02);
    }
  }

  private now(): number | null {
    const ctx = this.ready();
    return ctx ? ctx.currentTime + 0.001 : null;
  }

  /** Tiles on the current board (pitches are spread over the same scale for every size). */
  boardTiles = 16;

  private pitch(tile: number): number {
    const n = Math.max(1, this.boardTiles);
    const i = Math.min(TILE_MIDI.length - 1, Math.floor((tile * TILE_MIDI.length) / n));
    return mtof(TILE_MIDI[i]);
  }

  /** Each tile has its own pitch. */
  tileOpen(tile: number): void {
    const t = this.now();
    if (t === null) return;
    this.tick(this.pitch(tile), t, 0.42, 0.16);
  }

  /** Barely-there soft release. */
  tileClose(tile: number): void {
    const t = this.now();
    if (t === null) return;
    this.tick(this.pitch(tile) * 0.75, t, 0.05, 0.05, 0);
  }

  /**
   * The tile's own tick followed by a soft answer note. The answer climbs a major scale
   * as the streak of correct picks grows (one step every 3 picks, up to an octave), so a
   * long streak is heard as a gently rising line.
   */
  correct(tile: number, streak = 0): void {
    const t = this.now();
    if (t === null) return;
    const f = this.pitch(tile);
    const steps = [0, 2, 4, 5, 7, 9, 11, 12];
    const up = steps[Math.min(steps.length - 1, Math.floor(Math.max(0, streak - 1) / 3))];
    this.tick(f, t, 0.38, 0.14);
    this.tick(f * 1.5 * Math.pow(2, up / 12), t + 0.06, 0.18, 0.12);
  }

  /** A low, rounded "bonk" that sinks — clear, but never harsh. */
  wrong(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.001;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.2, t + 0.006);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    out.connect(lp);
    lp.connect(this.bus!);
    for (const [f, amp] of [
      [196, 1],
      [185, 0.7],
      [392, 0.18],
    ]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.78, t + 0.22);
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.3);
    }
    // Filtered noise burst + sub thump give the mistake weight without harshness.
    this.noiseBurst(t, 0.16, 0.05, 'lowpass', 1400, 300, 0.7);
    this.sub(t, 52, 0.3, 0.32);
  }

  /**
   * Level complete: a short four-note phrase. Each level moves it to the next chord of a
   * I–IV–V–vi cycle, so consecutive levels sound like a small melody, never the same jingle.
   */
  levelUp(level = 1): void {
    const t = this.now();
    if (t === null) return;
    const roots = [60, 65, 67, 57];
    const r = roots[(Math.max(1, level) - 1) % roots.length];
    const minor = r === 57;
    const phrase = [r, r + (minor ? 3 : 4), r + 7, r + 12];
    phrase.forEach((m, i) => this.tick(mtof(m), t + i * 0.07, i === 3 ? 0.26 : 0.22, i === 3 ? 0.3 : 0.16));
  }

  /** Two soft ticks: "ready, go". */
  gameStart(): void {
    const t = this.now();
    if (t === null) return;
    this.tick(mtof(55), t, 0.2, 0.14);
    this.tick(mtof(60), t + 0.11, 0.24, 0.18);
  }

  /** Badge, quest or player level: a soft rising arpeggio. */
  reward(): void {
    const t = this.now();
    if (t === null) return;
    [64, 67, 71, 76].forEach((m, i) => this.tick(mtof(m), t + i * 0.085, 0.22, 0.22));
  }

  /** Timed mode: a very quiet low tick for each of the last seconds. */
  clockTick(): void {
    const t = this.now();
    if (t === null) return;
    this.tick(mtof(52), t, 0.12, 0.05, 0);
  }

  /** Short, quiet UI tick. */
  uiTap(): void {
    const t = this.now();
    if (t === null) return;
    this.tick(mtof(69), t, 0.2, 0.06, 0);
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
