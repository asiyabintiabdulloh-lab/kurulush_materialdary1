'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { History, Home, LayoutGrid, ShoppingBag, UserRound, SlidersHorizontal } from 'lucide-react';
import clsx from 'clsx';
import { haptic } from '@/lib/telegram';
import { isStaffRole, useAppStore, type Tab } from '@/store/useAppStore';
import { cartCount } from '@/lib/quantity';
import { useT } from '@/lib/i18n';
import { useGateStore } from '@/store/useGateStore';
import { useG } from '../gate/shared';

export function BottomNav() {
  const t = useT();
  const g = useG();
  const unseen = useGateStore((s) => s.unseen);
  const tab = useAppStore((s) => s.tab);
  const setTab = useAppStore((s) => s.setTab);
  const user = useAppStore((s) => s.user);
  const inCart = useAppStore((s) => cartCount(s.cart));

  const staff = isStaffRole(user);
  const items: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: 'home', label: t('nav.home'), icon: Home },
    // Usta uchun: darvoza zakazlari tarixi
    ...(staff ? [{ id: 'history' as const, label: g('gate.nav'), icon: History }] : []),
    { id: 'catalog', label: t('nav.catalog'), icon: LayoutGrid },
    { id: 'cart', label: t('nav.cart'), icon: ShoppingBag },
    { id: 'profile', label: staff ? t('nav.manage') : t('nav.profile'), icon: staff ? SlidersHorizontal : UserRound },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4"
      style={{ paddingBottom: 'calc(10px + var(--safe-bottom))' }}
      aria-label={t('nav.aria')}
    >
      <div className="glass-strong flex w-full max-w-[440px] items-stretch rounded-[28px] p-1.5 shadow-lift">
        <div className="relative flex w-full">
          {/* Oddiy CSS siljish: layoutId sahifa yuqoriga qaytganda belgini ekran pastidan uchirib kelardi */}
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 rounded-[22px] bg-white shadow-[0_1px_2px_rgba(28,28,30,0.08),0_6px_16px_rgba(28,28,30,0.08)] transition-transform duration-200 ease-out"
            style={{ width: `${100 / items.length}%`, transform: `translateX(${items.findIndex((i) => i.id === tab) * 100}%)` }}
          />
        {items.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => {
                if (!active) haptic.select();
                setTab(id);
              }}
              className="relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] py-2"
              aria-current={active ? 'page' : undefined}
            >
              <span className="relative">
                <Icon className={clsx('h-[22px] w-[22px] transition-colors', active ? 'text-graphite' : 'text-steel')} strokeWidth={active ? 2.2 : 1.8} />
                {id === 'history' && unseen > 0 && (
                  <span className="tabular absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ok px-1 text-[10px] font-bold text-white ring-2 ring-ivory">
                    {unseen}
                  </span>
                )}
                <AnimatePresence>
                  {id === 'cart' && inCart > 0 && (
                    <motion.span
                      key={inCart}
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 600, damping: 20 }}
                      className="tabular absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bronze px-1 text-[10px] font-bold text-white ring-2 ring-ivory"
                    >
                      {inCart > 99 ? '99+' : inCart}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
              <span className={clsx('relative text-[10.5px] font-medium', active ? 'text-graphite' : 'text-steel')}>{label}</span>
            </button>
          );
        })}
        </div>
      </div>
    </nav>
  );
}
