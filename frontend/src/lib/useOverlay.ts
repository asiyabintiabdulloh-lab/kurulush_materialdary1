import { useEffect, useRef, useState } from 'react';

/** Yopilish animatsiyasi uchun beriladigan vaqt */
const EXIT_MS = 280;

/**
 * Oyna (sheet, dialog) ekranda turishi kerakmi. Yopilgach taymer bo'yicha ALBATTA olib tashlanadi.
 *
 * AnimatePresence bu yerda ataylab ishlatilmaydi: yopilayotganda ro'yxat yangilansa, u animatsiya
 * tugaganini ba'zan sezmay qoladi va ko'rinmas fon butun ilovani bosib bo'lmaydigan qilib qo'yadi.
 */
export function useOverlay(open: boolean) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const id = setTimeout(() => setMounted(false), EXIT_MS);
    return () => clearTimeout(id);
  }, [open]);
  return open || mounted;
}

/** Oyna yopilayotganda uning oxirgi mazmuni ko'rinib tursin (ota komponent uni allaqachon bo'shatgan) */
export function useLastOpen<T>(open: boolean, value: T): T {
  const last = useRef(value);
  if (open) last.current = value;
  return last.current;
}

// Bir nechta oyna ustma-ust ochilsa ham, sahifa faqat oxirgisi yopilganda qayta suriladi
let locks = 0;
export function lockScroll() {
  if (locks++ === 0) document.body.style.overflow = 'hidden';
  return () => {
    if (--locks === 0) document.body.style.overflow = '';
  };
}
