'use client';

import { useCallback, useEffect, useState } from 'react';
import { BellRing, CalendarClock, MessageCircle, Plus, Search, AlertTriangle, CheckCircle2, BellOff, Phone } from 'lucide-react';
import clsx from 'clsx';
import { useKept } from '@/lib/useKept';
import { api } from '@/lib/api';
import { haptic, confirmDialog, openExternal } from '@/lib/telegram';
import { dateShort, dateTime, money, phonePretty, todayISO } from '@/lib/format';
import { getLang, LANGS, translate, useT, type Lang, type TKey } from '@/lib/i18n';
import type { Debt, DebtSummary } from '@/lib/types';
import { isAdminRole, useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { EmptyState, Field, MoneyInput, Segmented, Skeleton } from '../ui/Field';

type Filter = 'open' | 'paid' | 'all';

/** Nasiyalar va avtomatik WhatsApp eslatmalari nazorati */
export function DebtsManager() {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [filter, setFilter] = useState<Filter>('open');
  const [q, setQ] = useState('');
  const [debts, setDebts] = useKept<Debt[] | null>(`debts:${filter}:${q}`, null);
  const [summary, setSummary] = useKept<DebtSummary | null>('debts:sum', null);
  const [selected, setSelected] = useState<Debt | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ debts: Debt[]; summary: DebtSummary }>('/debts', { status: filter, q: q.trim() || undefined });
      setDebts(r.debts);
      setSummary(r.summary);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [filter, q, toast, setDebts, setSummary]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  return (
    <div className="space-y-4">
      {summary ? (
        <div className="glass-dark rounded-3xl p-4 text-white">
          <div className="text-[13px] text-white/60">{t('debt.totalDebt')}</div>
          <div className="tabular text-[30px] font-bold leading-tight tracking-[-0.04em]">
            {money(summary.total_remaining, false)} <span className="text-[15px] text-white/50">{t('money.unit')}</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Mini label={t('debt.open')} value={summary.open_count} />
            <Mini label={t('debt.in3')} value={summary.due_soon_count} tone="warn" />
            <Mini label={t('debt.overdue')} value={summary.overdue_count} tone="danger" />
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11.5px] text-white/55">
            <BellRing className="h-3.5 w-3.5" /> {t('debt.schedule')}
          </div>
        </div>
      ) : (
        <Skeleton className="h-40" />
      )}

      <div className="flex gap-2">
        <div className="glass flex flex-1 items-center gap-2 rounded-2xl px-3.5">
          <Search className="h-4 w-4 text-steel" />
          <input className="h-11 flex-1 bg-transparent text-[15px] outline-none" placeholder={t('debt.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button aria-label={t('debt.new')} className="!w-11 !px-0" onClick={() => setCreating(true)}>
          <Plus className="h-5 w-5" />
        </Button>
      </div>

      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        size="sm"
        options={[
          { value: 'open', label: t('debt.open') },
          { value: 'paid', label: t('debt.closed') },
          { value: 'all', label: t('debt.all') },
        ]}
      />

      {!debts ? (
        <Skeleton className="h-48" />
      ) : debts.length === 0 ? (
        <EmptyState icon={<CheckCircle2 className="h-7 w-7" />} title={filter === 'open' ? t('debt.noneOpen') : t('debt.none')} />
      ) : (
        <div className="space-y-2">
          {debts.map((d) => (
            <DebtRow key={d.id} debt={d} onClick={() => setSelected(d)} />
          ))}
        </div>
      )}

      <DebtSheet debt={selected} onClose={() => setSelected(null)} onChanged={load} />
      <CreateDebtSheet open={creating} onClose={() => setCreating(false)} onCreated={load} />
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: number; tone?: 'warn' | 'danger' }) {
  return (
    <div className="rounded-2xl bg-white/[0.08] px-2 py-2">
      <div className={clsx('tabular text-[18px] font-bold', tone === 'warn' && value > 0 && 'text-[#FFD08A]', tone === 'danger' && value > 0 && 'text-[#FF9F94]')}>{value}</div>
      <div className="text-[10.5px] text-white/55">{label}</div>
    </div>
  );
}

function dueBadge(d: Debt) {
  const tr = (k: TKey, p?: Record<string, number>) => translate(getLang(), k, p);
  if (d.status === 'paid') return { text: tr('debt.badgePaid'), cls: 'bg-ok/10 text-ok', icon: CheckCircle2 };
  if (d.status === 'cancelled') return { text: tr('debt.badgeCancelled'), cls: 'bg-black/[0.05] text-steel', icon: CheckCircle2 };
  if (d.days_left < 0) return { text: tr('debt.daysOver', { n: -d.days_left }), cls: 'bg-danger/10 text-danger', icon: AlertTriangle };
  if (d.days_left === 0) return { text: tr('debt.today'), cls: 'bg-danger/10 text-danger', icon: AlertTriangle };
  if (d.days_left <= 3) return { text: tr('debt.daysLeft', { n: d.days_left }), cls: 'bg-warn/10 text-warn', icon: CalendarClock };
  return { text: dateShort(d.due_date), cls: 'bg-black/[0.05] text-graphite/70', icon: CalendarClock };
}

function DebtRow({ debt: d, onClick }: { debt: Debt; onClick: () => void }) {
  const t = useT();
  const b = dueBadge(d);
  const paidPct = (d.paid_amount / d.amount) * 100;
  return (
    <button onClick={onClick} className="glass block w-full rounded-3xl p-3.5 text-left active:scale-[0.99]">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-semibold">{d.customer_name}</span>
            {!d.reminders_enabled && d.status === 'open' && <BellOff className="h-3.5 w-3.5 text-steel" aria-label={t('debt.remindersOff')} />}
          </div>
          <div className="tabular text-[12.5px] text-steel">{phonePretty(d.whatsapp_phone)}</div>
        </div>
        <div className="text-right">
          <div className="tabular text-[16px] font-bold">{money(d.remaining, false)}</div>
          <span className={clsx('chip mt-0.5 !py-0.5 text-[11px]', b.cls)}>
            <b.icon className="h-3 w-3" /> {b.text}
          </span>
        </div>
      </div>
      {d.paid_amount > 0 && d.status === 'open' && (
        <div className="mt-2.5">
          <div className="h-1 overflow-hidden rounded-full bg-black/[0.06]">
            <div className="h-full rounded-full bg-ok" style={{ width: `${paidPct}%` }} />
          </div>
          <div className="tabular mt-1 text-[11px] text-steel">
            {t('debt.paidOf', { paid: money(d.paid_amount, false), total: money(d.amount) })}
          </div>
        </div>
      )}
    </button>
  );
}

interface DebtFull extends Debt {
  payments: { id: number; amount: number; note: string | null; user_name: string | null; created_at: string }[];
  reminders: { id: number; kind: string; sent_for: string; success: boolean; created_at: string }[];
}


function DebtSheet({ debt, onClose, onChanged }: { debt: Debt | null; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const user = useAppStore((s) => s.user);
  const admin = isAdminRole(user);
  const [full, setFull] = useState<DebtFull | null>(null);
  const [amount, setAmount] = useState<number | ''>('');
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async (id: number) => {
    const r = await api.get<{ debt: DebtFull }>(`/debts/${id}`);
    setFull(r.debt);
  }, []);

  useEffect(() => {
    setFull(null);
    setAmount('');
    if (debt) refresh(debt.id).catch((e) => toast((e as Error).message, 'error'));
  }, [debt, refresh, toast]);

  const d = full ?? debt;

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      haptic.success();
      toast(ok, 'ok');
      onChanged();
      if (d) await refresh(d.id);
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const pay = (value: number) =>
    act('pay', () => api.post(`/debts/${d!.id}/payments`, { amount: value }), value >= d!.remaining ? t('debt.closedFull') : t('debt.payReceived')).then(() => setAmount(''));

  return (
    <BottomSheet open={!!debt} onClose={onClose} title={d?.customer_name}>
      {d && (
        <div className="space-y-4 pt-3">
          <div className="flex items-center justify-between rounded-2xl bg-white/60 p-4">
            <div>
              <div className="text-[12px] text-steel">{t('debt.remaining')}</div>
              <div className="tabular text-[26px] font-bold tracking-[-0.03em]">{money(d.remaining)}</div>
              <div className="tabular text-[12px] text-steel">
                {t('debt.totalDue', { total: money(d.amount, false), date: dateShort(d.due_date) })}
              </div>
            </div>
            <span className={clsx('chip', dueBadge(d).cls)}>{dueBadge(d).text}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button variant="glass" icon={<Phone className="h-4 w-4" />} onClick={() => openExternal(`tel:+${d.whatsapp_phone}`)}>
              {t('debt.call')}
            </Button>
            <Button variant="glass" icon={<MessageCircle className="h-4 w-4 text-[#25D366]" />} onClick={() => openExternal(`https://wa.me/${d.whatsapp_phone}`)}>
              WhatsApp
            </Button>
          </div>

          {d.description && <div className="rounded-2xl bg-black/[0.03] p-3 text-[13.5px] text-graphite/75">{d.description}</div>}

          {d.status === 'open' && (
            <>
              <div className="space-y-2">
                <div className="text-[15px] font-semibold">{t('debt.takePay')}</div>
                <MoneyInput value={amount} onChange={setAmount} placeholder={t('fin.amount')} />
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    loading={busy === 'pay' && amount !== ''}
                    disabled={amount === '' || amount <= 0 || amount > d.remaining}
                    onClick={() => typeof amount === 'number' && pay(amount)}
                  >
                    {t('debt.partial')}
                  </Button>
                  <Button variant="bronze" loading={busy === 'pay' && amount === ''} onClick={() => pay(d.remaining)}>
                    {t('debt.closeFull')}
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Button
                  block
                  variant="glass"
                  icon={<BellRing className="h-4 w-4" />}
                  loading={busy === 'remind'}
                  onClick={() => act('remind', () => api.post(`/debts/${d.id}/remind`), t('debt.remindSent'))}
                >
                  {t('debt.remindNow')}
                </Button>
                {admin && (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={busy === 'toggle'}
                      onClick={() =>
                        act('toggle', () => api.patch(`/debts/${d.id}`, { reminders_enabled: !d.reminders_enabled }), d.reminders_enabled ? t('debt.autoOff') : t('debt.autoOn'))
                      }
                    >
                      {d.reminders_enabled ? t('debt.turnOff') : t('debt.turnOn')}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={busy === 'cancel'}
                      onClick={async () => {
                        if (await confirmDialog(t('debt.confirmCancel'))) act('cancel', () => api.post(`/debts/${d.id}/cancel`), t('debt.cancelledOk'));
                      }}
                    >
                      {t('debt.cancel')}
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}

          {full && full.payments.length > 0 && (
            <div>
              <div className="mb-1.5 text-[14px] font-semibold">{t('debt.payHistory')}</div>
              <div className="divide-y divide-black/[0.04] rounded-2xl bg-white/55">
                {full.payments.map((p) => (
                  <div key={p.id} className="flex justify-between px-3.5 py-2.5 text-[13px]">
                    <span className="text-graphite/70">
                      {dateTime(p.created_at)}
                      {p.user_name ? ` · ${p.user_name}` : ''}
                    </span>
                    <span className="tabular font-semibold text-ok">+{money(p.amount, false)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {full && full.reminders.length > 0 && (
            <div>
              <div className="mb-1.5 text-[14px] font-semibold">{t('debt.sentReminders')}</div>
              <div className="divide-y divide-black/[0.04] rounded-2xl bg-white/55">
                {full.reminders.map((r) => (
                  <div key={r.id} className="flex items-center justify-between px-3.5 py-2.5 text-[13px]">
                    <span className="text-graphite/70">
                      {['pre_due', 'due_morning', 'due_evening'].includes(r.kind) ? t(`debt.rem.${r.kind}` as TKey) : r.kind} · {dateShort(r.sent_for)}
                    </span>
                    <span className={clsx('text-[12px] font-semibold', r.success ? 'text-ok' : 'text-danger')}>{r.success ? t('debt.sent') : t('debt.failed')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

function CreateDebtSheet({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+996 ');
  const [lang, setLang] = useState<Lang>(getLang);
  const [amount, setAmount] = useState<number | ''>('');
  const [due, setDue] = useState(todayISO(14));
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const digits = phone.replace(/\D/g, '');
  const valid = name.trim().length >= 2 && digits.length >= 12 && typeof amount === 'number' && amount > 0 && due >= todayISO();

  const save = async () => {
    setBusy(true);
    try {
      await api.post('/debts', { customer_name: name.trim(), whatsapp_phone: digits, amount, due_date: due, description: description || undefined, lang });
      haptic.success();
      toast(t('debt.createdOk'), 'ok');
      setName('');
      setPhone('+996 ');
      setAmount('');
      setDescription('');
      onCreated();
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t('debt.new')}
      footer={
        <Button block size="lg" loading={busy} disabled={!valid} onClick={save}>
          {t('debt.openBtn')}
        </Button>
      }
    >
      <div className="space-y-3 pt-3">
        <Field label={t('debt.customer')}>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={160} />
        </Field>
        <Field label={t('debt.wa')} hint={t('debt.waHint')}>
          <input className="field tabular" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996 555 123 456" />
        </Field>
        <Field label={t('debt.amount')}>
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <Field label={t('debt.due')}>
          <input type="date" className="field" value={due} min={todayISO()} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label={t('debt.for')}>
          <input className="field" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('debt.forPh')} maxLength={500} />
        </Field>
        <Field label={t('debt.lang')}>
          <Segmented<Lang> value={lang} onChange={setLang} size="sm" options={LANGS.map((l) => ({ value: l.code, label: l.label }))} />
        </Field>
      </div>
    </BottomSheet>
  );
}
