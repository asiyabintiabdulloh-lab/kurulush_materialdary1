/**
 * Telefon ekraniga o'rnatilgan ilova (PWA) sessiyasi. Telegram ichida ishlatilmaydi — u yerda initData bor.
 * Token bot orqali tasdiqlangandan keyin beriladi (backend: models/Session.js).
 */
const TOKEN = 'temirchi-session';
const REQUEST = 'temirchi-login';

export interface LoginRequest {
  id: string;
  secret: string;
  code: string;
  url: string;
  expires_at: number;
}

const read = (key: string) => {
  try {
    return typeof window === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* xotira yopiq (private rejim) */
  }
};

export const sessionToken = () => read(TOKEN);
export const setSessionToken = (token: string | null) => write(TOKEN, token);

/** Telegramga o'tib qaytguncha tizim ilovani yopib qo'yishi mumkin — so'rov saqlanib turadi */
export function savedLogin(): LoginRequest | null {
  try {
    const r = JSON.parse(read(REQUEST) || 'null') as LoginRequest | null;
    return r && r.expires_at > Date.now() ? r : null;
  } catch {
    return null;
  }
}
export const saveLogin = (r: LoginRequest | null) => write(REQUEST, r && JSON.stringify(r));
