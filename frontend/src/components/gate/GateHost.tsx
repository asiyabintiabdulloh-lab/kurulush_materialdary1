'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';
import { gt } from '@/lib/gate';
import { getLang } from '@/lib/i18n';
import { haptic } from '@/lib/telegram';
import { useAppStore } from '@/store/useAppStore';
import { useGateStore } from '@/store/useGateStore';
import { GateDetailSheet } from './GateDetailSheet';
import { GateFormSheet } from './GateFormSheet';

const POLL_MS = 30_000;

/** Zakaz oynalari va «mijoz tasdiqladi» bildirishnomasi (faqat usta/admin uchun ulanadi) */
export function GateHost() {
  const userId = useAppStore((s) => s.user!.id);

  useEffect(() => {
    useGateStore.getState().reset(userId);
    const told = new Set<number>();
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const { orders } = await api.get<{ orders: { id: number; customer_name: string }[] }>('/gate-orders/unseen');
        const fresh = orders.filter((o) => !told.has(o.id));
        // Zakaz ko'rilgach o'chadi; keyingi versiya tasdiqlansa — yana xabar beramiz
        told.clear();
        orders.forEach((o) => told.add(o.id));
        useGateStore.setState({ unseen: orders.length });
        if (!fresh.length) return;
        haptic.success();
        fresh.slice(0, 3).forEach((o) => useAppStore.getState().toast(gt(getLang(), 'gate.approvedToast', { name: o.customer_name }), 'ok'));
        useGateStore.getState().bump();
      } catch {
        /* keyingi safar */
      }
    };
    check();
    const timer = setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    // Zakaz ochilganda server uni "ko'rildi" deb belgilaydi — belgini ham yangilaymiz
    const unsub = useGateStore.subscribe((s, prev) => {
      if (prev.detailId !== null && s.detailId === null) check();
    });
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      unsub();
    };
  }, [userId]);

  return (
    <>
      <GateFormSheet />
      <GateDetailSheet />
    </>
  );
}
