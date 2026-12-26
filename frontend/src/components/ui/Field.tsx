'use client';

import clsx from 'clsx';
import { getLang, translate } from '@/lib/i18n';
import { motion } from 'framer-motion';
import { haptic } from '@/lib/telegram';

export function Field({ label, hint, children, className }: { label?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && <span className="mt-1 block text-[12px] text-steel">{hint}</span>}
    </label>
  );
}

/** Pul summasi kiritish: "1 250 000" ko'rinishida formatlaydi, qiymatni raqam sifatida qaytaradi */
export function MoneyInput({
  value,
  onChange,
  placeholder = '0',
  autoFocus,
  className,
  unit,
}: {
  value: number | '';
  onChange: (v: number | '') => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  /** Boshqa valyuta (standart — som) */
  unit?: string;
}) {
  const shown = value === '' ? '' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (
    <div className={clsx('relative', className)}>
      <input
        inputMode="numeric"
        autoFocus={autoFocus}
        className="field tabular pr-14 text-[17px] font-semibold"
        placeholder={placeholder}
        value={shown}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 13);
          onChange(digits === '' ? '' : Number(digits));
        }}
      />
      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[13px] text-steel">{unit ?? translate(getLang(), 'money.unit')}</span>
    </div>
  );
}

/** iOS uslubidagi segment boshqaruvi */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div className={clsx('relative flex rounded-2xl bg-black/[0.05] p-1', className)} role="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (!active) haptic.select();
              onChange(o.value);
            }}
            className={clsx(
              'relative z-10 flex-1 whitespace-nowrap rounded-xl font-medium transition-colors',
              size === 'sm' ? 'px-2 py-1.5 text-[12px]' : 'px-3 py-2 text-[13px]',
              active ? 'text-graphite' : 'text-graphite/55'
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${options.map((x) => x.value).join('')}`}
                className="absolute inset-0 -z-10 rounded-xl bg-white shadow-[0_1px_3px_rgba(28,28,30,0.12),0_4px_12px_rgba(28,28,30,0.06)]"
                transition={{ type: 'spring', stiffness: 500, damping: 36 }}
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="glass mb-4 flex h-16 w-16 items-center justify-center rounded-3xl text-graphite/60">{icon}</div>
      <div className="text-[17px] font-semibold">{title}</div>
      {text && <div className="mt-1 max-w-[260px] text-[14px] text-steel">{text}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-2xl bg-black/[0.05]', className)} />;
}
