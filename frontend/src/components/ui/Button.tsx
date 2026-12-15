'use client';

import { motion, type HTMLMotionProps } from 'framer-motion';
import clsx from 'clsx';
import { Loader2 } from 'lucide-react';
import { haptic } from '@/lib/telegram';

type Variant = 'primary' | 'glass' | 'ghost' | 'bronze' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  block?: boolean;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-gradient-to-b from-graphite-700 to-graphite-900 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_18px_rgba(28,28,30,0.25)]',
  bronze:
    'bg-gradient-to-b from-[#B08D57] to-bronze-700 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_6px_18px_rgba(107,79,42,0.3)]',
  glass: 'glass text-graphite',
  ghost: 'bg-transparent text-graphite hover:bg-black/[0.04]',
  danger: 'bg-danger/10 text-danger',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5',
  md: 'h-11 px-5 text-[15px] rounded-2xl gap-2',
  lg: 'h-14 px-6 text-[16px] rounded-[20px] gap-2.5',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  block,
  icon,
  className,
  children,
  disabled,
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={disabled || loading ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      disabled={disabled || loading}
      onClick={(e) => {
        haptic.tap();
        onClick?.(e);
      }}
      className={clsx(
        'relative inline-flex select-none items-center justify-center font-semibold tracking-[-0.01em] transition-opacity',
        'disabled:cursor-not-allowed disabled:opacity-45',
        VARIANTS[variant],
        SIZES[size],
        block && 'w-full',
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-[1.1em] w-[1.1em] animate-spin" /> : icon}
      {children}
    </motion.button>
  );
}

/** Kichik yumaloq ikonka tugma */
export function IconButton({
  className,
  children,
  label,
  onClick,
  ...rest
}: HTMLMotionProps<'button'> & { label: string; children: React.ReactNode }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      whileTap={{ scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 600, damping: 28 }}
      onClick={(e) => {
        haptic.tap();
        onClick?.(e);
      }}
      className={clsx('glass inline-flex h-10 w-10 items-center justify-center rounded-full text-graphite', className)}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
