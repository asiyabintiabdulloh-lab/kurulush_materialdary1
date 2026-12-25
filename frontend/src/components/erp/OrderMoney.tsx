'use client';

import { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { haptic } from '@/lib/telegram';
import { money, payLabel, payStatusLabel } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { Order, PaymentMethod } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { useAvailableMethods } from '../cart/PaymentMethods';
import { MethodRequisites } from '../cart/Requisites';
import { Button } from '../ui/Button';
import { Field, MoneyInput, Segmented } from '../ui/Field';

type Receive = Exclude<PaymentMethod, 'debt'>;
type Run = (key: string, fn: () => Promise<{ order: Order }>, ok: string) => Promise<void>;

/** Umumiy summa · zaklat · ostatok. Mijoz va xodim uchun bir xil ko'rinish */
export function MoneySummary({ order }: { order: Order }) {
  const t = useT();
  const rest = order.total - order.paid_amount;
  return (
    <div className="space-y-1.5 text-[14px]">
      <Line label={t('ord.totalSum')} value={money(order.total)} />
      <Line label={t(rest > 0 ? 'ord.deposit' : 'ord.paidSum')} value={money(order.paid_amount)} tone="text-ok" />
      {order.paid_amount === 0 && order.deposit > 0 && <Line label={t('ord.depositWait')} value={money(order.deposit)} tone="text-warn" />}
      <Line label={t('ord.rest')} value={money(rest)} strong tone={rest > 0 ? 'text-danger' : 'text-ok'} />
    </div>
  );
}

function Line({ label, value, tone, strong }: { label: string; value: string; tone?: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={strong ? 'font-semibold' : 'text-graphite/65'}>{label}</span>
      <span className={clsx('tabular font-bold', strong && 'text-[17px]', tone)}>{value}</span>
    </div>
  );
}

/** Xodim: umumiy summani o'zgartirish va zaklat / to'lov qabul qilish */
export function OrderMoney({ order, busy, run }: { order: Order; busy: string | null; run: Run }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const methods = useAvailableMethods()
    .map((m) => m.id)
    .filter((m): m is Receive => m !== 'debt');
  const rest = order.total - order.paid_amount;
  const editable = order.status !== 'cancelled' && order.payment_status !== 'debt';

  const [total, setTotal] = useState<number | '' | null>(null);
  const [amount, setAmount] = useState<number | ''>('');
  const [method, setMethod] = useState<Receive>('cash');

  // Boshqa buyurtma ochilsa yoki to'lov olinsa — maydonlar yangilanadi (kutilayotgan zaklat tayyor turadi)
  useEffect(() => {
    setTotal(null);
    setAmount(order.paid_amount === 0 && order.deposit > 0 ? order.deposit : '');
    setMethod(order.payment_method === 'debt' ? 'cash' : order.payment_method);
  }, [order.id, order.paid_amount, order.deposit, order.total, order.payment_method]);

  const left = rest - (amount || 0);

  const fail = () => {
    haptic.error();
    toast(t('ord.tooMuch'), 'error');
  };

  return (
    <div className="space-y-3 rounded-2xl bg-white/60 p-3.5">
      <div className="flex items-center justify-between text-[13px]">
        <span className="text-graphite/70">
          {payLabel(order.payment_method)}
          {order.payment_method !== 'cash' && order.payment_method !== 'debt' && (
            <span className="block text-[11.5px] text-steel">{t('ord.ref', { ref: `#${order.id}` })}</span>
          )}
        </span>
        <span className={clsx('font-semibold', order.payment_status === 'paid' ? 'text-ok' : order.payment_status === 'debt' ? 'text-danger' : 'text-warn')}>
          {payStatusLabel(order.payment_status)}
        </span>
      </div>
      <MoneySummary order={order} />

      {editable && order.status !== 'completed' && (
        <>
          {total === null ? (
            <button onClick={() => setTotal(Math.round(order.total))} className="flex items-center gap-1.5 text-[13px] font-semibold text-bronze">
              <Pencil className="h-3.5 w-3.5" /> {t('ord.editTotal')}
            </button>
          ) : (
            <div className="flex items-end gap-2">
              <Field label={t('ord.totalSum')} className="flex-1">
                <MoneyInput value={total} onChange={setTotal} autoFocus />
              </Field>
              <Button
                loading={busy === 'total'}
                disabled={!total}
                className="!h-[50px]"
                onClick={() => {
                  if ((total || 0) < order.paid_amount) return fail();
                  run('total', () => api.patch(`/orders/${order.id}/total`, { total }), t('state.saved'));
                }}
              >
                {t('btn.save')}
              </Button>
            </div>
          )}
        </>
      )}

      {editable && rest > 0 && (
        <div className="space-y-2.5 border-t border-black/[0.06] pt-3">
          <Field label={t(order.paid_amount > 0 ? 'ord.nextPayment' : 'ord.deposit')}>
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Segmented<Receive> value={method} onChange={setMethod} size="sm" options={methods.map((m) => ({ value: m, label: payLabel(m) }))} />
          <MethodRequisites method={method} />
          <div className="flex justify-between text-[14px]">
            <span className="text-graphite/65">{t('ord.restAfter')}</span>
            <span className={clsx('tabular font-bold', left < 0 && 'text-danger')}>{left < 0 ? t('ord.tooMuch') : money(left)}</span>
          </div>
          <Button
            block
            variant="bronze"
            loading={busy === 'pay'}
            disabled={!amount}
            onClick={() => (left < 0 ? fail() : run('pay', () => api.post(`/orders/${order.id}/payments`, { amount, method }), t('debt.payReceived')))}
          >
            {t('debt.takePay')}
          </Button>
        </div>
      )}
    </div>
  );
}
