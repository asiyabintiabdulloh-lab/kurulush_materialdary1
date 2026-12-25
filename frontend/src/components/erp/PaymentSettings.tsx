'use client';

import { useEffect, useState } from 'react';
import { CreditCard, Smartphone, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { haptic } from '@/lib/telegram';
import { useT } from '@/lib/i18n';
import type { PaymentRequisites, PaymentSettings as Settings } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '../ui/Button';
import { Field, Skeleton } from '../ui/Field';
import { SingleImageUploader } from '../ui/ImageUploader';

/** Admin: mijozlar pul o'tkazadigan MBank raqami, О!Деньги va karta */
export function PaymentSettings() {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const setPayments = useAppStore((s) => s.setPayments);
  const [f, setF] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<{ settings: Settings }>('/settings/payments')
      .then((r) => setF(r.settings))
      .catch((e) => toast((e as Error).message, 'error'));
  }, [toast]);

  if (!f) return <Skeleton className="h-72" />;

  const input = (k: keyof Settings, placeholder: string, tel = false) => (
    <input
      className={tel ? 'field tabular' : 'field'}
      inputMode={tel ? 'tel' : 'text'}
      value={f[k]}
      placeholder={placeholder}
      maxLength={120}
      onChange={(e) => setF({ ...f, [k]: e.target.value })}
    />
  );

  const save = async () => {
    setBusy(true);
    try {
      const r = await api.patch<{ settings: Settings; payments: PaymentRequisites }>('/settings/payments', f);
      setF(r.settings);
      setPayments(r.payments);
      haptic.success();
      toast(t('state.saved'), 'ok');
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="glass space-y-3 rounded-3xl p-4">
        <div className="flex items-center gap-2 text-[16px] font-semibold">
          <Smartphone className="h-5 w-5 text-bronze" /> MBank
        </div>
        <Field label={t('set.mbankPhone')} hint={t('set.mbankHint')}>
          {input('mbank_phone', '+996 555 123 456', true)}
        </Field>
        <Field label={t('set.holder')}>{input('mbank_holder', t('set.holderPh'))}</Field>
        <Field label={t('set.mbankQr')} hint={t('set.mbankQrHint')}>
          <SingleImageUploader contain aspect="aspect-square" value={f.mbank_qr || null} onChange={(url) => setF({ ...f, mbank_qr: url ?? '' })} />
        </Field>
      </div>

      <div className="glass space-y-3 rounded-3xl p-4">
        <div className="flex items-center gap-2 text-[16px] font-semibold">
          <CreditCard className="h-5 w-5 text-bronze" /> {t('pay.card')}
        </div>
        <Field label={t('pay.cardNumber')} hint={t('set.cardHint')}>
          {input('card_number', '0000 0000 0000 0000', true)}
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('set.holder')}>{input('card_holder', t('set.holderPh'))}</Field>
          <Field label={t('set.bank')}>{input('card_bank', 'MBank')}</Field>
        </div>
      </div>

      <div className="glass space-y-3 rounded-3xl p-4">
        <div className="flex items-center gap-2 text-[16px] font-semibold">
          <Wallet className="h-5 w-5 text-bronze" /> {t('pay.odengi')}
        </div>
        <Field label={t('set.odengiPhone')} hint={t('set.emptyHint')}>
          {input('odengi_phone', '+996 700 123 456', true)}
        </Field>
      </div>

      <Button block size="lg" loading={busy} onClick={save}>
        {t('btn.save')}
      </Button>
    </div>
  );
}
