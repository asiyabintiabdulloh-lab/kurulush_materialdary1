'use client';

import { motion, type HTMLMotionProps } from 'framer-motion';
import clsx from 'clsx';
import { forwardRef } from 'react';

interface GlassCardProps extends HTMLMotionProps<'div'> {
  variant?: 'light' | 'dark';
  padded?: boolean;
  interactive?: boolean;
}

export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(function GlassCard(
  { variant = 'light', padded = true, interactive = false, className, children, ...rest },
  ref
) {
  return (
    <motion.div
      ref={ref}
      whileTap={interactive ? { scale: 0.98 } : undefined}
      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
      className={clsx(
        'rounded-3xl',
        variant === 'dark' ? 'glass-dark text-white' : 'glass',
        padded && 'p-4',
        interactive && 'cursor-pointer select-none',
        className
      )}
      {...rest}
    >
      {children}
    </motion.div>
  );
});
