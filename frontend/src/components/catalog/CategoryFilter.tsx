'use client';

import { motion } from 'framer-motion';
import clsx from 'clsx';
import { catLabel } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { haptic } from '@/lib/telegram';
import type { Category } from '@/lib/types';

const ORDER: (Category | 'all')[] = ['all', 'gates', 'pergolas', 'stoves', 'swings', 'ornaments', 'materials'];

export function CategoryFilter({
  value,
  onChange,
  counts,
}: {
  value: Category | 'all';
  onChange: (c: Category | 'all') => void;
  counts: Partial<Record<Category | 'all', number>>;
}) {
  const t = useT();
  return (
    <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 py-1" role="tablist" aria-label={t('home.categories')}>
      {ORDER.map((c) => {
        const active = c === value;
        const label = c === 'all' ? t('cat.all') : catLabel(c);
        return (
          <button
            key={c}
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (!active) haptic.select();
              onChange(c);
            }}
            className={clsx(
              'relative flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-semibold transition-colors',
              active ? 'text-white' : 'glass text-graphite/75'
            )}
          >
            {active && (
              <motion.span
                layoutId="cat-pill"
                className="absolute inset-0 rounded-full bg-graphite shadow-[0_4px_14px_rgba(28,28,30,0.25)]"
                transition={{ type: 'spring', stiffness: 500, damping: 36 }}
              />
            )}
            <span className="relative">{label}</span>
            {counts[c] !== undefined && (
              <span className={clsx('tabular relative text-[11px]', active ? 'text-white/60' : 'text-steel')}>{counts[c]}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
