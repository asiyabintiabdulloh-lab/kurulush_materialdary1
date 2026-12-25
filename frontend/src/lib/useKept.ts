import { useCallback, useRef, useState } from 'react';

const kept = new Map<string, unknown>();

/** Boshqa foydalanuvchi kirganda eski ma'lumot ko'rinmasin */
export const clearKept = () => kept.clear();

/**
 * useState kabi, lekin qiymat bo'limdan chiqib qaytganda ham saqlanadi: oxirgi ma'lumot darhol
 * ko'rinadi, yangisi esa orqada yuklanadi (har safar bo'sh skelet miltillamaydi).
 * `key` ga filtrlar ham kiradi — yangi filtr yuklanguncha oldingi ro'yxat turadi.
 */
export function useKept<T>(key: string, initial: T): [T, (value: T) => void] {
  const [, render] = useState(0);
  const last = useRef(initial);
  if (kept.has(key)) last.current = kept.get(key) as T;
  const set = useCallback(
    (value: T) => {
      kept.set(key, value);
      render((n) => n + 1);
    },
    [key]
  );
  return [last.current, set];
}
