'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { money, payLabel } from '@/lib/format';
import { useT, type TKey } from '@/lib/i18n';
import { haptic } from '@/lib/telegram';
import type { PaymentInfo } from '@/lib/types';

/**
 * Buyurtmadan keyin: MBank / О!Деньги / karta rekvizitlari, aniq summa va izoh (#buyurtma raqami).
 * Har bir qiymatni bitta bosishda nusxalash mumkin — mijoz bank ilovasiga qo'yadi.
 */
export function PaymentPanel({ info }: { info: PaymentInfo }) {
  const t = useT();
  const target = info.method === 'card' ? info.number : info.phone;

  return (
    <div className="mt-4 w-full space-y-2 rounded-3xl bg-black/[0.035] p-3.5 text-left">
      <div className="text-[13px] font-semibold text-graphite">{payLabel(info.method)}</div>
      <p className="text-[12.5px] leading-snug text-graphite/65">{t(`pay.howTo.${info.method}` as TKey)}</p>
      <CopyRow label={t(info.is_deposit ? 'ord.deposit' : 'pay.amount')} value={money(info.amount, false)} copyValue={String(Math.round(info.amount))} suffix={t('money.unit')} />
      {target && <CopyRow label={info.method === 'card' ? t('pay.cardNumber') : t('pay.phone')} value={target} copyValue={target.replace(/\s/g, '')} />}
      {info.holder && <Row label={t('pay.holder')} value={[info.holder, info.bank].filter(Boolean).join(' · ')} />}
      <CopyRow label={t('pay.comment')} value={info.reference} copyValue={info.reference} />
      <p className="pt-1 text-[11.5px] leading-snug text-steel">{t('pay.after')}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/70 px-3 py-2.5">
      <span className="text-[12px] text-steel">{label}</span>
      <span className="text-right text-[13.5px] font-semibold">{value}</span>
    </div>
  );
}

function CopyRow({ label, value, copyValue, suffix }: { label: string; value: string; copyValue: string; suffix?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyValue);
    } catch {
      // Eski WebView: vaqtinchalik maydon orqali
      const el = document.createElement('textarea');
      el.value = copyValue;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      el.remove();
    }
    haptic.success();
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white/70 px-3 py-2.5 text-left active:bg-white"
      aria-label={`${t('btn.copy')}: ${label}`}
    >
      <span className="text-[12px] text-steel">{label}</span>
      <span className="flex items-center gap-2">
        <span className="tabular whitespace-nowrap text-[14px] font-bold tracking-[-0.01em]">
          {value}
          {suffix && <span className="ml-1 text-[12px] font-semibold text-steel">{suffix}</span>}
        </span>
        {copied ? <Check className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4 text-steel" />}
      </span>
    </button>
  );
}
