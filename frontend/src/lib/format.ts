import type { Category, OrderStatus, PaymentMethod, Role, ServiceType } from './types';
import { cutLabel, decimal, isMeasureUnit } from './quantity';
import type { OrderItemRow } from './types';
import { getLang, intlLocale, translate, type TKey } from './i18n';

/**
 * Formatlash yordamchilari. Matnlar joriy tilda (getLang) qaytariladi —
 * til almashganda ilova qayta chiziladi (AppShell `key={lang}`), shuning uchun hook shart emas.
 */

const tr = (key: TKey, params?: Record<string, string | number>) => translate(getLang(), key, params);

/** 54000 -> "54 000 сом" (Qirg'iziston somi) */
export const money = (n: number | null | undefined, withUnit = true) => {
  const v = Math.round(Number(n) || 0);
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${v < 0 ? '−' : ''}${s}${withUnit ? ` ${tr('money.unit')}` : ''}`;
};

/** Qisqa ko'rinish: 1 250 000 -> "1,3 млн", 54 000 -> "54 тыс." */
export const moneyShort = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(1).replace('.', ',').replace(',0', '')} ${tr('money.billion')}`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(1).replace('.', ',').replace(',0', '')} ${tr('money.million')}`;
  if (a >= 1e3) return `${Math.round(n / 1e3)} ${tr('money.thousand')}`;
  return String(Math.round(n));
};

/** "996555123456" -> "+996 555 12 34 56" */
export const phonePretty = (digits: string | null | undefined) => {
  if (!digits) return '';
  const d = digits.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('996')) {
    return `+996 ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;
  }
  return `+${d}`;
};

const months = (full: boolean) => tr(full ? 'month.f' : 'month.s').split(',');

export const dateShort = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${months(false)[m - 1]}${y !== new Date().getFullYear() ? ` ${y}` : ''}`;
};

export const monthName = (m: number) => months(true)[m];
export const monthShort = (m: number) => months(false)[m];

export const timeShort = (iso: string) =>
  new Date(iso).toLocaleTimeString(intlLocale(getLang()), { hour: '2-digit', minute: '2-digit', hour12: false });

export const dateTime = (iso: string) => `${dateShort(new Date(iso).toLocaleDateString('en-CA'))}, ${timeShort(iso)}`;

export const todayISO = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString('en-CA');
};

// ---------------- Ro'yxatlar va nomlar ----------------

export const CATEGORIES: Category[] = ['gates', 'pergolas', 'stoves', 'swings', 'ornaments', 'materials'];
export const catLabel = (c: Category) => tr(`cat.${c}` as TKey);
export const roleLabel = (r: Role) => tr(`role.${r}` as TKey);
export const statusLabel = (s: OrderStatus) => tr(`status.${s}` as TKey);
export const payLabel = (m: PaymentMethod) => tr(`pay.${m}` as TKey);
export const payStatusLabel = (s: string) => tr(`paystatus.${s}` as TKey);
export const svcLabel = (s: ServiceType) => tr(`svc.${s}` as TKey);
export const txLabel = (c: string) => tr(`tx.${c}` as TKey);

/** O'lchov birligi kodi -> nomi ("set" -> "компл."). Noma'lum kod bo'lsa — o'zi */
export const UNITS = ['pcs', 'set', 'm', 'm2', 'kg', 't', 'l', 'box', 'can', 'bucket', 'pack'] as const;
export const unitLabel = (code: string | null | undefined) =>
  code && (UNITS as readonly string[]).includes(code) ? tr(`unit.${code}` as TKey) : code || '';

/** Buyurtma qatori miqdori: "×3" yoki "×2,5 м" */
export const itemQty = (i: OrderItemRow) => `×${decimal(i.quantity)}${isMeasureUnit(i.unit) ? ` ${unitLabel(i.unit)}` : ''}`;
/** "Профиль 40×20 · 2,4 м ×3" */
export const itemTitle = (i: OrderItemRow) => [i.product_name, cutLabel(i)].filter(Boolean).join(' · ');

export const STATUS_FLOW: OrderStatus[] = ['new', 'confirmed', 'measuring', 'in_production', 'installing', 'completed'];
export const SERVICE_TYPES: ServiceType[] = ['welding', 'cutting', 'repair', 'fabrication', 'shop_sale', 'other'];

export const EXPENSE_CATEGORIES = ['raw_material', 'electricity', 'salary', 'rent', 'transport', 'tools', 'other_expense'];
export const INCOME_MANUAL_CATEGORIES = ['shop_sale', 'other_income'];

export const userName = (u: { first_name: string | null; last_name?: string | null; username?: string | null }) =>
  [u.first_name, u.last_name].filter(Boolean).join(' ') || (u.username ? `@${u.username}` : tr('user.fallback'));
