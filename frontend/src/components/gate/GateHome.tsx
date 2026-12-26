'use client';

import { DoorOpen, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import type { Craftsman, Currency, GateLang } from '@/lib/gate';
import { userName } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import { useGateStore } from '@/store/useGateStore';
import { Button } from '../ui/Button';
import { useG } from './shared';

export interface GateMeta {
  craftsmen: Craftsman[];
  last: { master_name: string | null; master_phone: string | null; currency: Currency; lang: GateLang } | null;
  today: string;
}

/** Yangi zakaz formasini ochadi; tugallanmagani bo'lsa — o'shani davom ettiradi */
export function useNewGateOrder() {
  const user = useAppStore((s) => s.user)!;
  const toast = useAppStore((s) => s.toast);
  return async () => {
    const { form } = useGateStore.getState();
    if (form && form.id === null) return useGateStore.setState({ formOpen: true });
    try {
      const { last, today } = await api.get<GateMeta>('/gate-orders/meta');
      useGateStore.setState({
        formOpen: true,
        form: {
          id: null,
          sent: false,
          craftsman_id: null,
          data: {
            lang: last?.lang ?? 'uz',
            customer_name: '', whatsapp: '+996 ', phone: '', address: '', drawing_id: null,
            gate_type: '', height_cm: '', width_cm: '', wicket_side: 'none', wicket_width_cm: '',
            color: '', color_hex: null, note: '', price: '', deposit: '', currency: last?.currency ?? 'KGS',
            accepted_date: today, ready_date: '',
            master_name: last?.master_name ?? userName(user),
            master_phone: last?.master_phone ? `+${last.master_phone}` : user.phone ? `+${user.phone}` : '+996 ',
            receiver_name: '', receiver_phone: '', receiver_relation: '',
          },
        },
      });
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
}

/** Bosh sahifadagi asosiy ish tugmasi (usta va admin uchun) */
export function GateHomeCard() {
  const g = useG();
  const openNew = useNewGateOrder();
  const unfinished = useGateStore((s) => s.form !== null && s.form.id === null);
  return (
    <section className="glass rounded-[28px] p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-bronze-100 text-bronze-700">
          <DoorOpen className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold tracking-[-0.02em]">{g('gate.title')}</h2>
          <p className="mt-0.5 text-[13px] leading-snug text-graphite/65">{g('gate.newText')}</p>
        </div>
      </div>
      <Button block size="lg" variant="bronze" className="mt-3.5" icon={<Plus className="h-5 w-5" />} onClick={openNew}>
        {g(unfinished ? 'gate.continue' : 'gate.new')}
      </Button>
    </section>
  );
}
