'use client';

import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import clsx from 'clsx';
import { haptic } from '@/lib/telegram';
import { useT } from '@/lib/i18n';
import { decimal, parseDecimal, round3 } from '@/lib/quantity';

/** − [miqdor] +. fractional (m, m², kg...) bo'lsa qadam 0,5 va 2,35 kabi istalgan sonni yozish mumkin */
export function QuantityStepper({
  value,
  onChange,
  fractional,
  min,
  size = 'md',
}: {
  value: number;
  onChange: (v: number) => void;
  fractional: boolean;
  /** 0 bo'lsa "−" bilan o'chirish mumkin (savatcha) */
  min?: number;
  size?: 'sm' | 'md';
}) {
  const t = useT();
  const [text, setText] = useState(decimal(value));
  useEffect(() => setText(decimal(value)), [value]);

  const step = fractional ? 0.5 : 1;
  const floor = min ?? step;
  const bump = (d: number) => {
    haptic.select();
    onChange(round3(Math.min(1000, Math.max(floor, value + d))));
  };
  const commit = () => {
    const n = parseDecimal(text);
    if (n === null || n <= 0 || (!fractional && !Number.isInteger(n))) setText(decimal(value));
    else {
      onChange(Math.min(1000, n));
      setText(decimal(Math.min(1000, n)));
    }
  };

  const btn = clsx('flex shrink-0 items-center justify-center', size === 'sm' ? 'h-8 w-8' : 'h-12 w-10');
  const icon = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  return (
    <div className={clsx('flex items-center', size === 'sm' ? 'rounded-full bg-black/[0.05]' : 'glass h-14 rounded-[20px] px-1')}>
      <button type="button" aria-label={t('ps.decrease')} onClick={() => bump(-step)} className={btn}>
        <Minus className={icon} />
      </button>
      <input
        aria-label={t('ps.qty')}
        className={clsx('tabular bg-transparent text-center font-semibold outline-none', size === 'sm' ? 'w-9 text-[14px]' : 'w-10 text-[16px]')}
        inputMode={fractional ? 'decimal' : 'numeric'}
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setText(e.target.value.replace(fractional ? /[^\d.,]/g : /\D/g, '').slice(0, 7))}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <button type="button" aria-label={t('ps.increase')} onClick={() => bump(step)} className={btn}>
        <Plus className={icon} />
      </button>
    </div>
  );
}
