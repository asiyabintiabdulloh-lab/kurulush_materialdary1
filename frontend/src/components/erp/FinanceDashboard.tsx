'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, TrendingDown, TrendingUp, Trash2, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import clsx from 'clsx';
import { useKept } from '@/lib/useKept';
import { api } from '@/lib/api';
import { haptic, confirmDialog } from '@/lib/telegram';
import { dateShort, dateTime, EXPENSE_CATEGORIES, INCOME_MANUAL_CATEGORIES, money, monthName, todayISO, txLabel } from '@/lib/format';
import { getLang, translate, useT } from '@/lib/i18n';
import type { FinanceReport, Transaction } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { GlassCard } from '../ui/GlassCard';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { Field, MoneyInput, Segmented, Skeleton } from '../ui/Field';
import { FinanceChart } from './FinanceChart';

type Period = FinanceReport['period'];

function shiftDate(iso: string, period: Period, dir: number) {
  const d = new Date(`${iso}T12:00:00`);
  if (period === 'day') d.setDate(d.getDate() + dir);
  else if (period === 'month') d.setMonth(d.getMonth() + dir, 1);
  else d.setFullYear(d.getFullYear() + dir, 0, 1);
  return d.toLocaleDateString('en-CA');
}

function periodTitle(iso: string, period: Period) {
  const [y, m] = iso.split('-').map(Number);
  const lang = getLang();
  if (period === 'day') return iso === todayISO() ? translate(lang, 'state.today') : iso === todayISO(-1) ? translate(lang, 'state.yesterday') : dateShort(iso);
  if (period === 'month') return `${monthName(m - 1)} ${y}`;
  return translate(lang, 'fin.year', { y });
}

/** Kirim va chiqim doskasi: kunlik / oylik / yillik hisobot */
export function FinanceDashboard() {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [period, setPeriod] = useState<Period>('day');
  const [date, setDate] = useState(todayISO());
  const [report, setReport] = useKept<FinanceReport | null>(`report:${period}:${date}`, null);
  const [txs, setTxs] = useKept<Transaction[]>(`txs:${period}:${date}`, []);
  const [adding, setAdding] = useState<null | 'income' | 'expense'>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.get<FinanceReport>('/finance/report', { period, date });
      setReport(r);
      // Davr oralig'idagi yozuvlar
      const from = period === 'day' ? date : period === 'month' ? `${date.slice(0, 7)}-01` : `${date.slice(0, 4)}-01-01`;
      const to = period === 'day' ? date : period === 'month' ? shiftDate(`${date.slice(0, 7)}-01`, 'month', 1) : `${date.slice(0, 4)}-12-31`;
      const t = await api.get<{ transactions: Transaction[] }>('/finance/transactions', { from, to: period === 'month' ? shiftDate(to, 'day', -1) : to, limit: 100 });
      setTxs(t.transactions);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [period, date, toast, setReport, setTxs]);

  useEffect(() => {
    load();
  }, [load]);

  const isFuture = shiftDate(date, period, 1) > todayISO() && period === 'day';
  const tt = report?.totals;
  const p = report?.previous;
  const change = (cur: number, prev: number) => (prev ? ((cur - prev) / Math.abs(prev)) * 100 : null);

  const removeTx = async (tx: Transaction) => {
    if (!(await confirmDialog(t('fin.confirmDelete')))) return;
    try {
      await api.del(`/finance/transactions/${tx.id}`);
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const incomeCats = report?.byCategory.filter((c) => c.type === 'income') ?? [];
  const expenseCats = report?.byCategory.filter((c) => c.type === 'expense') ?? [];

  return (
    <div className="space-y-4">
      <Segmented<Period>
        value={period}
        onChange={(v) => {
          setPeriod(v);
          setDate(todayISO());
        }}
        options={[
          { value: 'day', label: t('fin.daily') },
          { value: 'month', label: t('fin.monthly') },
          { value: 'year', label: t('fin.yearly') },
        ]}
      />

      <div className="flex items-center justify-between">
        <button aria-label={t('fin.prev')} onClick={() => setDate(shiftDate(date, period, -1))} className="glass flex h-9 w-9 items-center justify-center rounded-full">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="text-[16px] font-semibold">{periodTitle(date, period)}</div>
        <button
          aria-label={t('fin.next')}
          disabled={isFuture || shiftDate(date, period, 1).slice(0, period === 'year' ? 4 : 7) > todayISO().slice(0, period === 'year' ? 4 : 7)}
          onClick={() => setDate(shiftDate(date, period, 1))}
          className="glass flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {!tt || !p ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          {/* Sof foyda — asosiy raqam */}
          <GlassCard variant="dark" className="!p-5">
            <div className="text-[13px] text-white/60">{t('fin.profit')}</div>
            <div className={clsx('tabular mt-1 text-[34px] font-bold leading-none tracking-[-0.04em]', tt.profit < 0 && 'text-[#FF9F94]')}>
              {money(tt.profit, false)}
              <span className="ml-1.5 text-[16px] font-semibold text-white/50">{t('money.unit')}</span>
            </div>
            <Delta value={change(tt.profit, p.profit)} dark />
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-white/[0.08] p-3">
                <div className="flex items-center gap-1 text-[12px] text-white/60">
                  <ArrowDownLeft className="h-3.5 w-3.5" /> {t('fin.income')}
                </div>
                <div className="tabular mt-0.5 text-[17px] font-bold">{money(tt.income, false)}</div>
                <Delta value={change(tt.income, p.income)} dark small />
              </div>
              <div className="rounded-2xl bg-white/[0.08] p-3">
                <div className="flex items-center gap-1 text-[12px] text-white/60">
                  <ArrowUpRight className="h-3.5 w-3.5" /> {t('fin.expense')}
                </div>
                <div className="tabular mt-0.5 text-[17px] font-bold">{money(tt.expense, false)}</div>
                <Delta value={change(tt.expense, p.expense)} dark small invert />
              </div>
            </div>
          </GlassCard>

          <GlassCard>
            <FinanceChart report={report!} />
          </GlassCard>

          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="glass" icon={<Plus className="h-4 w-4" />} onClick={() => setAdding('expense')}>
              {t('fin.expense')}
            </Button>
            <Button variant="glass" icon={<Plus className="h-4 w-4" />} onClick={() => setAdding('income')}>
              {t('fin.income')}
            </Button>
          </div>

          {(incomeCats.length > 0 || expenseCats.length > 0) && (
            <GlassCard className="space-y-3">
              <Breakdown title={t('fin.incomeSources')} rows={incomeCats} total={tt.income} color="#2C2C2E" />
              <Breakdown title={t('fin.expenses')} rows={expenseCats} total={tt.expense} color="#C9A46E" />
            </GlassCard>
          )}

          <div>
            <div className="mb-2 px-1 text-[15px] font-semibold">{t('fin.records')}</div>
            {txs.length === 0 ? (
              <div className="rounded-2xl bg-white/50 p-4 text-center text-[13px] text-steel">{t('fin.noRecords')}</div>
            ) : (
              <div className="divide-y divide-black/[0.04] overflow-hidden rounded-2xl bg-white/55">
                {txs.map((tx) => (
                  <div key={tx.id} className="flex items-center gap-3 px-3.5 py-2.5">
                    <span
                      className={clsx(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                        tx.type === 'income' ? 'bg-graphite/[0.07] text-graphite' : 'bg-bronze-100 text-bronze-700'
                      )}
                    >
                      {tx.type === 'income' ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium">{tx.description || txLabel(tx.category)}</div>
                      <div className="truncate text-[11.5px] text-steel">
                        {txLabel(tx.category)} · {dateTime(tx.occurred_at)}
                        {tx.user_name ? ` · ${tx.user_name}` : ''}
                      </div>
                    </div>
                    <div className={clsx('tabular text-[14px] font-semibold', tx.type === 'expense' && 'text-bronze-700')}>
                      {tx.type === 'expense' ? '−' : '+'}
                      {money(tx.amount, false)}
                    </div>
                    {!tx.ref_type && (
                      <button aria-label={t('btn.delete')} onClick={() => removeTx(tx)} className="p-1 text-steel/60">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <AddTransactionSheet type={adding} onClose={() => setAdding(null)} onSaved={load} />
    </div>
  );
}

function Delta({ value, dark, small, invert }: { value: number | null; dark?: boolean; small?: boolean; invert?: boolean }) {
  const t = useT();
  if (value === null || !Number.isFinite(value)) {
    if (small) return null;
    return <div className={clsx('mt-1 text-[12px]', dark ? 'text-white/40' : 'text-steel')}>{t('fin.noPrev')}</div>;
  }
  const up = value >= 0;
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <div
      className={clsx(
        'tabular mt-1 flex items-center gap-1 font-medium',
        small ? 'text-[11px]' : 'text-[12.5px]',
        good ? (dark ? 'text-[#8EE3A8]' : 'text-ok') : dark ? 'text-[#FF9F94]' : 'text-danger'
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {up ? '+' : ''}
      {value.toFixed(0)}% <span className={dark ? 'text-white/40' : 'text-steel'}>{t('fin.vsPrev')}</span>
    </div>
  );
}

function Breakdown({ title, rows, total, color }: { title: string; rows: FinanceReport['byCategory']; total: number; color: string }) {
  if (!rows.length) return null;
  return (
    <div>
      <div className="mb-1.5 text-[13px] font-semibold text-graphite/70">{title}</div>
      <div className="space-y-2">
        {rows.map((r) => {
          const pct = total ? (r.amount / total) * 100 : 0;
          return (
            <div key={r.category}>
              <div className="flex justify-between text-[13px]">
                <span>{txLabel(r.category)}</span>
                <span className="tabular font-semibold">
                  {money(r.amount, false)} <span className="font-normal text-steel">· {pct.toFixed(0)}%</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/[0.05]">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AddTransactionSheet({ type, onClose, onSaved }: { type: null | 'income' | 'expense'; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const cats = type === 'income' ? INCOME_MANUAL_CATEGORIES : EXPENSE_CATEGORIES;
  const [category, setCategory] = useState('raw_material');
  const [amount, setAmount] = useState<number | ''>('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (type) {
      setCategory(type === 'income' ? 'shop_sale' : 'raw_material');
      setAmount('');
      setDescription('');
      setDate(todayISO());
    }
  }, [type]);

  const save = async () => {
    if (!type || amount === '') return;
    setBusy(true);
    try {
      await api.post('/finance/transactions', { type, category, amount, description: description || undefined, date });
      haptic.success();
      toast(t('state.saved'), 'ok');
      onSaved();
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={!!type}
      onClose={onClose}
      title={type === 'income' ? t('fin.addIncome') : t('fin.addExpense')}
      footer={
        <Button block size="lg" loading={busy} disabled={amount === '' || amount <= 0} onClick={save}>
          {t('btn.save')}
        </Button>
      }
    >
      <div className="space-y-3.5 pt-3">
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <button
              key={c}
              onClick={() => {
                haptic.select();
                setCategory(c);
              }}
              className={clsx('chip !px-3 !py-2 text-[13px]', category === c ? 'bg-graphite text-white' : 'bg-white/70 text-graphite/75')}
            >
              {txLabel(c)}
            </button>
          ))}
        </div>
        <Field label={t('fin.amount')}>
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
        </Field>
        <Field label={t('fin.note')}>
          <input className="field" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('fin.notePh')} maxLength={500} />
        </Field>
        <Field label={t('fin.date')}>
          <input type="date" className="field" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
    </BottomSheet>
  );
}
