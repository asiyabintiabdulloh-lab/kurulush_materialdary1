'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Phone, MapPin, CheckCircle2, Inbox, Printer } from 'lucide-react';
import clsx from 'clsx';
import { useKept } from '@/lib/useKept';
import { api, mediaSrc } from '@/lib/api';
import { haptic, confirmDialog, openExternal } from '@/lib/telegram';
import { dateTime, itemQty, itemTitle, money, payLabel, payStatusLabel, phonePretty, STATUS_FLOW, statusLabel } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { Order, OrderStatus } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '../ui/BottomSheet';
import { OrderMoney } from './OrderMoney';
import { Button } from '../ui/Button';
import { EmptyState, Skeleton } from '../ui/Field';

export const STATUS_TONE: Record<OrderStatus, string> = {
  new: 'bg-bronze-100 text-bronze-700',
  confirmed: 'bg-graphite/10 text-graphite',
  measuring: 'bg-graphite/10 text-graphite',
  in_production: 'bg-graphite/10 text-graphite',
  installing: 'bg-graphite/10 text-graphite',
  completed: 'bg-ok/10 text-ok',
  cancelled: 'bg-black/[0.05] text-steel',
};

const PAY_TONE = { unpaid: 'text-warn', pending: 'text-warn', paid: 'text-ok', debt: 'text-danger' } as const;

/** Ishchi/Admin: kelgan buyurtmalar va ish jarayoni bosqichlari */
export function OrdersBoard() {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [status, setStatus] = useState<OrderStatus | 'active'>('active');
  const [orders, setOrders] = useKept<Order[] | null>(`orders:${status}`, null);
  const [counts, setCounts] = useKept<Record<string, number>>('orders:counts', {});
  const [selected, setSelected] = useState<Order | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ orders: Order[]; counts: { status: OrderStatus; count: number }[] }>('/orders', {
        status: status === 'active' ? undefined : status,
        limit: 100,
      });
      setOrders(status === 'active' ? r.orders.filter((o) => o.status !== 'completed' && o.status !== 'cancelled') : r.orders);
      setCounts(Object.fromEntries(r.counts.map((c) => [c.status, c.count])));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [status, toast, setOrders, setCounts]);

  useEffect(() => {
    load();
  }, [load]);

  const activeCount = STATUS_FLOW.slice(0, -1).reduce((s, k) => s + (counts[k] ?? 0), 0);
  const filters: { id: OrderStatus | 'active'; label: string; count?: number }[] = [
    { id: 'active', label: t('ord.active'), count: activeCount },
    ...(['new', 'measuring', 'in_production', 'installing', 'completed', 'cancelled'] as OrderStatus[]).map((s) => ({ id: s, label: statusLabel(s), count: counts[s] })),
  ];

  return (
    <div className="space-y-3">
      <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => {
              haptic.select();
              setStatus(f.id);
            }}
            className={clsx('chip shrink-0 !px-3 !py-1.5 text-[13px]', status === f.id ? 'bg-graphite text-white' : 'glass text-graphite/75')}
          >
            {f.label}
            {!!f.count && <span className="tabular opacity-60">{f.count}</span>}
          </button>
        ))}
      </div>

      {!orders ? (
        <Skeleton className="h-56" />
      ) : orders.length === 0 ? (
        <EmptyState icon={<Inbox className="h-7 w-7" />} title={t('ord.none')} />
      ) : (
        <div className="space-y-2">
          {orders.map((o) => (
            <button key={o.id} onClick={() => setSelected(o)} className="glass block w-full rounded-3xl p-3.5 text-left active:scale-[0.99]">
              <div className="flex items-center gap-2">
                <span className="tabular text-[13px] font-semibold text-steel">#{o.id}</span>
                <span className={clsx('chip !py-0.5 text-[11px]', STATUS_TONE[o.status])}>{statusLabel(o.status)}</span>
                <span className="ml-auto text-[11.5px] text-steel">{dateTime(o.created_at)}</span>
              </div>
              <div className="mt-1.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-semibold">{o.customer_name}</div>
                  <div className="truncate text-[12.5px] text-graphite/60">{o.items.map((i) => `${itemTitle(i)} ${itemQty(i)}`).join(', ')}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="tabular text-[15px] font-bold">{money(o.total, false)}</div>
                  <div className={clsx('text-[11px] font-medium', PAY_TONE[o.payment_status])}>
                    {payLabel(o.payment_method)} · {o.paid_amount > 0 && o.paid_amount < o.total ? `${t('ord.rest')} ${money(o.total - o.paid_amount, false)}` : payStatusLabel(o.payment_status)}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <OrderSheet
        order={selected}
        onClose={() => setSelected(null)}
        onChanged={(o) => {
          setSelected(o);
          load();
        }}
      />
    </div>
  );
}

function OrderSheet({ order, onClose, onChanged }: { order: Order | null; onClose: () => void; onChanged: (o: Order) => void }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (key: string, fn: () => Promise<{ order: Order }>, ok: string) => {
    setBusy(key);
    try {
      const { order: updated } = await fn();
      haptic.success();
      toast(ok, 'ok');
      // Ro'yxatdagi ko'rinish uchun qisqa maydonlarni saqlab qolamiz
      onChanged({ ...order!, ...updated, items: order!.items, bumps: order!.bumps });
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  if (!order) return <BottomSheet open={false} onClose={onClose}>{null}</BottomSheet>;

  const idx = STATUS_FLOW.indexOf(order.status);
  const next = idx >= 0 && idx < STATUS_FLOW.length - 1 ? STATUS_FLOW[idx + 1] : null;
  const rest = order.total - order.paid_amount;
  const closed = order.status === 'completed' || order.status === 'cancelled';

  return (
    <BottomSheet open={!!order} onClose={onClose} title={t('ord.title', { id: order.id })}>
      <div className="space-y-4 pt-3">
        {/* Bosqichlar */}
        <div className="flex items-center gap-1">
          {STATUS_FLOW.map((s, i) => (
            <div key={s} className="flex-1">
              <div className={clsx('h-1.5 rounded-full', order.status === 'cancelled' ? 'bg-black/10' : i <= idx ? 'bg-graphite' : 'bg-black/10')} />
              <div className={clsx('mt-1 truncate text-center text-[9.5px]', i === idx ? 'font-semibold text-graphite' : 'text-steel')}>{statusLabel(s)}</div>
            </div>
          ))}
        </div>

        <div className="space-y-2 rounded-2xl bg-white/60 p-3.5">
          <div className="text-[16px] font-semibold">{order.customer_name}</div>
          <button onClick={() => openExternal(`tel:+${order.customer_phone}`)} className="tabular flex items-center gap-2 text-[14px] text-bronze-700">
            <Phone className="h-4 w-4" /> {phonePretty(order.customer_phone)}
          </button>
          {order.address && (
            <div className="flex items-start gap-2 text-[14px] text-graphite/75">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" /> {order.address}
            </div>
          )}
          {order.note && <div className="rounded-xl bg-black/[0.03] p-2.5 text-[13px] text-graphite/75">{order.note}</div>}
        </div>

        <div className="divide-y divide-black/[0.04] rounded-2xl bg-white/60">
          {order.items.map((i, k) => (
            <div key={k} className="flex justify-between gap-3 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-[14px] font-medium">
                  {itemTitle(i)} <span className="text-steel">{itemQty(i)}</span>
                </div>
                {(i.color_name || i.pattern_names?.length > 0) && (
                  <div className="text-[12px] text-steel">{[i.color_name, ...(i.pattern_names ?? [])].filter(Boolean).join(' · ')}</div>
                )}
              </div>
              <div className="tabular shrink-0 text-[14px] font-semibold">{money(i.line_total, false)}</div>
            </div>
          ))}
          {order.bumps.map((b, k) => (
            <div key={`b${k}`} className="flex justify-between px-3.5 py-2.5 text-[13.5px]">
              <span className="text-bronze-700">+ {b.name}</span>
              <span className="tabular font-semibold">{money(b.price, false)}</span>
            </div>
          ))}
          <div className="flex justify-between px-3.5 py-3">
            <span className="font-semibold">{t('ord.total')}</span>
            <span className="tabular text-[17px] font-bold">{money(order.total)}</span>
          </div>
        </div>

        <OrderMoney order={order} busy={busy} run={run} />

        {/* A4 varaq: tashqi brauzerda ochiladi (Telegram ichida pechat ishlamaydi) */}
        <Button
          block
          variant="glass"
          loading={busy === 'print'}
          onClick={async () => {
            setBusy('print');
            try {
              const { path } = await api.post<{ path: string }>(`/orders/${order.id}/print-link`);
              haptic.tap();
              openExternal(mediaSrc(path)!);
            } catch (e) {
              haptic.error();
              toast((e as Error).message, 'error');
            } finally {
              setBusy(null);
            }
          }}
        >
          <Printer className="h-5 w-5" /> {t('ord.print')}
        </Button>

        {!closed && (
          <div className="space-y-2">
            {next && (
              <Button
                block
                size="lg"
                loading={busy === 'next'}
                onClick={async () => {
                  // Yakunlashda ostatok to'liq olingan deb kirimga yoziladi — avval so'raymiz
                  if (next === 'completed' && rest > 0 && order.payment_status !== 'debt' && !(await confirmDialog(t('ord.confirmDone', { rest: money(rest) })))) return;
                  run('next', () => api.patch(`/orders/${order.id}/status`, { status: next }), t('ord.statusChanged', { status: statusLabel(next) }));
                }}
              >
                {next === 'completed' ? <CheckCircle2 className="h-5 w-5" /> : null}
                {next === 'completed' ? t('ord.markDone') : t('ord.nextStep', { status: statusLabel(next) })}
                {next !== 'completed' && <ChevronRight className="h-5 w-5" />}
              </Button>
            )}
            {(order.payment_status === 'unpaid' || order.payment_status === 'pending') && (
              <Button block variant="glass" loading={busy === 'paid'} onClick={() => run('paid', () => api.post(`/orders/${order.id}/paid`), t('ord.paid'))}>
                {t('ord.restPaid', { rest: money(rest) })}
              </Button>
            )}
            <Button
              block
              variant="danger"
              size="sm"
              loading={busy === 'cancel'}
              onClick={async () => {
                if (await confirmDialog(order.paid_amount > 0 && order.payment_status !== 'debt' ? t('ord.confirmCancelPaid', { id: order.id, paid: money(order.paid_amount) }) : t('ord.confirmCancel', { id: order.id }))) {
                  run('cancel', () => api.patch(`/orders/${order.id}/status`, { status: 'cancelled' }), t('ord.cancelled'));
                }
              }}
            >
              {t('ord.cancel')}
            </Button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
