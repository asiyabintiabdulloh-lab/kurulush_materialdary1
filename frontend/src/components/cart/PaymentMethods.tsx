'use client';

import { motion } from 'framer-motion';
import { Banknote, CreditCard, Smartphone, Wallet, CalendarClock } from 'lucide-react';
import clsx from 'clsx';
import { useEffect } from 'react';
import { haptic } from '@/lib/telegram';
import { payLabel } from '@/lib/format';
import { useT, type TKey } from '@/lib/i18n';
import type { PaymentMethod } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { MethodRequisites } from './Requisites';

/**
 * Qirg'iziston to'lov usullari. Naqd, karta va nasiya doim bor; MBank va О!Деньги admin
 * raqamini kiritgan bo'lsa ko'rinadi (Boshqaruv → To'lov).
 */
const METHODS: { id: PaymentMethod; text: TKey; icon: React.ElementType }[] = [
  { id: 'cash', text: 'pm.cash.text', icon: Banknote },
  { id: 'mbank', text: 'pm.mbank.text', icon: Smartphone },
  { id: 'odengi', text: 'pm.odengi.text', icon: Wallet },
  { id: 'card', text: 'pm.card.text', icon: CreditCard },
  { id: 'debt', text: 'pm.debt.text', icon: CalendarClock },
];

export function useAvailableMethods() {
  const req = useAppStore((s) => s.shop.payments);
  return METHODS.filter((m) => (m.id !== 'mbank' && m.id !== 'odengi') || req[m.id]);
}

export function PaymentMethods() {
  const t = useT();
  const value = useAppStore((s) => s.paymentMethod);
  const setValue = useAppStore((s) => s.setPaymentMethod);
  const methods = useAvailableMethods();

  // Tanlangan usul endi mavjud bo'lmasa (rekvizit olib tashlangan) — naqdga qaytamiz
  useEffect(() => {
    if (!methods.some((m) => m.id === value)) setValue('cash');
  }, [methods, value, setValue]);

  return (
    <div>
      <div className="mb-2 px-1 text-[15px] font-semibold">{t('pm.title')}</div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('pm.title')}>
        {methods.map(({ id, text, icon: Icon }, i) => {
          const active = value === id;
          // Toq sonli bo'lsa oxirgisi (nasiya) butun qatorni egallaydi
          const wide = i === methods.length - 1 && methods.length % 2 === 1;
          return (
            <motion.button
              key={id}
              role="radio"
              aria-checked={active}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                if (!active) haptic.select();
                setValue(id);
              }}
              className={clsx(
                'relative flex items-center gap-2.5 rounded-2xl p-3 text-left transition-all',
                wide && 'col-span-2',
                active ? 'bg-graphite text-white shadow-[0_6px_18px_rgba(28,28,30,0.25)]' : 'glass'
              )}
            >
              <span className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', active ? 'bg-white/15' : 'bg-graphite/[0.05]')}>
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold">{payLabel(id)}</span>
                <span className={clsx('block truncate text-[11.5px]', active ? 'text-white/65' : 'text-steel')}>{t(text)}</span>
              </span>
            </motion.button>
          );
        })}
      </div>
      <MethodRequisites method={value} />
    </div>
  );
}
