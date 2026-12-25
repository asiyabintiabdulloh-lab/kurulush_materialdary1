'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { mediaSrc } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { haptic, openExternal } from '@/lib/telegram';
import type { PaymentMethod, TransferTarget } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';

/** Pul qayerga o'tkaziladi: MBank QR, telefon raqami, karta raqami va qabul qiluvchi */
export function Requisites({ to }: { to: TransferTarget }) {
  const t = useT();
  const qr = mediaSrc(to.qr);
  const holder = [to.holder, to.bank].filter(Boolean).join(' · ');
  return (
    <>
      {qr && (
        <button type="button" onClick={() => openExternal(qr)} className="block w-full rounded-2xl bg-white p-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="MBank QR" className="mx-auto h-56 w-56 max-w-full object-contain" />
          <span className="mt-1.5 block text-[12px] leading-snug text-steel">{t('pay.qrOpen')}</span>
        </button>
      )}
      {to.phone && <CopyRow label={t('pay.phone')} value={to.phone} copyValue={to.phone.replace(/\s/g, '')} />}
      {to.phone_holder && to.phone_holder !== to.holder && <Row label={t('pay.holder')} value={to.phone_holder} />}
      {to.number && <CopyRow label={t('pay.cardNumber')} value={to.number} copyValue={to.number.replace(/\s/g, '')} />}
      {holder && <Row label={t('pay.holder')} value={holder} />}
    </>
  );
}

/** «Карта» yoki «MBank» tanlanganda darhol chiqadigan QR va raqam (rekvizit kiritilgan bo'lsa) */
export function MethodRequisites({ method }: { method: PaymentMethod }) {
  const payments = useAppStore((s) => s.shop.payments);
  const to: TransferTarget | undefined = method === 'cash' || method === 'debt' ? undefined : payments[method];
  if (!to) return null;
  return (
    <div className="mt-2 w-full space-y-2 rounded-3xl bg-black/[0.035] p-2.5 text-left">
      <Requisites to={to} />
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

export function CopyRow({ label, value, copyValue, suffix }: { label: string; value: string; copyValue: string; suffix?: string }) {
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
