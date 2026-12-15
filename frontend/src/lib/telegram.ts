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
  openLink(url: string, opts?: { try_instant_view?: boolean }): void;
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
  else window.open(url, '_blank', 'noopener');
}

export function confirmDialog(message: string): Promise<boolean> {
  const app = tg();
  if (app && app.isVersionAtLeast('6.2')) {
    return new Promise((resolve) => app.showConfirm(message, resolve));
  }
  return Promise.resolve(window.confirm(message));
}

// ------------------------------------------------------------------
// "Asosiy ekranga qo'shish" — Telegram (Bot API 8.0+) yoki brauzer PWA
// ------------------------------------------------------------------
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferredPrompt: BIPEvent | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BIPEvent;
  });
}

export type HomeScreenSupport = 'telegram' | 'pwa' | 'ios-manual' | 'added' | 'none';

export function homeScreenSupport(): Promise<HomeScreenSupport> {
  const app = tg();
  if (app?.addToHomeScreen && app.isVersionAtLeast('8.0')) {
    return new Promise((resolve) => {
      if (!app.checkHomeScreenStatus) return resolve('telegram');
      app.checkHomeScreenStatus((s) => resolve(s === 'added' ? 'added' : s === 'unsupported' ? 'none' : 'telegram'));
    });
  }
  if (typeof window !== 'undefined') {
    if (window.matchMedia('(display-mode: standalone)').matches) return Promise.resolve('added');
    if (deferredPrompt) return Promise.resolve('pwa');
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return Promise.resolve('ios-manual');
  }
  return Promise.resolve('none');
}

export async function addToHomeScreen(): Promise<HomeScreenSupport> {
  const support = await homeScreenSupport();
  if (support === 'telegram') {
    tg()?.addToHomeScreen?.();
  } else if (support === 'pwa' && deferredPrompt) {
    await deferredPrompt.prompt();
    deferredPrompt = null;
  }
  return support;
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
