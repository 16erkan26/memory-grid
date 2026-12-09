import type { InstallState } from '../ui/pages/HomePage';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * "Install as an app" for every browser that supports it:
 * - Chrome / Edge / Samsung Internet (Android & desktop): the native install prompt
 *   (`beforeinstallprompt`), offered from a button.
 * - iOS / iPadOS Safari: no prompt exists, so the user is shown the Share → "Add to
 *   Home Screen" steps instead.
 * - Already running as an installed app, or opened from a local file: nothing to offer.
 */
export class InstallManager {
  private deferred: BeforeInstallPromptEvent | null = null;
  private installed = false;
  onChange: (() => void) | null = null;

  constructor() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferred = e as BeforeInstallPromptEvent;
      this.onChange?.();
    });
    window.addEventListener('appinstalled', () => {
      this.installed = true;
      this.deferred = null;
      this.onChange?.();
    });
  }

  get standalone(): boolean {
    const nav = navigator as unknown as { standalone?: boolean };
    return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
  }

  get state(): InstallState {
    if (this.installed || this.standalone || location.protocol === 'file:') return 'none';
    if (this.deferred) return 'prompt';
    if (isIOSSafari()) return 'ios';
    return 'none';
  }

  async prompt(): Promise<boolean> {
    const e = this.deferred;
    if (!e) return false;
    this.deferred = null;
    await e.prompt();
    const choice = await e.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
    if (choice.outcome === 'accepted') this.installed = true;
    this.onChange?.();
    return choice.outcome === 'accepted';
  }
}

function isIOSSafari(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  // Chrome (CriOS), Firefox (FxiOS) and Edge (EdgiOS) on iOS cannot add to the home screen the same way.
  return ios && !/CriOS|FxiOS|EdgiOS/.test(ua);
}
