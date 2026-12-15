'use client';

/**
 * Ilova tillari: rus (ru), qirg'iz (ky), o'zbek — kirill yozuvida (uz).
 *
 *   const t = useT();
 *   t('cart.title')                    -> "Корзина" / "Себет" / "Саватча"
 *   t('cart.items', { n: 3 })          -> {n} o'rniga qiymat qo'yiladi
 *   t('cart.itemsCount', { n: 5 })     -> rus tilida "товар|товара|товаров" ko'plik shakli tanlanadi
 */

import { useCallback } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { common } from './strings/common';
import { onboarding } from './strings/onboarding';
import { home } from './strings/home';
import { catalog } from './strings/catalog';
import { cart } from './strings/cart';
import { erp } from './strings/erp';
import { profile } from './strings/profile';

export type Lang = 'ru' | 'ky' | 'uz';
export type Entry = Record<Lang, string>;

export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'ru', label: 'Русский', short: 'RU' },
  { code: 'ky', label: 'Кыргызча', short: 'KG' },
  { code: 'uz', label: 'Ўзбекча', short: 'UZ' },
];

const DICT = { ...common, ...onboarding, ...home, ...catalog, ...cart, ...erp, ...profile };

export type TKey = keyof typeof DICT;
export type TParams = Record<string, string | number>;

/** Telegram language_code yoki ixtiyoriy qiymatni qo'llab-quvvatlanadigan tilga keltiradi */
export function normalizeLang(code: string | null | undefined): Lang | null {
  const c = String(code || '').toLowerCase().slice(0, 2);
  if (c === 'ky' || c === 'kg') return 'ky';
  if (c === 'uz') return 'uz';
  if (c === 'ru') return 'ru';
  return null;
}

/** Rus tili ko'plik shakli: 1 товар, 2 товара, 5 товаров */
function ruPlural(n: number, forms: string[]) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2] ?? forms[0];
  if (b > 1 && b < 5) return forms[1] ?? forms[0];
  if (b === 1) return forms[0];
  return forms[2] ?? forms[0];
}

export function translate(lang: Lang, key: TKey, params?: TParams): string {
  const entry = DICT[key] as Entry | undefined;
  let s = entry ? entry[lang] ?? entry.ru : String(key);
  // "форма1|форма2|форма3" — ko'plik shakllari (faqat {n} parametri bilan)
  if (s.includes('|') && params && typeof params.n === 'number') {
    s = lang === 'ru' ? ruPlural(params.n, s.split('|')) : s.split('|')[0];
  }
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
  return s;
}

/** Joriy til (komponentdan tashqarida: format funksiyalari, API) */
export const getLang = (): Lang => useAppStore.getState().lang;

/** Komponent ichida: til o'zgarsa qayta chiziladi */
export function useT() {
  const lang = useAppStore((s) => s.lang);
  return useCallback((key: TKey, params?: TParams) => translate(lang, key, params), [lang]);
}

export const useLang = () => useAppStore((s) => s.lang);

/** Brauzer/Intl uchun lokal kodi */
export const intlLocale = (lang: Lang) => (lang === 'ky' ? 'ky-KG' : lang === 'uz' ? 'uz-Cyrl-UZ' : 'ru-RU');
