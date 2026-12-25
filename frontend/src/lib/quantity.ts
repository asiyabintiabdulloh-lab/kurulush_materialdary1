import type { CartItem, Product } from './types';

/**
 * Miqdor va kesim hisob-kitobi. backend/src/utils/quantity.js bilan BIR XIL bo'lishi shart
 * (yakuniy narxni baribir server hisoblaydi).
 */
const MEASURE_UNITS = ['m', 'm2', 'kg', 't', 'l'];
export const MIN_CUT_M = 0.05;

/** Kasr miqdor kiritish mumkin bo'lgan birlik (2,5 m) */
export const isMeasureUnit = (unit: string | null | undefined) => !!unit && MEASURE_UNITS.includes(unit);

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** "2,5" / "2.5" -> 2.5; bo'sh yoki noto'g'ri bo'lsa null */
export const parseDecimal = (s: string) => {
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(n) ? round3(n) : null;
};

/** 2.5 -> "2,5" */
export const decimal = (n: number) => String(round3(n)).replace('.', ',');

export interface Cut {
  length: number;
  width: number | null;
}

export function cutFits(p: Product, length: number, width: number | null) {
  const L = p.piece_length_m ?? 0;
  if (p.cut_mode === 'length') return length >= MIN_CUT_M && length <= L;
  if (p.cut_mode !== 'sheet' || !width) return false;
  const W = p.piece_width_m ?? 0;
  return Math.min(length, width) >= MIN_CUT_M && Math.max(length, width) <= Math.max(L, W) && Math.min(length, width) <= Math.min(L, W);
}

export function cutPrice(p: Product, length: number, width: number | null) {
  const share = p.cut_mode === 'sheet' ? (length * (width ?? 0)) / ((p.piece_length_m ?? 1) * (p.piece_width_m ?? 1)) : length / (p.piece_length_m ?? 1);
  return Math.max(1, Math.round(p.price * share));
}

export const lineTotal = (unitPrice: number, quantity: number) =>
  Number.isInteger(quantity) ? Math.round(unitPrice * quantity * 100) / 100 : Math.round(unitPrice * quantity);

/** "2,4 м" yoki "1,25 × 1,25 м" (butun bo'lsa null) */
export function cutLabel(i: { cut_length_m?: number | null; cut_width_m?: number | null }) {
  if (!i.cut_length_m) return null;
  return i.cut_width_m ? `${decimal(i.cut_length_m)} × ${decimal(i.cut_width_m)} м` : `${decimal(i.cut_length_m)} м`;
}

/** Savatchadagi mahsulotlar soni: "2,5 m" bitta mahsulot hisoblanadi */
export const cartCount = (items: CartItem[]) => items.reduce((n, c) => n + (Number.isInteger(c.quantity) ? c.quantity : 1), 0);
