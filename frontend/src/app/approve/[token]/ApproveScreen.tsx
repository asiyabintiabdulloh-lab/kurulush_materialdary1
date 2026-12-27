'use client';

/**
 * Mijozning masofadan tasdiqlash sahifasi: login, menyu va o'rnatish yo'q.
 * Matn kamida 20px, narx kamida 30px. Tasdiq faqat server javobidan keyin ko'rsatiladi.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { gateDate, gateDateTime, gateMeters, gateMoney, gt, wicketText, type GateContract, type GateLang, type GKey } from '@/lib/gate';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');
const TIMEOUT_MS = 20_000;

interface Loaded {
  contract: GateContract;
  sha256: string;
  has_drawing: boolean;
  approval: { code: string; approved_at: string } | null;
}

/** Xato kodi — backenddagi `code` yoki 'network' */
class Failure extends Error {}

async function call<T>(url: string, body?: unknown): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: abort.signal,
    });
    const json = await res.json();
    if (!res.ok) throw new Failure(json.code);
    return json as T;
  } catch (e) {
    throw e instanceof Failure ? e : new Failure('network');
  } finally {
    clearTimeout(timer);
  }
}

const DEAD_LINK = ['link_not_found', 'link_revoked', 'link_expired'];
const errorKey = (code: string): GKey =>
  [...DEAD_LINK, 'too_many_requests'].includes(code) ? (`approve.err.${code}` as GKey) : 'approve.err.network';

const BTN = 'flex min-h-[64px] w-full items-center justify-center rounded-2xl px-5 py-3 text-center text-[21px] font-bold leading-tight disabled:opacity-60';
const GREEN = `${BTN} bg-[#17692F] text-white`;
const PLAIN = `${BTN} border-2 border-[#1C1C1E] bg-white text-[#1C1C1E]`;

export function ApproveScreen({ token }: { token: string }) {
  const url = `${API}/approve/${encodeURIComponent(token)}`;
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await call<Loaded>(url));
      // Alohida so'rov: havola preview'i sahifani yuklasa ham "ko'rildi" bo'lib qolmaydi
      call(`${url}/viewed`, {}).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    }
  }, [url]);

  useEffect(() => {
    load();
  }, [load]);

  const lang: GateLang = data?.contract.lang ?? 'uz';
  const g = (key: GKey, params?: Record<string, string | number>) => gt(lang, key, params);

  const confirm = async () => {
    if (!data || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const { approval } = await call<{ approval: Loaded['approval'] }>(`${url}/confirm`, { sha256: data.sha256 });
      setData({ ...data, approval });
      setAsking(false);
      window.scrollTo(0, 0);
    } catch (e) {
      const code = (e as Error).message;
      // Usta shu orada shartlarni o'zgartirgan: eski shartlarni ko'rsatib turmaymiz
      if (DEAD_LINK.includes(code)) {
        setData(null);
        setAsking(false);
        setError(code);
      } else setSendError(code);
    } finally {
      setSending(false);
    }
  };

  if (error) {
    return (
      <Shell lang={lang}>
        <div className="flex min-h-[80dvh] flex-col justify-center gap-6" role="alert">
          <p className="text-[22px] font-semibold leading-snug">{g(errorKey(error))}</p>
          {!DEAD_LINK.includes(error) && (
            <button className={GREEN} onClick={load}>
              {g('approve.retry')}
            </button>
          )}
        </div>
      </Shell>
    );
  }
  if (!data) {
    return (
      <Shell lang={lang}>
        <p className="flex min-h-[80dvh] items-center justify-center" role="status">
          {g('approve.loading')}
        </p>
      </Shell>
    );
  }

  const c = data.contract;
  const sum = (n: number) => gateMoney(n, c.currency, lang);
  const price = sum(c.price ?? 0);
  const masterChat = `https://wa.me/${c.master_phone}`;

  return (
    <Shell lang={lang}>
      {data.approval ? (
        <section className="rounded-3xl border-2 border-[#17692F] bg-[#EDF7F0] p-5" role="status">
          <h1 className="text-[28px] font-bold leading-tight text-[#17692F]">{g('approve.thanks')}</h1>
          <p className="mt-2">{g('approve.when', { date: gateDateTime(data.approval.approved_at), code: data.approval.code })}</p>
          <a className={`${GREEN} mt-5`} href={`${url}/pdf`}>
            {g('approve.pdf')}
          </a>
          <p className="mt-7">{g('approve.voiceHint')}</p>
          <p className="my-3 rounded-2xl bg-white p-4 font-semibold">
            {g('approve.voiceText', { name: c.customer_name, sum: price, receiver: c.receiver_name ?? '' })}
          </p>
          <a className={PLAIN} href={masterChat} target="_blank" rel="noreferrer">
            {g('approve.voice')}
          </a>
        </section>
      ) : (
        <header>
          <h1 className="text-[28px] font-bold leading-tight">{g('approve.hello', { name: c.customer_name })}</h1>
          <p className="mt-2">{g('approve.intro')}</p>
        </header>
      )}

      {data.has_drawing && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${url}/drawing`} alt={g('approve.drawing')} className="mt-6 w-full rounded-2xl border border-black/20" />
      )}

      <div className="mt-6">
        <div>{g('approve.price')}</div>
        <div className="text-[38px] font-extrabold leading-tight tracking-[-0.02em]">{price}</div>
      </div>

      <dl className="mt-4">
        <Row label={g('approve.deposit')} value={sum(c.deposit)} />
        <Row label={g('approve.rest')} value={sum(c.rest)} />
        <Row label={g('approve.ready')} value={gateDate(c.ready_date)} />
        <Row label={g('approve.type')} value={c.gate_type} />
        <Row label={g('approve.size')} value={`${gateMeters(c.height_cm!)} × ${gateMeters(c.width_cm!)} ${g('approve.m')}`} />
        <Row label={g('approve.wicket')} value={wicketText(c, lang)} />
        <Row label={g('approve.color')} value={c.color} />
        <Row label={g('approve.receiver')} value={[c.receiver_name, c.receiver_relation && `(${c.receiver_relation})`].filter(Boolean).join(' ')} />
        <Row label={g('approve.address')} value={c.address} />
        <Row label={g('approve.customerPhone')} value={`+${c.whatsapp}`} />
        <Row label={g('approve.master')} value={c.master_name}>
          <a href={`tel:+${c.master_phone}`} className="font-bold underline">
            +{c.master_phone}
          </a>
        </Row>
      </dl>

      {c.note && (
        <section className="mt-6">
          <h2 className="text-[22px] font-bold">{g('approve.note')}</h2>
          <p className="mt-1 whitespace-pre-wrap break-words">{c.note}</p>
        </section>
      )}

      <section className="mt-6">
        <h2 className="text-[22px] font-bold">{g('approve.terms')}</h2>
        <p>{g('approve.number', { id: c.order_id, n: c.version_no })}</p>
        <ol className="mt-2 list-decimal space-y-3 pl-7">
          {c.clauses.map((text) => (
            <li key={text} className="break-words">{text}</li>
          ))}
        </ol>
      </section>

      {!data.approval && (
        <div className="mt-7 space-y-4">
          <p>{g('approve.evidence')}</p>
          <button className={GREEN} onClick={() => setAsking(true)}>
            {g('approve.agree')}
          </button>
          <a className={PLAIN} href={masterChat} target="_blank" rel="noreferrer">
            {g('approve.question')}
          </a>
        </div>
      )}

      {asking && (
        <Dialog label={g('approve.agree')} onClose={() => !sending && setAsking(false)}>
          <p className="text-[24px] font-bold leading-snug">{g('approve.ask', { name: c.customer_name, sum: price })}</p>
          {sendError && (
            <div role="alert" className="rounded-2xl bg-[#FDECEA] p-4 text-[#8C1D18]">
              <p>{g(errorKey(sendError))}</p>
              {sendError !== 'too_many_requests' && <p className="mt-2">{g('approve.err.notSaved')}</p>}
            </div>
          )}
          <button className={GREEN} disabled={sending} onClick={confirm}>
            {g(sending ? 'approve.sending' : sendError ? 'approve.retry' : 'approve.yes')}
          </button>
          <button className={PLAIN} disabled={sending} onClick={() => setAsking(false)}>
            {g('approve.back')}
          </button>
        </Dialog>
      )}
    </Shell>
  );
}

function Shell({ lang, children }: { lang: GateLang; children: React.ReactNode }) {
  return (
    <div lang={lang === 'uz' ? 'uz-Latn' : lang} className="min-h-[100dvh] bg-white">
      <main className="mx-auto max-w-[620px] px-5 pb-10 pt-6 text-[20px] leading-normal text-[#1C1C1E]">{children}</main>
    </div>
  );
}

function Row({ label, value, children }: { label: string; value: string | null; children?: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="border-t border-black/20 py-3">
      <dt className="text-[#48484A]">{label}</dt>
      <dd className="break-words font-bold">
        {value} {children}
      </dd>
    </div>
  );
}

/** Brauzerning o'z dialogi: fokus ichkarida qoladi, "orqaga"/Esc yopadi */
function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="w-[calc(100%-32px)] max-w-[480px] rounded-3xl bg-white p-5 text-[20px] text-[#1C1C1E] backdrop:bg-black/60"
    >
      <div className="space-y-4">{children}</div>
    </dialog>
  );
}
