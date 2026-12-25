'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Plus, Search, Package } from 'lucide-react';
import clsx from 'clsx';
import { useKept } from '@/lib/useKept';
import { api } from '@/lib/api';
import { haptic } from '@/lib/telegram';
import { money, unitLabel, UNITS } from '@/lib/format';
import { getLang, translate, useT } from '@/lib/i18n';
import type { InventoryItem, InventorySummary } from '@/lib/types';
import { isAdminRole, useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { EmptyState, Field, MoneyInput, Segmented, Skeleton } from '../ui/Field';

type MoveType = 'in' | 'out' | 'adjust';

/** Ombor va do'kon tovarlari: qoldiq, kirim/chiqim, kam qolganlar ogohlantirishi */
export function InventoryManager() {
  const t = useT();
  const user = useAppStore((s) => s.user);
  const toast = useAppStore((s) => s.toast);
  const admin = isAdminRole(user);
  const [items, setItems] = useKept<InventoryItem[] | null>('inventory', null);
  const [summary, setSummary] = useKept<InventorySummary | null>('inventory:sum', null);
  const [q, setQ] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [moving, setMoving] = useState<InventoryItem | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ items: InventoryItem[]; summary: InventorySummary }>('/inventory');
      setItems(r.items);
      setSummary(r.summary);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [toast, setItems, setSummary]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = q.toLowerCase();
    return (items ?? []).filter(
      (i) => (!lowOnly || i.is_low) && (!needle || i.name.toLowerCase().includes(needle) || (i.sku ?? '').toLowerCase().includes(needle))
    );
  }, [items, q, lowOnly]);

  const grouped = useMemo(() => {
    const m = new Map<string, InventoryItem[]>();
    for (const i of visible) m.set(i.category, [...(m.get(i.category) ?? []), i]);
    return [...m.entries()];
  }, [visible]);

  if (!items || !summary) return <Skeleton className="h-72" />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <Stat label={t('inv.kinds')} value={String(summary.items)} />
        <button onClick={() => setLowOnly((v) => !v)} className="text-left">
          <Stat label={t('inv.low')} value={String(summary.low_count)} tone={summary.low_count ? 'warn' : undefined} active={lowOnly} />
        </button>
        <Stat label={t('inv.value')} value={money(summary.stock_value, false)} small />
      </div>

      {summary.low_count > 0 && !lowOnly && (
        <button
          onClick={() => setLowOnly(true)}
          className="flex w-full items-center gap-2.5 rounded-2xl bg-warn/[0.09] p-3 text-left text-[13px] font-medium text-warn"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {t('inv.lowWarn', { n: summary.low_count })}
        </button>
      )}

      <div className="flex gap-2">
        <div className="glass flex flex-1 items-center gap-2 rounded-2xl px-3.5">
          <Search className="h-4 w-4 text-steel" />
          <input className="h-11 flex-1 bg-transparent text-[15px] outline-none" placeholder={t('inv.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {admin && (
          <Button aria-label={t('inv.newItem')} className="!w-11 !px-0" onClick={() => setCreating(true)}>
            <Plus className="h-5 w-5" />
          </Button>
        )}
      </div>

      {grouped.length === 0 ? (
        <EmptyState icon={<Package className="h-7 w-7" />} title={t('inv.notFound')} />
      ) : (
        grouped.map(([cat, list]) => (
          <div key={cat}>
            <div className="mb-1.5 px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-steel">{cat}</div>
            <div className="divide-y divide-black/[0.04] overflow-hidden rounded-2xl bg-white/60">
              {list.map((i) => {
                const pct = i.min_quantity > 0 ? Math.min(100, (i.quantity / (i.min_quantity * 2)) * 100) : 100;
                return (
                  <button key={i.id} onClick={() => setMoving(i)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-black/[0.03]">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[14px] font-medium">{i.name}</span>
                        {i.is_low && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" aria-label={t('inv.low')} />}
                      </div>
                      <div className="mt-1.5 h-1 w-full max-w-[160px] overflow-hidden rounded-full bg-black/[0.06]">
                        <div className={clsx('h-full rounded-full', i.is_low ? 'bg-warn' : 'bg-graphite/60')} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={clsx('tabular text-[15px] font-bold', i.is_low && 'text-warn')}>
                        {formatQty(i.quantity)} <span className="text-[12px] font-medium text-steel">{unitLabel(i.unit)}</span>
                      </div>
                      <div className="tabular text-[11px] text-steel">{t('inv.min', { n: formatQty(i.min_quantity) })}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}

      <MoveSheet item={moving} onClose={() => setMoving(null)} onDone={load} />
      {admin && <CreateSheet open={creating} onClose={() => setCreating(false)} onDone={load} />}
    </div>
  );
}

const formatQty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ''));

function Stat({ label, value, tone, small, active }: { label: string; value: string; tone?: 'warn'; small?: boolean; active?: boolean }) {
  return (
    <div className={clsx('glass h-full rounded-2xl p-3', active && 'ring-2 ring-warn/50')}>
      <div className="text-[11.5px] text-steel">{label}</div>
      <div className={clsx('tabular mt-0.5 font-bold tracking-[-0.02em]', small ? 'text-[14px]' : 'text-[20px]', tone === 'warn' && 'text-warn')}>{value}</div>
    </div>
  );
}

function MoveSheet({ item, onClose, onDone }: { item: InventoryItem | null; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [type, setType] = useState<MoveType>('out');
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState<number | ''>('');
  const [sell, setSell] = useState(true);
  const [recordExpense, setRecordExpense] = useState(true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!item) return;
    setType('out');
    setQty('');
    setNote('');
    setSell(true);
    setRecordExpense(true);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    setPrice(type === 'out' ? item.sale_price : type === 'in' ? item.cost_price : '');
  }, [type, item]);

  const n = Number(qty.replace(',', '.'));
  const valid = qty !== '' && Number.isFinite(n) && (type === 'adjust' ? n >= 0 : n > 0);

  const save = async () => {
    if (!item || !valid) return;
    setBusy(true);
    try {
      await api.post(`/inventory/${item.id}/move`, {
        type,
        quantity: n,
        unit_price: price === '' ? undefined : price,
        note: note || undefined,
        sell: type === 'out' && sell,
        record_expense: type === 'in' && recordExpense,
      });
      haptic.success();
      toast(t('inv.updated'), 'ok');
      onDone();
      onClose();
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={!!item}
      onClose={onClose}
      title={item?.name}
      footer={
        <Button block size="lg" loading={busy} disabled={!valid} onClick={save}>
          {type === 'in' ? t('inv.doIn') : type === 'out' ? (sell ? t('inv.doSold') : t('inv.doOut')) : t('inv.doAdjust')}
          {type !== 'adjust' && valid && price !== '' && price > 0 ? ` · ${money(n * price)}` : ''}
        </Button>
      }
    >
      {item && (
        <div className="space-y-4 pt-3">
          <div className="flex items-baseline justify-between rounded-2xl bg-white/60 px-4 py-3">
            <span className="text-[13px] text-steel">{t('inv.current')}</span>
            <span className="tabular text-[20px] font-bold">
              {formatQty(item.quantity)} <span className="text-[13px] font-medium text-steel">{unitLabel(item.unit)}</span>
            </span>
          </div>
          <Segmented<MoveType>
            value={type}
            onChange={setType}
            options={[
              { value: 'out', label: <span className="flex items-center justify-center gap-1"><ArrowUpFromLine className="h-3.5 w-3.5" /> {t('inv.out')}</span> },
              { value: 'in', label: <span className="flex items-center justify-center gap-1"><ArrowDownToLine className="h-3.5 w-3.5" /> {t('inv.in')}</span> },
              { value: 'adjust', label: <span className="flex items-center justify-center gap-1"><ClipboardCheck className="h-3.5 w-3.5" /> {t('inv.count')}</span> },
            ]}
          />
          <Field label={t(type === 'adjust' ? 'inv.actual' : 'inv.qty', { unit: unitLabel(item.unit) })}>
            <input className="field tabular text-[17px] font-semibold" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.,]/g, ''))} autoFocus placeholder="0" />
          </Field>
          {type !== 'adjust' && (
            <Field label={type === 'out' ? t('inv.salePrice1') : t('inv.costPrice1')}>
              <MoneyInput value={price} onChange={setPrice} />
            </Field>
          )}
          {type === 'out' && (
            <Toggle checked={sell} onChange={setSell} label={t('inv.asSale')} hint={t('inv.asSaleHint')} />
          )}
          {type === 'in' && (
            <Toggle checked={recordExpense} onChange={setRecordExpense} label={t('inv.asExpense')} />
          )}
          <Field label={t('inv.note')}>
            <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('state.optional')} maxLength={300} />
          </Field>
        </div>
      )}
    </BottomSheet>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white/60 px-4 py-3">
      <span className="flex-1">
        <span className="block text-[14px] font-medium">{label}</span>
        {hint && <span className="block text-[12px] text-steel">{hint}</span>}
      </span>
      <span className={clsx('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-ok' : 'bg-black/15')}>
        <span className={clsx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
      </span>
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function CreateSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const cats = t('inv.cats').split(',');
  const blank = () => ({ name: '', sku: '', category: translate(getLang(), 'inv.cats').split(',')[0], unit: 'pcs', quantity: '', min_quantity: '' });
  const [f, setF] = useState(blank);
  const [cost, setCost] = useState<number | ''>('');
  const [sale, setSale] = useState<number | ''>('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  const save = async () => {
    setBusy(true);
    try {
      await api.post('/inventory', {
        ...f,
        sku: f.sku || undefined,
        quantity: Number(f.quantity) || 0,
        min_quantity: Number(f.min_quantity) || 0,
        cost_price: cost || 0,
        sale_price: sale || 0,
      });
      haptic.success();
      toast(t('inv.added'), 'ok');
      setF(blank());
      setCost('');
      setSale('');
      onDone();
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
      title={t('inv.newItem')}
      footer={
        <Button block size="lg" loading={busy} disabled={f.name.trim().length < 2} onClick={save}>
          {t('btn.add')}
        </Button>
      }
    >
      <div className="space-y-3 pt-3">
        <Field label={t('inv.name')}>
          <input className="field" value={f.name} onChange={set('name')} placeholder={t('inv.namePh')} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('inv.category')}>
            <input className="field" value={f.category} onChange={set('category')} list="inv-cats" />
            <datalist id="inv-cats">
              {cats.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label={t('inv.sku')}>
            <input className="field" value={f.sku} onChange={set('sku')} placeholder={t('state.optional')} />
          </Field>
          <Field label={t('inv.unit')}>
            <select className="field" value={f.unit} onChange={set('unit')}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {unitLabel(u)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('inv.initial')}>
            <input className="field" inputMode="decimal" value={f.quantity} onChange={set('quantity')} />
          </Field>
        </div>
        <Field label={t('inv.minQty')} hint={t('inv.minHint')}>
          <input className="field" inputMode="decimal" value={f.min_quantity} onChange={set('min_quantity')} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('inv.cost')}>
            <MoneyInput value={cost} onChange={setCost} />
          </Field>
          <Field label={t('inv.sale')}>
            <MoneyInput value={sale} onChange={setSale} />
          </Field>
        </div>
      </div>
    </BottomSheet>
  );
}
