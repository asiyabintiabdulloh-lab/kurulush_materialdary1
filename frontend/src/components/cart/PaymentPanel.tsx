'use client';

import { money, payLabel } from '@/lib/format';
import { useT, type TKey } from '@/lib/i18n';
import type { PaymentInfo } from '@/lib/types';
import { CopyRow, Requisites } from './Requisites';

/**
 * Buyurtmadan keyin: MBank / О!Деньги / karta rekvizitlari, aniq summa va izoh (#buyurtma raqami).
 * Har bir qiymatni bitta bosishda nusxalash mumkin — mijoz bank ilovasiga qo'yadi.
 */
export function PaymentPanel({ info }: { info: PaymentInfo }) {
  const t = useT();
  // QR bo'lsa — skanerlash; karta raqami kiritilmagan bo'lsa — MBank raqami bo'yicha o'tkazma
  const howTo = info.qr ? 'qr' : info.method === 'card' && !info.number ? 'mbank' : info.method;

  return (
    <div className="mt-4 w-full space-y-2 rounded-3xl bg-black/[0.035] p-3.5 text-left">
      <div className="text-[13px] font-semibold text-graphite">{payLabel(info.method)}</div>
      <p className="text-[12.5px] leading-snug text-graphite/65">{t(`pay.howTo.${howTo}` as TKey)}</p>
      <CopyRow label={t(info.is_deposit ? 'ord.deposit' : 'pay.amount')} value={money(info.amount, false)} copyValue={String(Math.round(info.amount))} suffix={t('money.unit')} />
      <Requisites to={info} />
      <CopyRow label={t('pay.comment')} value={info.reference} copyValue={info.reference} />
      <p className="pt-1 text-[11.5px] leading-snug text-steel">{t('pay.after')}</p>
    </div>
  );
}
