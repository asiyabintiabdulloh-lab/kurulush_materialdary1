'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { ShoppingBag, CheckCircle2, Info } from 'lucide-react';
import { api } from '@/lib/api';
import { haptic } from '@/lib/telegram';
import { money, payLabel, todayISO, userName } from '@/lib/format';
import type { Order, PaymentInfo } from '@/lib/types';
import { cartCount } from '@/lib/quantity';
import { useT } from '@/lib/i18n';
import { PaymentPanel } from './PaymentPanel';
import { isStaffRole, priceCart, useAppStore } from '@/store/useAppStore';
import { OrderStack } from './OrderStack';
import { OrderBump } from './OrderBump';
import { PaymentMethods } from './PaymentMethods';
import { Button } from '../ui/Button';
import { EmptyState, Field, MoneyInput } from '../ui/Field';
import { GlassModal } from '../ui/GlassModal';

export function CartScreen() {
  const t = useT();
  const { cart, catalog, bumpIds, paymentMethod, user } = useAppStore();
  const clearCart = useAppStore((s) => s.clearCart);
  const setTab = useAppStore((s) => s.setTab);
  const toast = useAppStore((s) => s.toast);

  const staff = isStaffRole(user);
  const [name, setName] = useState(() => (staff ? '' : user ? userName(user) : ''));
  // Qirg'iziston raqami: +996 XXX XXX XXX
  const [phone, setPhone] = useState(() => (!staff && user?.phone ? `+${user.phone}` : '+996 '));
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [dueDate, setDueDate] = useState(todayISO(30));
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState<{ order: Order; payment: PaymentInfo | null } | null>(null);

  const lines = useMemo(() => priceCart(cart, catalog), [cart, catalog]);
  const bumps = catalog?.bumps ?? [];
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const bumpsTotal = bumps.filter((b) => bumpIds.includes(b.id)).reduce((s, b) => s + b.price, 0);
  const catalogTotal = subtotal + bumpsTotal;
  // Xodim kelishilgan umumiy summani qo'lda yozishi mumkin; bo'sh — katalog narxi
  const [agreed, setAgreed] = useState<number | ''>('');
  const [deposit, setDeposit] = useState<number | ''>('');
  const total = staff && agreed ? agreed : catalogTotal;
  // Nasiyada zaklatni faqat xodim yozadi (mijoz bilan kelishilgan holda)
  const showDeposit = staff || paymentMethod !== 'debt';
  const depositSum = showDeposit ? deposit || 0 : 0;
  const depositOk = depositSum <= total && (paymentMethod !== 'debt' || depositSum < total);

  const phoneDigits = phone.replace(/\D/g, '');
  const valid = name.trim().length >= 2 && phoneDigits.length >= 12 && (paymentMethod !== 'debt' || dueDate > todayISO());

  const submit = async () => {
    if (!valid) {
      haptic.error();
      toast(t('cart.fillRequired'), 'error');
      return;
    }
    if (!depositOk) {
      haptic.error();
      toast(t('cart.depositTooBig'), 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<{ order: Order; payment: PaymentInfo | null }>('/orders', {
        items: cart.map(({ key: _key, ...item }) => item),
        bump_ids: bumpIds,
        payment_method: paymentMethod,
        total: staff && agreed ? agreed : undefined,
        deposit: depositSum || undefined,
        debt_due_date: paymentMethod === 'debt' ? dueDate : undefined,
        customer_name: name.trim(),
        customer_phone: phoneDigits,
        address: address.trim() || undefined,
        note: note.trim() || undefined,
      });
      haptic.success();
      clearCart();
      setAgreed('');
      setDeposit('');
      setPlaced(res);
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!lines.length && !placed) {
    return (
      <div style={{ paddingTop: 'calc(14px + var(--safe-top))' }} className="px-5">
        <h1 className="text-[30px] font-bold tracking-[-0.035em]">{t('cart.title')}</h1>
        <EmptyState
          icon={<ShoppingBag className="h-7 w-7" />}
          title={t('cart.empty')}
          text={t('cart.emptyHint')}
          action={<Button onClick={() => setTab('catalog')}>{t('cart.toCatalog')}</Button>}
        />
      </div>
    );
  }

  return (
    <div className="px-5" style={{ paddingTop: 'calc(14px + var(--safe-top))' }}>
      <div className="mb-4 flex items-baseline justify-between">
        <h1 className="text-[30px] font-bold tracking-[-0.035em]">{t('cart.title')}</h1>
        {lines.length > 0 && <span className="text-[14px] text-steel">{t('cart.itemsCount', { n: cartCount(cart) })}</span>}
      </div>

      <div className="space-y-6">
        <OrderStack lines={lines} />
        <OrderBump bumps={bumps} />

        <div className="space-y-3">
          <div className="px-1 text-[15px] font-semibold">{staff ? t('cart.customerData') : t('cart.contact')}</div>
          <Field label={t('cart.name')}>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('cart.namePh')} autoComplete="name" maxLength={160} />
          </Field>
          <Field label={paymentMethod === 'debt' ? t('cart.phoneWa') : t('cart.phone')}>
            <input className="field tabular" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="+996 555 123 456" />
          </Field>
          <Field label={t('cart.address')}>
            <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('cart.addressPh')} maxLength={500} />
          </Field>
          <Field label={t('cart.note')}>
            <textarea className="field min-h-[76px] resize-none" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('cart.notePh')} maxLength={1000} />
          </Field>
        </div>

        <PaymentMethods />

        <AnimatePresence>
          {paymentMethod === 'debt' && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <Field label={t('cart.dueDate')} hint={t('cart.dueHint')}>
                <input type="date" className="field" value={dueDate} min={todayISO(1)} onChange={(e) => setDueDate(e.target.value)} />
              </Field>
              {!staff && (
                <div className="mt-2 flex gap-2 rounded-2xl bg-warn/[0.08] p-3 text-[12.5px] leading-snug text-warn">
                  <Info className="h-4 w-4 shrink-0" /> {t('cart.debtNotice')}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="glass rounded-3xl p-4">
          <div className="space-y-1.5 text-[14px]">
            <Row label={t('cart.products')} value={money(subtotal)} />
            {bumpsTotal > 0 && <Row label={t('cart.extras')} value={money(bumpsTotal)} />}
            <Row label={t('cart.measure')} value={t('cart.free')} accent />
          </div>
          <div className="my-3 h-px bg-black/[0.06]" />
          <div className="flex items-end justify-between">
            <span className="text-[15px] font-medium text-graphite/70">{t('cart.total')}</span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={total}
                initial={{ y: 12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -12, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                className="tabular text-[32px] font-bold leading-none tracking-[-0.04em]"
              >
                {money(total, false)}
                <span className="ml-1 text-[15px] font-semibold text-steel">{t('money.unit')}</span>
              </motion.span>
            </AnimatePresence>
          </div>
          {showDeposit && (
            <div className="mt-4 space-y-3 border-t border-black/[0.06] pt-4">
              {staff && (
                <Field label={t('ord.totalSum')} hint={t('cart.totalHint')}>
                  <MoneyInput value={agreed} onChange={setAgreed} placeholder={money(catalogTotal, false)} />
                </Field>
              )}
              <Field label={t('ord.deposit')} hint={staff ? t('cart.depositHintStaff') : t('cart.depositHint')}>
                <MoneyInput value={deposit} onChange={setDeposit} />
              </Field>
              <div className="flex items-center justify-between rounded-2xl bg-bronze-100/70 px-4 py-3">
                <span className="text-[14px] font-semibold text-bronze-700">{t('ord.rest')}</span>
                <span data-testid="rest" className={depositOk ? 'tabular text-[18px] font-bold text-bronze-700' : 'text-[13px] font-semibold text-danger'}>
                  {depositOk ? money(total - depositSum) : t('cart.depositTooBig')}
                </span>
              </div>
            </div>
          )}
        </div>

        <Button size="lg" block loading={submitting} onClick={submit} disabled={!lines.length}>
          {paymentMethod === 'cash' || paymentMethod === 'debt'
            ? t('cart.placeOrder')
            : t('cart.placeAndPay', { method: payLabel(paymentMethod) })}
        </Button>
        <p className="-mt-3 text-center text-[11.5px] text-steel">{t('cart.finalAfterMeasure')}</p>
      </div>

      <GlassModal
        open={!!placed}
        onClose={() => {
          setPlaced(null);
          setTab('home');
        }}
        actions={
          <Button
            block
            onClick={() => {
              setPlaced(null);
              setTab(staff ? 'profile' : 'home');
            }}
          >
            {t('cart.good')}
          </Button>
        }
      >
        {placed && (
          <div className="flex flex-col items-center pt-2 text-center">
            <motion.div initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 15 }}>
              <CheckCircle2 className="h-16 w-16 text-ok" strokeWidth={1.6} />
            </motion.div>
            <div className="mt-3 text-[20px] font-bold tracking-[-0.02em]">{t('cart.accepted', { id: placed.order.id })}</div>
            <p className="mt-1.5 text-[14px] text-graphite/65">{t('cart.acceptedText')}</p>
            {placed.payment ? (
              <PaymentPanel info={placed.payment} />
            ) : (
              <div className="tabular mt-3 text-[22px] font-bold">{money(placed.order.total)}</div>
            )}
            {placed.order.deposit > 0 && (
              <div className="mt-3 w-full space-y-1.5 rounded-2xl bg-black/[0.035] p-3.5 text-[14px]">
                <Row label={t('ord.totalSum')} value={money(placed.order.total)} />
                <Row label={t(placed.order.paid_amount > 0 ? 'ord.deposit' : 'ord.depositWait')} value={money(placed.order.deposit)} />
                <Row label={t('ord.rest')} value={money(placed.order.total - placed.order.deposit)} />
              </div>
            )}
          </div>
        )}
      </GlassModal>
    </div>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-graphite/65">{label}</span>
      <span className={accent ? 'font-semibold text-ok' : 'tabular font-semibold'}>{value}</span>
    </div>
  );
}
