/**
 * Haptic feedback via navigator.vibrate where it exists (Android Chrome). iOS Safari does
 * not implement the Vibration API, so there every call is a silent no-op, never an error.
 */
export class Haptics {
  private readonly supported: boolean;
  enabled: boolean;

  constructor(enabled: boolean) {
    this.enabled = enabled;
    this.supported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  get isSupported(): boolean {
    return this.supported;
  }

  private buzz(pattern: number | number[]): void {
    if (!this.enabled || !this.supported) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      /* Some browsers throw when called without user activation: ignore. */
    }
  }

  tap(): void {
    this.buzz(8);
  }

  correct(): void {
    this.buzz(14);
  }

  wrong(): void {
    this.buzz([35, 45, 55]);
  }

  levelUp(): void {
    this.buzz([12, 40, 12]);
  }
}
