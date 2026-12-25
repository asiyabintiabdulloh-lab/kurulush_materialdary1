'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { BarChart3, ClipboardList, Package, HandCoins, Tags, Users, ShoppingBag, Phone, Wallet, LogOut } from 'lucide-react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { haptic, openExternal } from '@/lib/telegram';
import { dateTime, itemQty, itemTitle, money, payLabel, roleLabel, STATUS_FLOW, statusLabel, userName } from '@/lib/format';
import type { Order, PaymentInfo } from '@/lib/types';
import { useT, type TKey } from '@/lib/i18n';
import { sessionToken, setSessionToken } from '@/lib/session';
import { LangList } from '../ui/LangSwitch';
import { PaymentPanel } from '../cart/PaymentPanel';
import { isAdminRole, isStaffRole, useAppStore } from '@/store/useAppStore';
import { FinanceDashboard } from '../erp/FinanceDashboard';
import { InventoryManager } from '../erp/InventoryManager';
import { DebtsManager } from '../erp/DebtsManager';
import { AdminPriceEditor } from '../erp/AdminPriceEditor';
import { OrdersBoard, STATUS_TONE } from '../erp/OrdersBoard';
import { PaymentSettings } from '../erp/PaymentSettings';
import { MoneySummary } from '../erp/OrderMoney';
import { InstallButton } from '../ui/InstallApp';
import { StaffManager } from '../erp/StaffManager';
import { Button } from '../ui/Button';
import { EmptyState, Skeleton } from '../ui/Field';

type Section = 'finance' | 'orders' | 'inventory' | 'debts' | 'prices' | 'payments' | 'staff' | 'my';

const SECTIONS: { id: Section; label: TKey; icon: React.ElementType; admin?: boolean }[] = [
  { id: 'finance', label: 'sec.finance', icon: BarChart3, admin: true },
  { id: 'orders', label: 'sec.orders', icon: ClipboardList },
  { id: 'debts', label: 'sec.debts', icon: HandCoins },
  { id: 'inventory', label: 'sec.inventory', icon: Package },
  { id: 'prices', label: 'sec.prices', icon: Tags, admin: true },
  { id: 'payments', label: 'sec.payments', icon: Wallet, admin: true },
  { id: 'staff', label: 'sec.staff', icon: Users, admin: true },
];

export function ProfileScreen() {
  const t = useT();
  const user = useAppStore((s) => s.user)!;
  const staff = isStaffRole(user);
  const admin = isAdminRole(user);
  const sections = SECTIONS.filter((s) => !s.admin || admin);
  const [section, setSection] = useState<Section>(admin ? 'finance' : staff ? 'orders' : 'my');

  return (
    <div className="px-5" style={{ paddingTop: 'calc(14px + var(--safe-top))' }}>
      <ProfileCard />

      {staff ? (
        <>
          <div className="no-scrollbar sticky top-0 z-20 -mx-5 mt-5 flex gap-1.5 overflow-x-auto bg-gradient-to-b from-ivory via-ivory/95 to-ivory/0 px-5 pb-3 pt-2">
            {sections.map(({ id, label, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  onClick={() => {
                    if (!active) haptic.select();
                    setSection(id);
                  }}
                  className={clsx('relative flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-semibold', active ? 'text-white' : 'glass text-graphite/75')}
                >
                  {active && (
                    <motion.span layoutId="erp-pill" className="absolute inset-0 rounded-full bg-graphite" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />
                  )}
                  <Icon className="relative h-4 w-4" />
                  <span className="relative">{t(label)}</span>
                </button>
              );
            })}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={section} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              {section === 'finance' && <FinanceDashboard />}
              {section === 'orders' && <OrdersBoard />}
              {section === 'inventory' && <InventoryManager />}
              {section === 'debts' && <DebtsManager />}
              {section === 'prices' && <AdminPriceEditor />}
              {section === 'payments' && <PaymentSettings />}
              {section === 'staff' && <StaffManager />}
            </motion.div>
          </AnimatePresence>
        </>
      ) : (
        <div className="mt-6">
          <MyOrders />
        </div>
      )}

      <div className="mt-7">
        <h2 className="section-title mb-2.5 px-1">{t('prof.language')}</h2>
        <LangList />
      </div>

      <div className="mt-5 space-y-2">
        <InstallButton />
        <SignOutButton />
      </div>
    </div>
  );
}

/** Faqat telefon ekranidagi ilovada (bot orqali kirilgan sessiya) */
function SignOutButton() {
  const t = useT();
  const signOut = useAppStore((s) => s.signOut);
  if (!sessionToken()) return null;
  return (
    <Button
      block
      variant="ghost"
      onClick={async () => {
        await api.post('/auth/logout').catch(() => {});
        setSessionToken(null);
        signOut();
      }}
    >
      <LogOut className="h-4 w-4" /> {t('prof.signOut')}
    </Button>
  );
}

function ProfileCard() {
  const t = useT();
  const user = useAppStore((s) => s.user)!;
  const shop = useAppStore((s) => s.shop);
  const staff = isStaffRole(user);

  return (
    <div className="glass flex items-center gap-3.5 rounded-[28px] p-4">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-b from-graphite-700 to-graphite-900 text-[20px] font-semibold text-white">
        {user.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.photo_url} alt="" className="h-full w-full object-cover" />
        ) : (
          (user.first_name ?? 'U').slice(0, 1)
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[18px] font-bold tracking-[-0.02em]">{userName(user)}</div>
        <div className="truncate text-[13px] text-steel">
          {roleLabel(user.role)}
          {user.username ? ` · @${user.username}` : ''}
        </div>
      </div>
      {!staff && shop.phone && (
            <button aria-label={t('prof.call')} onClick={() => openExternal(`tel:${shop.phone.replace(/\s/g, '')}`)} className="glass flex h-10 w-10 items-center justify-center rounded-full">
              <Phone className="h-4 w-4" />
            </button>
      )}
    </div>
  );
}

/** Mijoz: o'z buyurtmalari va ularning holati */
function MyOrders() {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const setTab = useAppStore((s) => s.setTab);
  const requisites = useAppStore((s) => s.shop.payments);
  // To'lanmagan o'tkazma buyurtmalari uchun rekvizitlar (backenddagi paymentInfoFor bilan bir xil)
  const payInfo = (o: Order): PaymentInfo | null => {
    if (o.status === 'cancelled' || (o.payment_status !== 'pending' && o.payment_status !== 'unpaid')) return null;
    if (o.payment_method !== 'mbank' && o.payment_method !== 'odengi' && o.payment_method !== 'card') return null;
    const req = requisites[o.payment_method];
    if (!req) return null;
    const isDeposit = o.paid_amount === 0 && o.deposit > 0 && o.deposit < o.total;
    return { method: o.payment_method, amount: isDeposit ? o.deposit : o.total - o.paid_amount, is_deposit: isDeposit, currency: 'KGS', reference: `#${o.id}`, ...req };
  };
  const [orders, setOrders] = useState<Order[] | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ orders: Order[] }>('/orders/my');
      setOrders(r.orders);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <h2 className="section-title mb-3 px-1">{t('prof.myOrders')}</h2>
      {!orders ? (
        <Skeleton className="h-40" />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-7 w-7" />}
          title={t('prof.noOrders')}
          text={t('prof.noOrdersHint')}
          action={<Button onClick={() => setTab('catalog')}>{t('prof.openCatalog')}</Button>}
        />
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const idx = STATUS_FLOW.indexOf(o.status);
            return (
              <div key={o.id} className="glass rounded-3xl p-4">
                <div className="flex items-center gap-2">
                  <span className="tabular text-[14px] font-semibold">#{o.id}</span>
                  <span className={clsx('chip !py-0.5 text-[11px]', STATUS_TONE[o.status])}>{statusLabel(o.status)}</span>
                  <span className="ml-auto text-[12px] text-steel">{dateTime(o.created_at)}</span>
                </div>
                {o.status !== 'cancelled' && (
                  <div className="mt-3 flex gap-1">
                    {STATUS_FLOW.map((s, i) => (
                      <div key={s} className={clsx('h-1.5 flex-1 rounded-full', i <= idx ? 'bg-graphite' : 'bg-black/10')} />
                    ))}
                  </div>
                )}
                <div className="mt-3 space-y-1">
                  {o.items.map((i, k) => (
                    <div key={k} className="flex justify-between gap-2 text-[13.5px]">
                      <span className="min-w-0 truncate text-graphite/75">
                        {itemTitle(i)} {itemQty(i)}
                        {i.color_name ? ` · ${i.color_name}` : ''}
                      </span>
                      <span className="tabular shrink-0">{money(i.line_total, false)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 border-t border-black/[0.05] pt-3">
                  <div className="mb-1.5 text-[13px] text-steel">{payLabel(o.payment_method)}</div>
                  <MoneySummary order={o} />
                </div>
                {payInfo(o) && (
                  <details className="mt-2 text-[13px]">
                    <summary className="cursor-pointer font-semibold text-bronze">{t('prof.howToPay')}</summary>
                    <PaymentPanel info={payInfo(o)!} />
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
