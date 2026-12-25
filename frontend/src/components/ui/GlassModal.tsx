'use client';

import { motion } from 'framer-motion';
import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { pushBack } from '@/lib/telegram';
import { lockScroll, useLastOpen, useOverlay } from '@/lib/useOverlay';

interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  actions?: React.ReactNode;
}

/** Markazda chiqadigan Liquid Glass dialog (tasdiqlash, tezkor tahrirlash) */
export function GlassModal({ open, onClose, ...content }: GlassModalProps) {
  const visible = useOverlay(open);
  const { title, children, actions } = useLastOpen(open, content);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const close = () => closeRef.current();
    const release = pushBack(close);
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      release();
      unlock();
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!visible || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={clsx('fixed inset-0 z-[60] flex items-center justify-center p-6', !open && 'pointer-events-none')}
      style={{ paddingTop: 'calc(16px + var(--safe-top))', paddingBottom: 'calc(16px + var(--safe-bottom))' }}
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        className="absolute inset-0 bg-graphite-900/45"
        initial={{ opacity: 0 }}
        animate={{ opacity: open ? 1 : 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />
      <motion.div
        className="glass-strong relative flex max-h-full w-full max-w-sm flex-col rounded-[28px] p-5"
        initial={{ opacity: 0, scale: 0.92, y: 12 }}
        animate={open ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.95, y: 8 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      >
        {title && <div className="mb-3 text-[17px] font-semibold tracking-[-0.01em]">{title}</div>}
        {/* Uzun mazmun ichkarida suriladi: tugmalar doim ekranda qoladi */}
        <div className="no-scrollbar -mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">{children}</div>
        {actions && <div className="mt-5 flex gap-2.5">{actions}</div>}
      </motion.div>
    </div>,
    document.body
  );
}
