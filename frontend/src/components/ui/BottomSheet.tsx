'use client';

import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { getLang, translate } from '@/lib/i18n';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import clsx from 'clsx';
import { pushBack } from '@/lib/telegram';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** maksimal balandlik (vh) */
  maxHeight?: number;
  className?: string;
}

/**
 * Apple uslubidagi pastdan chiqadigan oyna: pastga tortib yopiladi, Telegram "Orqaga" tugmasi bilan ishlaydi.
 */
export function BottomSheet({ open, onClose, title, children, footer, maxHeight = 92, className }: BottomSheetProps) {
  const drag = useDragControls();

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const close = () => closeRef.current();
    const release = pushBack(close);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      release();
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
          <motion.div
            className="absolute inset-0 bg-graphite-900/30 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className={clsx(
              'glass-strong absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-[640px] flex-col rounded-t-[32px]',
              className
            )}
            style={{ maxHeight: `${maxHeight}dvh` }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38, mass: 0.9 }}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div
              className="flex cursor-grab touch-none flex-col items-center pb-1 pt-2.5 active:cursor-grabbing"
              onPointerDown={(e) => drag.start(e)}
            >
              <div className="h-1.5 w-10 rounded-full bg-graphite/15" />
              {title && (
                <div className="flex w-full items-center justify-between px-5 pt-3">
                  <div className="text-[17px] font-semibold tracking-[-0.01em]">{title}</div>
                  <button
                    aria-label={translate(getLang(), 'btn.close')}
                    onClick={onClose}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.05] text-graphite/70"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
            <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
            {footer && (
              <div className="border-t border-black/[0.05] px-5 pt-3" style={{ paddingBottom: 'calc(12px + var(--safe-bottom))' }}>
                {footer}
              </div>
            )}
            {!footer && <div style={{ height: 'var(--safe-bottom)' }} />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
