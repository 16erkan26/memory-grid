import type { Lang } from '../storage/SaveManager';

const dict = {
  tr: {
    play: 'OYNA',
    continueRun: 'DEVAM ET',
    newGame: 'YENİ OYUN',
    lives: 'Hak',
    tryAgain: 'Tekrar dene',
    lastLife: 'Son hak',
    best: 'En İyi',
    lastLevel: 'Son Seviye',
    stats: 'İstatistikler',
    settings: 'Ayarlar',
    level: 'Seviye',
    score: 'Puan',
    watch: 'İzle',
    yourTurn: 'Sıra sende',
    perfect: 'Kusursuz',
    missed: 'Kaçırdın',
    getReady: 'Hazır ol',
    gameOver: 'Oyun Bitti',
    newBest: 'Yeni Rekor',
    playAgain: 'TEKRAR OYNA',
    mainMenu: 'ANA MENÜ',
    reached: 'Ulaşılan Seviye',
    totalScore: 'Toplam Puan',
    correct: 'Doğru',
    wrong: 'Yanlış',
    longestStreak: 'En Uzun Seri',
    bestScore: 'En İyi Rekor',
    highestLevel: 'En Yüksek Seviye',
    gamesPlayed: 'Oyun Sayısı',
    accuracy: 'İsabet',
    playTime: 'Oyun Süresi',
    streak: 'Seri',
    sound: 'Ses',
    haptics: 'Titreşim',
    hapticsUnsupported: 'Bu cihaz desteklemiyor',
    language: 'Dil',
    quality: 'Grafik Kalitesi',
    qAuto: 'Otomatik',
    qHigh: 'Yüksek',
    qLow: 'Düşük',
    developer: 'Geliştirici',
    fpsOverlay: 'FPS göstergesi',
    instantFps: 'Anlık FPS',
    avgFps: 'Ortalama FPS',
    frameTime: 'Kare süresi',
    worstFrame: 'En kötü kare',
    refresh: 'Ekran yenileme (ölçülen)',
    rendersPerSec: 'Render / sn',
    resolution: 'Render çözünürlüğü',
    renderer: 'Renderer',
    gpu: 'GPU',
    audioState: 'Ses motoru',
    resetStats: 'İstatistikleri Sıfırla',
    confirmReset: 'Emin misin? Tekrar dokun',
    close: 'Kapat',
    paused: 'Duraklatıldı',
    resume: 'DEVAM ET',
    pause: 'Duraklat',
    storageOff: 'Kayıt kullanılamıyor (gizli mod?)',
  },
  en: {
    play: 'PLAY',
    continueRun: 'CONTINUE',
    newGame: 'NEW GAME',
    lives: 'Lives',
    tryAgain: 'Try again',
    lastLife: 'Last life',
    best: 'Best',
    lastLevel: 'Last Level',
    stats: 'Statistics',
    settings: 'Settings',
    level: 'Level',
    score: 'Score',
    watch: 'Watch',
    yourTurn: 'Your turn',
    perfect: 'Perfect',
    missed: 'Missed',
    getReady: 'Get ready',
    gameOver: 'Game Over',
    newBest: 'New Best',
    playAgain: 'PLAY AGAIN',
    mainMenu: 'MAIN MENU',
    reached: 'Level Reached',
    totalScore: 'Total Score',
    correct: 'Correct',
    wrong: 'Wrong',
    longestStreak: 'Longest Streak',
    bestScore: 'Best Score',
    highestLevel: 'Highest Level',
    gamesPlayed: 'Games Played',
    accuracy: 'Accuracy',
    playTime: 'Play Time',
    streak: 'Streak',
    sound: 'Sound',
    haptics: 'Haptics',
    hapticsUnsupported: 'Not supported on this device',
    language: 'Language',
    quality: 'Graphics Quality',
    qAuto: 'Auto',
    qHigh: 'High',
    qLow: 'Low',
    developer: 'Developer',
    fpsOverlay: 'FPS overlay',
    instantFps: 'Instant FPS',
    avgFps: 'Average FPS',
    frameTime: 'Frame time',
    worstFrame: 'Worst frame',
    refresh: 'Display refresh (measured)',
    rendersPerSec: 'Renders / s',
    resolution: 'Render resolution',
    renderer: 'Renderer',
    gpu: 'GPU',
    audioState: 'Audio engine',
    resetStats: 'Reset Statistics',
    confirmReset: 'Sure? Tap again',
    close: 'Close',
    paused: 'Paused',
    resume: 'RESUME',
    pause: 'Pause',
    storageOff: 'Saving unavailable (private mode?)',
  },
} as const;

export type TKey = keyof (typeof dict)['en'];

let current: Lang = 'en';
const listeners: Array<() => void> = [];

export function setLang(l: Lang): void {
  current = l;
  document.documentElement.lang = l;
  for (const fn of listeners) fn();
}

export function getLang(): Lang {
  return current;
}

export function t(key: TKey): string {
  return dict[current][key];
}

/** Re-run a renderer whenever the language changes. */
export function onLangChange(fn: () => void): void {
  listeners.push(fn);
}

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString(current === 'tr' ? 'tr-TR' : 'en-US');
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${r}s`;
  return `${r}s`;
}

/** Fill every `[data-i18n]` element below `root` with its translation. */
export function applyI18n(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n as TKey);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nLabel as TKey));
  });
}
