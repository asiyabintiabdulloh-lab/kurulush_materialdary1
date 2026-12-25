/**
 * Telegram WebApp SDK ni yuklash — FAQAT Telegram ichida.
 *
 * Telefon ekranidagi ilovada (PWA) va oddiy brauzerda SDK kerak emas, telegram.org esa ba'zi
 * provayderlarda ochilmaydi: uni kutish ilovani abadiy "yuklanmoqda" holatida qoldirardi.
 */
const SDK_URL = 'https://telegram.org/js/telegram-web-app.js';
const TIMEOUT_MS = 8000;

function insideTelegram() {
  const w = window as Window & { TelegramWebviewProxy?: unknown };
  if (/tgWebApp/.test(window.location.hash) || w.TelegramWebviewProxy) return true;
  try {
    // SDK sahifa qayta yuklanganda parametrlarni shu yerdan oladi
    return /tgWebAppData/.test(sessionStorage.getItem('__telegram__initParams') || '');
  } catch {
    return false;
  }
}

/** SDK tayyor bo'lganda (yoki kerak bo'lmasa — darhol) tugaydi; hech qachon xato bermaydi va qotmaydi */
export function telegramReady(): Promise<void> {
  if (typeof window === 'undefined' || window.Telegram?.WebApp || !insideTelegram()) return Promise.resolve();
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.onload = script.onerror = () => resolve();
    setTimeout(resolve, TIMEOUT_MS);
    document.head.appendChild(script);
  });
}
