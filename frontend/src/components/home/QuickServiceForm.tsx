'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { Flame, Scissors, Wrench, Hammer, Store, MoreHorizontal, Trash2, Zap, Check } from 'lucide-react';
import clsx from 'clsx';
import { useKept } from '@/lib/useKept';
import { api } from '@/lib/api';
import { haptic, confirmDialog } from '@/lib/telegram';
import { money, svcLabel, timeShort, payLabel } from '@/lib/format';
import { useT, type TKey } from '@/lib/i18n';
import type { PaymentMethod, ServiceLog, ServiceType } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { MethodRequisites } from '../cart/Requisites';
import { GlassCard } from '../ui/GlassCard';
import { Button } from '../ui/Button';
import { MoneyInput, Segmented } from '../ui/Field';

const TYPES: { id: ServiceType; icon: React.ElementType }[] = [
  { id: 'welding', icon: Flame },
  { id: 'cutting', icon: Scissors },
  { id: 'repair', icon: Wrench },
  { id: 'fabrication', icon: Hammer },
  { id: 'shop_sale', icon: Store },
  { id: 'other', icon: MoreHorizontal },
];

type ServicePay = Exclude<PaymentMethod, 'debt'>;

/** Ishchi/Admin uchun bosh sahifadagi tezkor xizmat kiritish doskasi */
export function QuickServiceForm() {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const user = useAppStore((s) => s.user)!;
  const requisites = useAppStore((s) => s.shop.payments);
  // Tez tanlanadigan tayyor tavsiflar (yozishni tejaydi) — joriy tilda
  const presets = (st: ServiceType) => t(`qs.p.${st}` as TKey).split(',').filter(Boolean);
  // Naqd, karta + do'konda sozlangan o'tkazma usullari
  const payOptions: ServicePay[] = ['cash', 'card', ...(['mbank', 'odengi'] as const).filter((m) => requisites[m])];
  const [type, setType] = useState<ServiceType>('welding');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number | ''>('');
  const [customer, setCustomer] = useState('');
  const [payment, setPayment] = useState<ServicePay>('cash');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [today, setToday] = useKept<{ services: ServiceLog[]; summary: { count: number; total: number } } | null>('services:today', null);

  const load = useCallback(() => {
    api
      .get<{ services: ServiceLog[]; summary: { count: number; total: number } }>('/services')
      .then(setToday)
      .catch(() => {});
  }, []);

  useEffect(load, [load]);

  const canSave = description.trim().length >= 2 && typeof amount === 'number' && amount > 0;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await api.post('/services', {
        service_type: type,
        description: description.trim(),
        amount,
        payment_method: payment,
        customer_name: customer.trim() || undefined,
      });
      haptic.success();
      setDescription('');
      setAmount('');
      setCustomer('');
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 1400);
      load();
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (s: ServiceLog) => {
    if (!(await confirmDialog(t('qs.confirmDelete', { name: s.description })))) return;
    try {
      await api.del(`/services/${s.id}`);
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <section>
      <div className="mb-2.5 flex items-end justify-between px-1">
        <div>
          <h3 className="section-title flex items-center gap-1.5">
            <Zap className="h-5 w-5 text-bronze" /> {t('qs.title')}
          </h3>
          <div className="text-[12.5px] text-steel">{t('qs.subtitle')}</div>
        </div>
        {today && (
          <div className="text-right">
            <div className="tabular text-[17px] font-bold tracking-[-0.02em]">{money(today.summary.total, false)}</div>
            <div className="text-[11.5px] text-steel">
              {t(user.role === 'admin' ? 'qs.todayAll' : 'qs.todayMine', { n: today.summary.count })}
            </div>
          </div>
        )}
      </div>

      <GlassCard className="space-y-3.5">
        <div className="grid grid-cols-3 gap-2">
          {TYPES.map(({ id, icon: Icon }) => {
            const active = type === id;
            return (
              <motion.button
                key={id}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  haptic.select();
                  setType(id);
                }}
                className={clsx(
                  'flex flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-[12px] font-medium transition-colors',
                  active ? 'bg-graphite text-white shadow-[0_4px_14px_rgba(28,28,30,0.25)]' : 'bg-white/60 text-graphite/75'
                )}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                {svcLabel(id)}
              </motion.button>
            );
          })}
        </div>

        <div>
          <input
            className="field"
            placeholder={t('qs.what')}
            value={description}
            maxLength={500}
            onChange={(e) => setDescription(e.target.value)}
          />
          {presets(type).length > 0 && (
            <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1">
              {presets(type).map((p) => (
                <button
                  key={p}
                  onClick={() => {
                    haptic.select();
                    setDescription(p);
                  }}
                  className="chip shrink-0 bg-black/[0.045] text-graphite/75 active:bg-black/10"
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-[1.3fr_1fr] gap-2">
          <MoneyInput value={amount} onChange={setAmount} placeholder={t('qs.price')} />
          <input className="field" placeholder={t('qs.customer')} value={customer} maxLength={160} onChange={(e) => setCustomer(e.target.value)} />
        </div>

        <Segmented<ServicePay>
          value={payment}
          onChange={setPayment}
          size="sm"
          options={payOptions.map((m) => ({ value: m, label: payLabel(m) }))}
        />
        <MethodRequisites method={payment} />

        <Button block size="lg" variant={justSaved ? 'bronze' : 'primary'} disabled={!canSave} loading={saving} onClick={save}>
          <AnimatePresence mode="wait" initial={false}>
            {justSaved ? (
              <motion.span key="ok" className="flex items-center gap-2" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <Check className="h-5 w-5" /> {t('qs.saved')}
              </motion.span>
            ) : (
              <motion.span key="save" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {t('qs.save')}{typeof amount === 'number' && amount > 0 ? ` · ${money(amount)}` : ''}
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </GlassCard>

      {today && today.services.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <AnimatePresence initial={false}>
            {today.services.slice(0, 6).map((s) => (
              <motion.div
                key={s.id}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-3 rounded-2xl bg-white/50 px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-medium">{s.description}</div>
                  <div className="truncate text-[12px] text-steel">
                    {timeShort(s.created_at)} · {svcLabel(s.service_type)} · {payLabel(s.payment_method)}
                    {user.role === 'admin' && s.staff_name ? ` · ${s.staff_name}` : ''}
                  </div>
                </div>
                <div className="tabular text-[14px] font-semibold">{money(s.amount, false)}</div>
                <button aria-label={t('btn.delete')} onClick={() => remove(s)} className="p-1 text-steel/70">
                  <Trash2 className="h-4 w-4" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
