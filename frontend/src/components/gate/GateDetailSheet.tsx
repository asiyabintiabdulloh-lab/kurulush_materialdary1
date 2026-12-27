'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Link2Off, MessageCircle, Mic, Pencil, Printer, Receipt, RefreshCw, Send } from 'lucide-react';
import { api, mediaSrc } from '@/lib/api';
import { gateDate, gateDateTime, gateMeters, gateMoney, wicketText, type GateDetail } from '@/lib/gate';
import { useLang } from '@/lib/i18n';
import { confirmDialog, haptic, openExternal } from '@/lib/telegram';
import { useAppStore } from '@/store/useAppStore';
import { useGateStore } from '@/store/useGateStore';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Field';
import { GateBadge, useG, useGateFile } from './shared';

export function GateDetailSheet() {
  const g = useG();
  const id = useGateStore((s) => s.detailId);
  return (
    <BottomSheet open={id !== null} onClose={() => useGateStore.setState({ detailId: null })} title={id !== null && g('gate.order', { id })}>
      {id !== null && <Detail key={id} id={id} />}
    </BottomSheet>
  );
}

function Detail({ id }: { id: number }) {
  const g = useG();
  const lang = useLang();
  const toast = useAppStore((s) => s.toast);
  const revision = useGateStore((s) => s.revision);
  const [d, setD] = useState<GateDetail | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const drawing = useGateFile(d?.order.data.drawing_id ?? null);

  const load = useCallback(async () => {
    try {
      setD(await api.get<GateDetail>(`/gate-orders/${id}`));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [id, toast]);

  useEffect(() => {
    load();
  }, [load, revision]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  if (!d) return <Skeleton className="mt-3 h-72" />;

  const { order, link, versions, files } = d;
  const data = order.data;
  const closed = order.status === 'cancelled';

  const act = (action: 'send' | 'revoke' | 'cancel') =>
    run(action, async () => {
      const r = await api.post<GateDetail>(`/gate-orders/${id}/${action}`);
      setD(r);
      haptic.success();
      useGateStore.getState().bump();
      if (action === 'send' && r.link) openExternal(r.link.whatsapp_url);
    });

  const edit = () =>
    useGateStore.setState({
      detailId: null,
      formOpen: true,
      form: {
        id,
        sent: versions.length > 0,
        craftsman_id: order.craftsman_id,
        data: {
          ...data,
          whatsapp: data.whatsapp && `+${data.whatsapp}`,
          phone: data.phone && `+${data.phone}`,
          master_phone: data.master_phone && `+${data.master_phone}`,
          receiver_phone: data.receiver_phone && `+${data.receiver_phone}`,
        },
      },
    });

  const print = (kind: 'customer' | 'workshop') =>
    run(kind, async () => {
      const { path } = await api.post<{ path: string }>(`/gate-orders/${id}/print-link`, { kind });
      openExternal(mediaSrc(path)!);
    });

  const copy = () =>
    run('copy', async () => {
      await navigator.clipboard.writeText(link!.url);
      toast(g('gate.copied'), 'ok');
    });

  const facts: [string, string | null | false][] = [
    [g('gate.f.gate_type'), data.gate_type],
    [g('approve.size'), !!data.height_cm && !!data.width_cm && `${gateMeters(data.height_cm)} × ${gateMeters(data.width_cm)} ${g('approve.m')}`],
    [g('approve.wicket'), wicketText(data, lang)],
    [g('gate.f.color'), data.color],
    [g('gate.f.ready_date'), gateDate(data.ready_date)],
    [g('gate.f.craftsman'), order.craftsman_name],
    [g('gate.sec.receiver'), [data.receiver_name, data.receiver_relation && `(${data.receiver_relation})`].filter(Boolean).join(' ')],
    [g('gate.f.address'), data.address],
  ];

  return (
    <div className="space-y-3 pb-2 pt-3">
      <div className="flex items-center gap-2">
        <GateBadge status={order.status} />
        <span className="ml-auto text-[12px] text-graphite/60">{gateDateTime(order.created_at)}</span>
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      {drawing && <img src={drawing} alt={g('gate.f.drawing')} className="max-h-[46vh] w-full rounded-3xl bg-white object-contain" />}

      <div className="rounded-3xl bg-white/60 p-4">
        <div className="text-[17px] font-bold">{data.customer_name}</div>
        {data.whatsapp && <div className="tabular text-[14px] text-graphite/65">+{data.whatsapp}</div>}
        <div className="tabular mt-3 text-[28px] font-bold tracking-[-0.03em]">{gateMoney(data.price ?? 0, data.currency, lang)}</div>
        <div className="tabular text-[13.5px] text-graphite/65">
          {g('gate.f.deposit')}: {gateMoney(data.deposit, data.currency, lang)}
        </div>
        <div className="tabular text-[13.5px] text-graphite/65">
          {g('gate.f.rest')}: {gateMoney((data.price ?? 0) - data.deposit, data.currency, lang)}
        </div>
        <dl className="mt-3 space-y-1.5 border-t border-black/[0.05] pt-3 text-[14px]">
          {facts.map(([label, value]) =>
            value ? (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-graphite/60">{label}</dt>
                <dd className="min-w-0 break-words text-right font-medium">{value}</dd>
              </div>
            ) : null
          )}
        </dl>
        {data.note && <p className="mt-3 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-graphite/80">{data.note}</p>}
      </div>

      {!closed && (
        <div className="space-y-2 rounded-3xl bg-white/60 p-4">
          {link ? (
            <>
              <Button block size="lg" icon={<MessageCircle className="h-5 w-5" />} onClick={() => openExternal(link.whatsapp_url)}>
                {g('gate.openWhatsapp')}
              </Button>
              <Button block variant="glass" loading={busy === 'copy'} icon={<Copy className="h-4 w-4" />} onClick={copy}>
                {g('gate.copy')}
              </Button>
              <p className="text-[12.5px] text-graphite/60">
                {g('gate.linkUntil', { date: gateDateTime(link.expires_at) })}
                {link.viewed_at && <><br />{g('gate.linkViewed', { date: gateDateTime(link.viewed_at) })}</>}
              </p>
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                <Button variant="ghost" size="sm" loading={busy === 'send'} icon={<RefreshCw className="h-4 w-4" />} onClick={async () => (await confirmDialog(g('gate.newLinkAsk'))) && act('send')}>
                  {g('gate.newLink')}
                </Button>
                <Button variant="danger" size="sm" loading={busy === 'revoke'} icon={<Link2Off className="h-4 w-4" />} onClick={async () => (await confirmDialog(g('gate.revokeAsk'))) && act('revoke')}>
                  {g('gate.revoke')}
                </Button>
              </div>
            </>
          ) : (
            <Button block size="lg" loading={busy === 'send'} icon={<Send className="h-5 w-5" />} onClick={() => act('send')}>
              {g('gate.send')}
            </Button>
          )}
        </div>
      )}

      <Button block variant="glass" loading={busy === 'customer'} icon={<Printer className="h-5 w-5" />} onClick={() => print('customer')}>
        {g('gate.printCustomer')}
      </Button>
      <Button block variant="glass" loading={busy === 'workshop'} icon={<Printer className="h-5 w-5" />} onClick={() => print('workshop')}>
        {g('gate.printWorkshop')}
      </Button>

      <div className="space-y-2 rounded-3xl bg-white/60 p-4">
        <h3 className="text-[15px] font-bold">{g('gate.proofs')}</h3>
        {files.map((f) => (
          <ProofFile key={f.id} file={f} />
        ))}
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
          <ProofUpload orderId={id} kind="voice" onDone={load} />
          <ProofUpload orderId={id} kind="receipt" onDone={load} />
        </div>
      </div>

      {versions.length > 0 && (
        <div className="space-y-3 rounded-3xl bg-white/60 p-4">
          <h3 className="text-[15px] font-bold">{g('gate.history')}</h3>
          {versions.map((v) => (
            <div key={v.id} className="border-t border-black/[0.05] pt-3 text-[13px] leading-relaxed">
              <div className="font-semibold">{g('gate.version', { n: v.version_no, date: gateDateTime(v.created_at) })}</div>
              {v.approval ? (
                <>
                  <div className="text-ok">
                    {g('gate.remote', { name: v.approval.customer_name, phone: `+${v.approval.phone}`, date: gateDateTime(v.approval.approved_at) })}
                  </div>
                  <div className="break-words text-graphite/70">{g('gate.code')}: {v.approval.code}, IP: {v.approval.ip}</div>
                  <div className="break-words text-graphite/70">{g('gate.device')}: {v.approval.user_agent}</div>
                </>
              ) : (
                <div className="text-graphite/60">{g('gate.notApproved')}</div>
              )}
              <div className="break-all text-[11.5px] text-graphite/60">{g('gate.hash')}: {v.sha256}</div>
            </div>
          ))}
        </div>
      )}

      {!closed && (
        <>
          <Button block variant="glass" icon={<Pencil className="h-4 w-4" />} onClick={edit}>
            {g('gate.edit')}
          </Button>
          <Button block variant="danger" size="sm" loading={busy === 'cancel'} onClick={async () => (await confirmDialog(g('gate.cancelAsk'))) && act('cancel')}>
            {g('gate.cancel')}
          </Button>
        </>
      )}
    </div>
  );
}

function ProofFile({ file }: { file: GateDetail['files'][number] }) {
  const g = useG();
  const [wanted, setWanted] = useState(false);
  const src = useGateFile(wanted ? file.id : null);
  const title = g(file.kind === 'voice' ? 'gate.voice' : 'gate.receipt', { date: gateDateTime(file.created_at) });
  return (
    <div className="rounded-2xl bg-black/[0.03] p-3 text-[13.5px]">
      <div className="flex items-center justify-between gap-2">
        <span>{title}</span>
        {!wanted && (
          <button type="button" className="min-h-9 px-2 font-semibold text-bronze-700" onClick={() => setWanted(true)}>
            {g('gate.open')}
          </button>
        )}
      </div>
      {src && file.kind === 'voice' && <audio controls src={src} className="mt-2 w-full" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && file.mime.startsWith('image/') && <img src={src} alt={title} className="mt-2 w-full rounded-xl" />}
      {src && file.mime === 'application/pdf' && (
        <a href={src} download={`chek-${file.id}.pdf`} className="mt-1 inline-block font-semibold text-bronze-700 underline">PDF</a>
      )}
    </div>
  );
}

function ProofUpload({ orderId, kind, onDone }: { orderId: number; kind: 'voice' | 'receipt'; onDone: () => void }) {
  const g = useG();
  const toast = useAppStore((s) => s.toast);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file || !(await confirmDialog(g('gate.proofAsk')))) return;
    setBusy(true);
    try {
      await api.uploadFile(`/gate-orders/${orderId}/files?kind=${kind}`, file);
      haptic.success();
      onDone();
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="glass" size="sm" loading={busy} icon={kind === 'voice' ? <Mic className="h-4 w-4" /> : <Receipt className="h-4 w-4" />} onClick={() => ref.current?.click()}>
        {g(kind === 'voice' ? 'gate.addVoice' : 'gate.addReceipt')}
      </Button>
      <input
        ref={ref}
        type="file"
        hidden
        // .opus / .oga — WhatsApp va Telegram ovozli xabarlari
        accept={kind === 'voice' ? 'audio/*,.opus,.ogg,.oga,.m4a,.mp3,.amr' : 'image/*,application/pdf'}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          pick(file);
        }}
      />
    </>
  );
}
