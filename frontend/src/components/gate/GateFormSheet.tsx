'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Plus, X } from 'lucide-react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { CURRENCIES, gateMeters, gateMoney, SIDES, type Craftsman, type GateDetail, type GateLang } from '@/lib/gate';
import { LANGS, useLang, useT } from '@/lib/i18n';
import { compressImage } from '@/lib/image';
import { confirmDialog, haptic } from '@/lib/telegram';
import { useAppStore } from '@/store/useAppStore';
import { useGateStore, type GateForm } from '@/store/useGateStore';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Field, MoneyInput, Segmented } from '../ui/Field';
import type { GateMeta } from './GateHome';
import { useG, useGateFile } from './shared';

type Data = GateForm['data'];
type TextField = { [K in keyof Data]: null extends Data[K] ? K : string extends Data[K] ? K : never }[keyof Data];

const NOTE_MAX = 2000;

export function GateFormSheet() {
  const g = useG();
  const form = useGateStore((s) => s.form);
  const open = useGateStore((s) => s.formOpen) && !!form;
  return (
    <BottomSheet
      open={open}
      onClose={() => useGateStore.setState({ formOpen: false })}
      title={form?.id ? g('gate.order', { id: form.id }) : g('gate.new')}
      footer={form && <SaveButton form={form} />}
    >
      {form && <FormBody form={form} />}
    </BottomSheet>
  );
}

function SaveButton({ form }: { form: GateForm }) {
  const g = useG();
  const toast = useAppStore((s) => s.toast);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (form.sent && !(await confirmDialog(g('gate.editWarn')))) return;
    setBusy(true);
    try {
      const body = { ...form.data, craftsman_id: form.craftsman_id };
      const r = form.id ? await api.patch<GateDetail>(`/gate-orders/${form.id}`, body) : await api.post<GateDetail>('/gate-orders', body);
      haptic.success();
      toast(g(form.sent && r.order.status === 'reapprove' ? 'gate.newVersion' : 'gate.saved'), 'ok');
      useGateStore.setState({ form: null, formOpen: false, detailId: r.order.id });
      useGateStore.getState().bump();
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button block size="lg" loading={busy} onClick={save}>
      {g('gate.save')}
    </Button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl bg-white/60 p-4">
      <h3 className="text-[16px] font-bold tracking-[-0.01em]">{title}</h3>
      {children}
    </section>
  );
}

function FormBody({ form }: { form: GateForm }) {
  const g = useG();
  const lang = useLang();
  const colors = useAppStore((s) => s.catalog?.colors) ?? [];
  const d = form.data;

  const set = (patch: Partial<Data>) => {
    const cur = useGateStore.getState().form;
    if (cur) useGateStore.setState({ form: { ...cur, data: { ...cur.data, ...patch } } });
  };

  const input = (field: TextField, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Field label={g(`gate.f.${field}` as 'gate.f.phone')} hint={hint}>
      <input className="field" value={d[field] ?? ''} onChange={(e) => set({ [field]: e.target.value })} {...props} />
    </Field>
  );
  const tel = { type: 'tel', inputMode: 'tel', autoComplete: 'off' } as const;
  const meters = (field: 'height_cm' | 'width_cm' | 'wicket_width_cm', example: string) => (
    <Field label={g(`gate.f.${field}`)}>
      <MetersInput cm={Number(d[field]) || 0} placeholder={example} onChange={(v) => set({ [field]: v })} />
    </Field>
  );
  const price = Number(d.price) || 0;
  const deposit = Number(d.deposit) || 0;
  const unit = g(`currency.${d.currency}`);

  return (
    <div className="space-y-3 pt-3">
      {form.sent && <p className="rounded-2xl bg-warn/10 p-3 text-[13px] leading-snug text-warn">{g('gate.editWarn')}</p>}

      <Section title={g('gate.sec.customer')}>
        {input('customer_name', { maxLength: 160 })}
        {input('whatsapp', tel, g('gate.f.phoneHint'))}
        {input('phone', tel, g('gate.f.phoneHint'))}
        {input('address', { maxLength: 300 })}
        <div>
          <span className="label">{g('gate.f.lang')}</span>
          <Segmented<GateLang> value={d.lang} onChange={(v) => set({ lang: v })} options={(['uz', 'ru', 'ky'] as const).map((l) => ({ value: l, label: l === 'uz' ? "O'zbekcha" : LANGS.find((x) => x.code === l)!.label }))} />
        </div>
      </Section>

      <Section title={g('gate.sec.gate')}>
        <DrawingPicker id={Number(d.drawing_id) || null} onChange={(id) => set({ drawing_id: id })} />
        {input('gate_type', { maxLength: 80 })}
        <div className="flex flex-wrap gap-1.5">
          {g('gate.types').split(',').map((v) => (
            <Chip key={v} active={d.gate_type === v} onClick={() => set({ gate_type: v })}>{v}</Chip>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {meters('height_cm', '2,20')}
          {meters('width_cm', '3,50')}
        </div>
        <div>
          <span className="label">{g('gate.f.wicket_side')}</span>
          <Segmented value={d.wicket_side} onChange={(v) => set({ wicket_side: v })} options={SIDES.map((s) => ({ value: s, label: g(`side.${s}`) }))} size="sm" />
        </div>
        {d.wicket_side !== 'none' && meters('wicket_width_cm', '0,90')}
        {input('color', { maxLength: 80, onChange: (e) => set({ color: e.target.value, color_hex: null }) })}
        <div className="flex flex-wrap gap-1.5">
          {colors.map((c) => {
            const name = [c.name, c.ral_code].filter(Boolean).join(' · ');
            return (
              <Chip key={c.id} active={d.color === name} onClick={() => set({ color: name, color_hex: c.hex })}>
                <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ background: c.hex ?? undefined }} /> {c.name}
              </Chip>
            );
          })}
        </div>
        <Field label={g('gate.f.note')} hint={g('gate.f.noteHint', { n: String(d.note ?? '').length })}>
          <textarea className="field min-h-[120px]" maxLength={NOTE_MAX} value={d.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
        </Field>
      </Section>

      <Section title={g('gate.sec.money')}>
        <div>
          <span className="label">{g('gate.f.currency')}</span>
          <Segmented value={d.currency} onChange={(v) => set({ currency: v })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
        </div>
        <Field label={g('gate.f.price')}>
          <MoneyInput unit={unit} value={price || ''} onChange={(v) => set({ price: v })} />
        </Field>
        <Field label={g('gate.f.deposit')}>
          <MoneyInput unit={unit} value={deposit || ''} onChange={(v) => set({ deposit: v })} />
        </Field>
        <div className={clsx('flex items-baseline justify-between rounded-2xl px-4 py-3', price < deposit ? 'bg-danger/10 text-danger' : 'bg-black/[0.04]')}>
          <span className="text-[14px]">{g('gate.f.rest')}</span>
          <span className="tabular text-[20px] font-bold">{gateMoney(price - deposit, d.currency, lang)}</span>
        </div>
      </Section>

      <Section title={g('gate.sec.dates')}>
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          {input('accepted_date', { type: 'date' })}
          {input('ready_date', { type: 'date', min: String(d.accepted_date ?? '') })}
        </div>
      </Section>

      <Section title={g('gate.sec.people')}>
        <CraftsmanPicker value={form.craftsman_id} />
        {input('master_name', { maxLength: 160 })}
        {input('master_phone', tel, g('gate.f.phoneHint'))}
      </Section>

      <Section title={g('gate.sec.receiver')}>
        <Chip
          active={false}
          onClick={() => set({ receiver_name: d.customer_name, receiver_phone: d.whatsapp, receiver_relation: g('gate.f.selfReceiver') })}
        >
          {g('gate.f.selfReceiver')}
        </Chip>
        {input('receiver_name', { maxLength: 160 })}
        {input('receiver_phone', tel, g('gate.f.phoneHint'))}
        {input('receiver_relation', { maxLength: 80 })}
        <p className="text-[12.5px] text-graphite/60">{g('gate.f.signNote')}</p>
      </Section>
    </div>
  );
}

/** Metrda yoziladi ("2,20" yoki "2.2"), formaga sm bo'lib tushadi */
function MetersInput({ cm, placeholder, onChange }: { cm: number; placeholder: string; onChange: (cm: number | '') => void }) {
  const [text, setText] = useState(cm ? gateMeters(cm) : '');
  return (
    <input
      className="field"
      inputMode="decimal"
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        const s = e.target.value.trim().replace('.', ',');
        if (!/^\d*(,\d{0,3})?$/.test(s)) return;
        setText(s);
        onChange(Math.round(Number(s.replace(',', '.')) * 1000) / 10 || '');
      }}
    />
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic.select();
        onClick();
      }}
      className={clsx('inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium', active ? 'bg-graphite text-white' : 'bg-black/[0.05] text-graphite')}
    >
      {children}
    </button>
  );
}

function DrawingPicker({ id, onChange }: { id: number | null; onChange: (id: number | null) => void }) {
  const g = useG();
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const src = useGateFile(id);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const { blob } = await compressImage(file);
      const r = await api.uploadFile<{ file: { id: number } }>('/gate-files', blob);
      haptic.success();
      onChange(r.file.id);
    } catch (e) {
      haptic.error();
      toast((e as Error).message || t('media.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <span className="label">{g('gate.f.drawing')}</span>
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black/[0.04]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt={g('gate.f.drawing')} className="absolute inset-0 h-full w-full object-contain" />}
        <button
          type="button"
          aria-label={g('gate.f.drawing')}
          onClick={() => ref.current?.click()}
          className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-[13px] font-semibold text-graphite/60"
        >
          {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : !src && <Camera className="h-6 w-6" />}
          {!busy && !src && t('media.upload')}
        </button>
        {id && !busy && (
          <button type="button" aria-label={t('media.remove')} onClick={() => onChange(null)} className="glass absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-danger">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          pick(file);
        }}
      />
    </div>
  );
}

function CraftsmanPicker({ value }: { value: number | null }) {
  const g = useG();
  const toast = useAppStore((s) => s.toast);
  const [list, setList] = useState<Craftsman[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const select = (id: number | null) => {
    const cur = useGateStore.getState().form;
    if (cur) useGateStore.setState({ form: { ...cur, craftsman_id: id } });
  };
  const load = () => api.get<GateMeta>('/gate-orders/meta').then((r) => setList(r.craftsmen));

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const selected = list.find((c) => c.id === value);
  return (
    <div className="space-y-2">
      <span className="label !mb-0">{g('gate.f.craftsman')}</span>
      <div className="flex flex-wrap gap-1.5">
        <Chip active={value === null} onClick={() => select(null)}>{g('gate.f.noCraftsman')}</Chip>
        {list.map((c) => (
          <Chip key={c.id} active={c.id === value} onClick={() => select(c.id)}>{c.name}</Chip>
        ))}
        {selected && (
          <button
            type="button"
            aria-label={g('gate.f.removeCraftsman', { name: selected.name })}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-danger/10 text-danger"
            onClick={async () => {
              if (!(await confirmDialog(g('gate.f.removeCraftsman', { name: selected.name })))) return;
              run(async () => {
                await api.del(`/gate-craftsmen/${selected.id}`);
                select(null);
              });
            }}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <input className="field" placeholder={g('gate.f.craftsmanName')} aria-label={g('gate.f.craftsmanName')} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
        <Button
          variant="glass"
          className="!h-auto shrink-0 !px-4"
          aria-label={g('gate.f.addCraftsman')}
          loading={busy}
          disabled={!name.trim()}
          onClick={() =>
            run(async () => {
              const r = await api.post<{ craftsman: Craftsman }>('/gate-craftsmen', { name });
              select(r.craftsman.id);
              setName('');
            })
          }
          icon={<Plus className="h-5 w-5" />}
        />
      </div>
    </div>
  );
}
