import { initData } from './telegram';
import { getLang, translate } from './i18n';
import { sessionToken, setSessionToken } from './session';
import { useAppStore } from '@/store/useAppStore';

const BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');
/** API serverining manzili (rasmlar uchun): "http://localhost:4000" */
const ORIGIN = BASE.replace(/\/api$/, '');

/**
 * Rasm manzili: ilovaga yuklangan rasm "/api/media/12" ko'rinishida saqlanadi —
 * uni backend manziliga ulaymiz. To'liq https:// havola o'zgarmaydi.
 */
export const mediaSrc = (url: string | null | undefined) => {
  if (!url) return null;
  if (url.startsWith('/api/')) return `${ORIGIN}${url}`;
  return url;
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Telegram ichida — initData, telefon ekranidagi ilovada — bot orqali olingan sessiya */
function authHeader(): Record<string, string> {
  const data = initData();
  if (data) return { Authorization: `tma ${data}` };
  const token = sessionToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Sessiya tugagan bo'lsa — kirish ekraniga */
function checkSession(status: number) {
  if (status === 401 && !initData() && sessionToken()) {
    setSessionToken(null);
    useAppStore.getState().signOut();
  }
}

// GET javob bermasa kutib qotmaymiz. Yozuvchi so'rovlar uzilmaydi: takror bosilsa ikki marta yozilib qolardi
const GET_TIMEOUT_MS = 20_000;

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'X-Lang': getLang(), ...authHeader() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const abort = method === 'GET' ? new AbortController() : null;
  const timer = abort && setTimeout(() => abort.abort(), GET_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      signal: abort?.signal,
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, translate(getLang(), 'err.network'));
  } finally {
    if (timer) clearTimeout(timer);
  }

  const json = await res.json().catch(() => ({}));
  checkSession(res.status);
  if (!res.ok) throw new ApiError(res.status, json.error || translate(getLang(), 'err.generic', { status: res.status }));
  return json as T;
}

const qs = (params: Record<string, string | number | undefined | null | boolean>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== false) s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : '';
};

/** Rasm yuklash: xom baytlar (Content-Type: image/jpeg|webp|png) -> { url: "/api/media/12" } */
async function uploadImage(blob: Blob, size?: { w: number; h: number }) {
  const headers: Record<string, string> = { 'X-Lang': getLang(), 'Content-Type': blob.type, ...authHeader() };
  const q = size ? `?w=${size.w}&h=${size.h}` : '';
  let res: Response;
  try {
    res = await fetch(`${BASE}/media${q}`, { method: 'POST', headers, body: blob });
  } catch {
    throw new ApiError(0, translate(getLang(), 'err.network'));
  }
  const json = await res.json().catch(() => ({}));
  checkSession(res.status);
  if (!res.ok) throw new ApiError(res.status, json.error || translate(getLang(), 'err.generic', { status: res.status }));
  return json.media as { id: number; url: string };
}

/** Himoyalangan fayl yuborish / olish (darvoza zakazlari: eskiz, ovozli xabar, chek) */
async function raw(method: 'GET' | 'POST', path: string, body?: Blob): Promise<Response> {
  const headers: Record<string, string> = { 'X-Lang': getLang(), ...authHeader() };
  if (body) headers['Content-Type'] = body.type || 'application/octet-stream';
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body, cache: 'no-store' });
  } catch {
    throw new ApiError(0, translate(getLang(), 'err.network'));
  }
  checkSession(res.status);
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new ApiError(res.status, json.error || translate(getLang(), 'err.generic', { status: res.status }));
  }
  return res;
}

export const api = {
  upload: uploadImage,
  uploadFile: <T>(path: string, file: Blob) => raw('POST', path, file).then((r) => r.json() as Promise<T>),
  blob: (path: string) => raw('GET', path).then((r) => r.blob()),
  get: <T>(path: string, params?: Parameters<typeof qs>[0]) => request<T>('GET', `${path}${params ? qs(params) : ''}`),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
  del: <T>(path: string) => request<T>('DELETE', path),
};
