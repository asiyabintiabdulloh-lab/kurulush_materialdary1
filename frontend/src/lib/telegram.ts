/**
 * Telegram WebApp SDK uchun yupqa o'ram.
 * SDK layout.tsx da <Script src="https://telegram.org/js/telegram-web-app.js"> orqali yuklanadi.
 */

type HapticImpact = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';
type HapticNotice = 'error' | 'success' | 'warning';

export interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; username?: string; language_code?: string } };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  isExpanded: boolean;
  ready(): void;
  expand(): void;
  close(): void;
  isVersionAtLeast(v: string): boolean;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor?(color: string): void;
  enableClosingConfirmation(): void;
  disableVerticalSwipes?(): void;
  openLink(url: string, opts?: { try_instant_view?: boolean; try_browser?: string }): void;
  openTelegramLink(url: string): void;
  showAlert(message: string, cb?: () => void): void;
  showConfirm(message: string, cb: (ok: boolean) => void): void;
  addToHomeScreen?(): void;
  checkHomeScreenStatus?(cb: (status: 'unsupported' | 'unknown' | 'added' | 'missed') => void): void;
  onEvent(event: string, cb: (...args: unknown[]) => void): void;
  offEvent(event: string, cb: (...args: unknown[]) => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  HapticFeedback: {
    impactOccurred(style: HapticImpact): void;
    notificationOccurred(type: HapticNotice): void;
    selectionChanged(): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp: TgWebApp };
  }
}

export function tg(): TgWebApp | null {
  if (typeof window === 'undefined') return null;
  const app = window.Telegram?.WebApp;
  // SDK Telegramdan tashqarida ham yuklanadi, lekin initData bo'sh bo'ladi
  return app && app.initData ? app : null;
}

/** Telegram interfeysi tili (birinchi kirishda ilova tilini tanlash uchun) */
export function telegramLanguage(): string | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code ?? navigator.language ?? null;
}

export function initData(): string {
  return tg()?.initData ?? '';
}

export function initTelegram() {
  const app = tg();
  if (!app) return;
  app.ready();
  app.expand();
  try {
    app.setHeaderColor('#FAF9F6');
    app.setBackgroundColor('#FAF9F6');
    app.setBottomBarColor?.('#FAF9F6');
    if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes?.();
  } catch {
    /* eski versiyalar */
  }
}

export const haptic = {
  tap: () => tg()?.HapticFeedback.impactOccurred('light'),
  press: () => tg()?.HapticFeedback.impactOccurred('medium'),
  select: () => tg()?.HapticFeedback.selectionChanged(),
  success: () => tg()?.HapticFeedback.notificationOccurred('success'),
  error: () => tg()?.HapticFeedback.notificationOccurred('error'),
  warning: () => tg()?.HapticFeedback.notificationOccurred('warning'),
};

export function openExternal(url: string) {
  const app = tg();
  if (app) app.openLink(url);
  else if (/^(tel|mailto):/.test(url)) window.location.href = url;
  else {
    // iOS kutilgandan keyingi yangi oynani bloklashi mumkin — unda shu oynada ochamiz
    const w = window.open(url, '_blank');
    if (w) w.opener = null;
    else window.location.assign(url);
  }
}

export function confirmDialog(message: string): Promise<boolean> {
  const app = tg();
  if (app && app.isVersionAtLeast('6.2')) {
    return new Promise((resolve) => app.showConfirm(message, resolve));
  }
  return Promise.resolve(window.confirm(message));
}

// ------------------------------------------------------------------
// Ilovani telefon ekraniga o'rnatish (PWA) yoki Telegram yorlig'i (Bot API 8.0+)
// ------------------------------------------------------------------
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferredPrompt: BIPEvent | null = null;
let justInstalled = false;
const installListeners = new Set<() => void>();
const notifyInstall = () => installListeners.forEach((cb) => cb());

if (typeof window !== 'undefined') {
  // layout.tsx dagi skript ilovadan oldin ushlab qolgan hodisa
  deferredPrompt = (window as Window & { __installPrompt?: BIPEvent }).__installPrompt ?? null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BIPEvent;
    notifyInstall();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    justInstalled = true;
    notifyInstall();
  });
}

/**
 * installed — telefon ekranidagi ilova ichida; prompt — brauzer o'zi o'rnatadi (Android Chrome);
 * ios / menu — qo'lda; telegram / inapp (Telegram'ning ichki brauzeri) — avval Chrome / Safari'da ochish kerak
 */
export type InstallSupport = 'installed' | 'prompt' | 'ios' | 'menu' | 'telegram' | 'inapp';

export const isAndroid = () => /android/i.test(navigator.userAgent);
// iPadOS o'zini Mac deb tanishtiradi
export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Ilova ichidagi brauzer (Telegram va h.k.): bu yerda PWA o'rnatib bo'lmaydi */
function isInAppBrowser() {
  const w = window as Window & { TelegramWebview?: unknown; TelegramWebviewProxy?: unknown };
  const ua = navigator.userAgent;
  return (
    !!w.TelegramWebview ||
    !!w.TelegramWebviewProxy ||
    /; wv\)|Telegram|Instagram|FBAN|FBAV/i.test(ua) ||
    (/iphone|ipad|ipod/i.test(ua) && !/Safari\//.test(ua))
  );
}

export function installSupport(): InstallSupport {
  if (tg()) return 'telegram';
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (justInstalled || iosStandalone || window.matchMedia('(display-mode: standalone)').matches) return 'installed';
  if (deferredPrompt) return 'prompt';
  if (isInAppBrowser()) return 'inapp';
  if (isIOS()) return 'ios';
  return 'menu';
}

export function onInstallChange(cb: () => void) {
  installListeners.add(cb);
  return () => {
    installListeners.delete(cb);
  };
}

export async function promptInstall() {
  const e = deferredPrompt;
  if (!e) return;
  // Hodisa bir martalik: rad etilsa, brauzer keyinroq yangisini yuboradi
  deferredPrompt = null;
  await e.prompt();
  await e.userChoice.catch(() => null);
  notifyInstall();
}

/** O'rnatish sahifasi (kirish ekranidan oldin o'rnatish tugmasi chiqadi) */
export const installUrl = () => `${window.location.origin}/?source=install`;

/** O'rnatish sahifasini haqiqiy Chrome / Safari'da ochish: Telegram odatda havolani o'z ichida ochadi */
export function openInstallPage() {
  const app = tg();
  if (app) return app.openLink(installUrl(), { try_browser: isIOS() ? 'safari' : 'chrome' });
  const { host } = window.location;
  window.location.href = isAndroid()
    ? `intent://${host}/?source=install#Intent;scheme=https;package=com.android.chrome;end`
    : `x-safari-https://${host}/?source=install`;
}

export const canAddShortcut = () => {
  const app = tg();
  return !!app?.addToHomeScreen && app.isVersionAtLeast('8.0');
};

/** Telegram ichidagi ilovaga yorliq (PWA emas — bosilganda Telegram ochiladi) */
export function addTelegramShortcut() {
  if (canAddShortcut()) tg()?.addToHomeScreen?.();
}

// ------------------------------------------------------------------
// Telegram Back tugmasi — bottom sheet / modal yopish uchun
// ------------------------------------------------------------------
const backStack: Array<() => void> = [];
const onBack = () => {
  const top = backStack[backStack.length - 1];
  top?.();
};

export function pushBack(handler: () => void) {
  const app = tg();
  backStack.push(handler);
  if (app) {
    if (backStack.length === 1) app.BackButton.onClick(onBack);
    app.BackButton.show();
  }
  return () => {
    const i = backStack.lastIndexOf(handler);
    if (i >= 0) backStack.splice(i, 1);
    if (app && backStack.length === 0) {
      app.BackButton.offClick(onBack);
      app.BackButton.hide();
    }
  };
}
