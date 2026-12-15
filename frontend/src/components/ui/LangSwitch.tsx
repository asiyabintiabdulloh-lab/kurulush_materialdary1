'use client';

import { motion } from 'framer-motion';
import clsx from 'clsx';
import { useCallback } from 'react';
import { api } from '@/lib/api';
import { LANGS, type Lang } from '@/lib/i18n';
import { haptic } from '@/lib/telegram';
import type { Catalog, User } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';

/**
 * Tilni almashtirish: darhol interfeys, so'ng profilga saqlash (bot xabarlari ham shu tilda bo'ladi)
 * va katalogni yangi tilda qayta yuklash (mahsulot nomlari bazadagi tarjimalardan keladi).
 */
export function useChangeLang() {
  const setLang = useAppStore((s) => s.setLang);
  const setCatalog = useAppStore((s) => s.setCatalog);
  const setUser = useAppStore((s) => s.setUser);
  return useCallback(
    async (lang: Lang) => {
      if (useAppStore.getState().lang === lang && useAppStore.getState().langChosen) return;
      setLang(lang);
      const all = useAppStore.getState().user?.role === 'admin' ? { all: 1 } : undefined;
      await Promise.allSettled([
        api.patch<{ user: User }>('/me', { lang }).then((r) => setUser(r.user)),
        api.get<Catalog>('/catalog', all).then(setCatalog),
      ]);
    },
    [setLang, setCatalog, setUser]
  );
}

export function LangSwitch({ className, size = 'md' }: { className?: string; size?: 'sm' | 'md' }) {
  const lang = useAppStore((s) => s.lang);
  const change = useChangeLang();
  return (
    <div className={clsx('glass inline-flex rounded-full p-1', className)} role="radiogroup" aria-label="Language">
      {LANGS.map((l) => {
        const active = l.code === lang;
        return (
          <button
            key={l.code}
            role="radio"
            aria-checked={active}
            aria-label={l.label}
            onClick={() => {
              haptic.select();
              change(l.code);
            }}
            className={clsx(
              'relative rounded-full font-semibold transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-8 px-3 text-[13px]',
              active ? 'text-graphite' : 'text-steel'
            )}
          >
            {active && (
              <motion.span
                layoutId="lang-pill"
                className="absolute inset-0 rounded-full bg-white shadow-[0_1px_2px_rgba(28,28,30,0.1),0_4px_10px_rgba(28,28,30,0.08)]"
                transition={{ type: 'spring', stiffness: 500, damping: 36 }}
              />
            )}
            <span className="relative">{l.short}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Profil sahifasi uchun to'liq nomli variant */
export function LangList() {
  const lang = useAppStore((s) => s.lang);
  const change = useChangeLang();
  return (
    <div className="grid grid-cols-3 gap-2">
      {LANGS.map((l) => {
        const active = l.code === lang;
        return (
          <button
            key={l.code}
            onClick={() => {
              haptic.select();
              change(l.code);
            }}
            className={clsx(
              'flex h-14 flex-col items-center justify-center rounded-2xl text-[13px] font-semibold transition-all',
              active ? 'bg-graphite text-white shadow-lift' : 'bg-black/[0.04] text-graphite'
            )}
          >
            <span className="text-[11px] font-bold opacity-60">{l.short}</span>
            {l.label}
          </button>
        );
      })}
    </div>
  );
}
