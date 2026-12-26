'use client';

import { useCallback, useEffect, useState } from 'react';
import { DoorOpen, Plus } from 'lucide-react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { GATE_STATUSES, gateDate, gateDateTime, gateMoney, type GateListItem, type GateStatus } from '@/lib/gate';
import { useLang } from '@/lib/i18n';
import { haptic } from '@/lib/telegram';
import { useKept } from '@/lib/useKept';
import { useAppStore } from '@/store/useAppStore';
import { useGateStore } from '@/store/useGateStore';
import { IconButton } from '../ui/Button';
import { EmptyState, Skeleton } from '../ui/Field';
import { useNewGateOrder } from './GateHome';
import { GateBadge, useG } from './shared';

/** «Tarix»: ustaning darvoza zakazlari (admin hammanikini ko'radi) */
export function GateHistory() {
  const g = useG();
  const lang = useLang();
  const toast = useAppStore((s) => s.toast);
  const revision = useGateStore((s) => s.revision);
  const openNew = useNewGateOrder();
  const [orders, setOrders] = useKept<GateListItem[] | null>('gate:list', null);
  const [status, setStatus] = useState<GateStatus | 'all'>('all');

  const load = useCallback(async () => {
    try {
      setOrders((await api.get<{ orders: GateListItem[] }>('/gate-orders')).orders);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [setOrders, toast]);

  useEffect(() => {
    load();
  }, [load, revision]);

  const shown = (orders ?? []).filter((o) => status === 'all' || o.status === status);

  return (
    <div className="px-5" style={{ paddingTop: 'calc(14px + var(--safe-top))' }}>
      <div className="mb-3 flex items-center justify-between px-1">
        <h1 className="text-[24px] font-bold tracking-[-0.03em]">{g('gate.title')}</h1>
        <IconButton label={g('gate.new')} onClick={openNew}>
          <Plus className="h-5 w-5" />
        </IconButton>
      </div>

      <div className="no-scrollbar -mx-5 mb-3 flex gap-1.5 overflow-x-auto px-5">
        {(['all', ...GATE_STATUSES] as const).map((s) => (
          <button
            key={s}
            onClick={() => {
              haptic.select();
              setStatus(s);
            }}
            className={clsx('chip shrink-0 !px-3 !py-1.5 text-[13px]', status === s ? 'bg-graphite text-white' : 'glass text-graphite/75')}
          >
            {s === 'all' ? g('gate.all') : g(`status.${s}`)}
          </button>
        ))}
      </div>

      {!orders ? (
        <Skeleton className="h-56" />
      ) : shown.length === 0 ? (
        <EmptyState icon={<DoorOpen className="h-7 w-7" />} title={g('gate.empty')} />
      ) : (
        <div className="space-y-2">
          {shown.map((o) => (
            <button
              key={o.id}
              onClick={() => useGateStore.setState({ detailId: o.id })}
              className={clsx('glass block w-full rounded-3xl p-3.5 text-left active:scale-[0.99]', o.approval_unseen && 'ring-2 ring-ok/60')}
            >
              <div className="flex items-center gap-2">
                <span className="tabular text-[13px] font-semibold text-graphite/60">№ {o.id}</span>
                <GateBadge status={o.status} />
                <span className="ml-auto text-[11.5px] text-graphite/60">{gateDateTime(o.created_at)}</span>
              </div>
              <div className="mt-1.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-semibold">{o.customer_name}</div>
                  <div className="truncate text-[12.5px] text-graphite/60">{[o.gate_type, gateDate(o.ready_date)].filter(Boolean).join(' · ')}</div>
                </div>
                {!!o.price && <div className="tabular shrink-0 text-[15px] font-bold">{gateMoney(o.price, o.currency, lang)}</div>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
