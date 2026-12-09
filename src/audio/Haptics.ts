/**
 * Haptic feedback. navigator.vibrate where it exists (Android Chrome); iOS Safari has no
 * Vibration API, so there a very short low audio "thump" is used as a best-effort stand-in
 * (it is heard more than felt, and only plays while sound is on).
 *
 * Patterns: light 10 · medium 20 · heavy 35 · success [10,30,10] · fail [30,50,30] (ms).
 */
export class Haptics {
  private readonly supported: boolean;
  enabled: boolean;

  constructor(
    enabled: boolean,
    /** Fallback where vibration is missing: strength 1 (light) … 3 (heavy). */
    private readonly fallback?: (strength: number) => void,
  ) {
    this.enabled = enabled;
    this.supported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  get isSupported(): boolean {
    return this.supported;
  }

  private buzz(pattern: number | number[], strength: number): void {
    if (!this.enabled) return;
    if (!this.supported) {
      this.fallback?.(strength);
      return;
    }
    try {
      navigator.vibrate(pattern);
    } catch {
      /* Some browsers throw when called without user activation: ignore. */
    }
  }

  light(): void {
    this.buzz(10, 1);
  }

  medium(): void {
    this.buzz(20, 2);
  }

  heavy(): void {
    this.buzz(35, 3);
  }

  tap(): void {
    this.light();
  }

  correct(): void {
    this.buzz(20, 1);
  }

  wrong(): void {
    this.buzz([30, 50, 30], 3);
  }

  levelUp(): void {
    this.buzz([10, 30, 10], 2);
  }
}
