/**
 * Darvoza zakazlari: turlar va matnlar. Mijoz sahifasi (/approve) ham shuni ishlatadi,
 * shuning uchun bu yerda ilova holatiga (store, Telegram) bog'liqlik yo'q.
 */
import uz from '@/i18n/uz.json';
import ru from '@/i18n/ru.json';
import ky from '@/i18n/ky.json';

export type GateLang = 'uz' | 'ru' | 'ky';
export type GKey = keyof typeof uz;

const DICT: Record<GateLang, Record<GKey, string>> = { uz, ru, ky };

export function gt(lang: GateLang, key: GKey, params: Record<string, string | number> = {}): string {
  return DICT[lang][key].replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''));
}

export const CURRENCIES = ['KGS', 'UZS', 'USD', 'RUB'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const SIDES = ['none', 'left', 'middle', 'right'] as const;
export type Side = (typeof SIDES)[number];
export type GateStatus = 'draft' | 'sent' | 'viewed' | 'approved' | 'reapprove' | 'cancelled';
export const GATE_STATUSES: GateStatus[] = ['draft', 'sent', 'viewed', 'approved', 'reapprove', 'cancelled'];

export interface GateData {
  lang: GateLang;
  customer_name: string;
  whatsapp: string | null;
  phone: string | null;
  address: string | null;
  drawing_id: number | null;
  gate_type: string | null;
  height_cm: number | null;
  width_cm: number | null;
  wicket_side: Side;
  wicket_width_cm: number | null;
  color: string | null;
  color_hex: string | null;
  note: string | null;
  price: number | null;
  deposit: number;
  currency: Currency;
  accepted_date: string | null;
  ready_date: string | null;
  master_name: string | null;
  master_phone: string | null;
  receiver_name: string | null;
  receiver_phone: string | null;
  receiver_relation: string | null;
}

/** Mijoz ko'radigan o'zgarmas nusxa (backend: services/gateContract.js) */
export interface GateContract extends GateData {
  order_id: number;
  version_no: number;
  rest: number;
  clauses: string[];
}

export interface GateListItem {
  id: number;
  status: GateStatus;
  approval_unseen: boolean;
  created_at: string;
  customer_name: string;
  gate_type: string | null;
  price: number | null;
  currency: Currency;
  ready_date: string | null;
}

export interface GateDetail {
  order: { id: number; status: GateStatus; craftsman_id: number | null; craftsman_name: string | null; created_at: string; data: GateData };
  versions: {
    id: number;
    version_no: number;
    sha256: string;
    created_at: string;
    approval: { code: string; customer_name: string; phone: string; approved_at: string; ip: string | null; user_agent: string | null } | null;
  }[];
  files: { id: number; kind: 'voice' | 'receipt'; mime: string; size_bytes: number; created_at: string }[];
  link: { url: string; whatsapp_url: string; expires_at: string; viewed_at: string | null } | null;
}

export interface Craftsman {
  id: number;
  name: string;
}

/** Uzilmas bo'shliq bilan: summa ikki qatorga bo'linib ketmaydi */
export function gateMoney(n: number, currency: Currency, lang: GateLang) {
  const [int, frac] = String(Math.round(n * 100) / 100).split('.');
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}${frac ? `,${frac}` : ''}\u00a0${gt(lang, `currency.${currency}`)}`;
}

/** "2027-01-20" -> "20.01.2027" */
export const gateDate = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');

/** Mahalliy (qurilma) vaqtida: "26.12.2026, 23:25" */
export const gateDateTime = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Serverda sm, ekranda metr: 220 -> "2,20"; 235.5 -> "2,355" */
export const gateMeters = (cm: number) => (cm / 100).toFixed(3).replace(/0$/, '').replace('.', ',');

export const wicketText = (d: GateData, lang: GateLang) =>
  [gt(lang, `side.${d.wicket_side}`), d.wicket_width_cm && `${gateMeters(d.wicket_width_cm)} ${gt(lang, 'approve.m')}`].filter(Boolean).join(', ');
