'use client';

import { motion } from 'framer-motion';
import { Check, Sparkles } from 'lucide-react';
import clsx from 'clsx';
import { money } from '@/lib/format';
import { haptic } from '@/lib/telegram';
import type { Bump } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { useT } from '@/lib/i18n';

/** Kassa oldi qo'shimcha takliflar — bir bosishda qo'shiladi */
export function OrderBump({ bumps }: { bumps: Bump[] }) {
  const t = useT();
  const bumpIds = useAppStore((s) => s.bumpIds);
  const toggleBump = useAppStore((s) => s.toggleBump);
  if (!bumps.length) return null;

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 px-1 text-[15px] font-semibold">
        <Sparkles className="h-4 w-4 text-bronze" /> {t('bump.title')}
      </div>
      <div className="space-y-2">
        {bumps.map((b) => {
          const active = bumpIds.includes(b.id);
          return (
            <motion.button
              key={b.id}
              whileTap={{ scale: 0.98 }}
              aria-pressed={active}
              onClick={() => {
                haptic.press();
                toggleBump(b.id);
              }}
              className={clsx(
                'flex w-full items-center gap-3 rounded-3xl border-2 border-dashed p-3.5 text-left transition-colors',
                active ? 'border-bronze bg-bronze-100/70' : 'border-bronze-300/60 bg-white/50'
              )}
            >
              <motion.span
                animate={{ scale: active ? 1 : 0.9 }}
                className={clsx(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition-colors',
                  active ? 'border-bronze bg-bronze text-white' : 'border-bronze-300 bg-white'
                )}
              >
                {active && <Check className="h-4 w-4" strokeWidth={3} />}
              </motion.span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold leading-tight">{b.name}</span>
                {b.description && <span className="mt-0.5 block text-[12px] leading-snug text-graphite/60">{b.description}</span>}
              </span>
              <span className="tabular shrink-0 text-[14px] font-bold text-bronze-700">+{money(b.price, false)}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
