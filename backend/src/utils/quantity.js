'use strict';

/**
 * Miqdor va kesim hisob-kitobi. Frontenddagi src/lib/quantity.ts bilan BIR XIL bo'lishi shart.
 *
 *  • m, m², kg, t, l — kasr miqdor mumkin (2,5 m)
 *  • cut_mode = 'length' (profil, truba, armatura) yoki 'sheet' (list) — mahsulotni yarim yoki
 *    kerakli o'lchamda kesib olish mumkin; narx butun bo'lak narxidan mutanosib hisoblanadi
 */

const MEASURE_UNITS = ['m', 'm2', 'kg', 't', 'l'];
const CUT_MODES = ['length', 'sheet'];
const MIN_CUT_M = 0.05;

const isMeasureUnit = (unit) => MEASURE_UNITS.includes(unit);
const round2 = (n) => Math.round(n * 100) / 100;
const round3 = (n) => Math.round(n * 1000) / 1000;

/** Kesim shu mahsulot bo'lagiga sig'adimi (list burib kesilishi ham mumkin) */
function cutFits(product, length, width) {
  const L = product.piece_length_m;
  if (product.cut_mode === 'length') return length >= MIN_CUT_M && length <= L;
  if (product.cut_mode !== 'sheet' || !width) return false;
  const [a, b] = [Math.max(length, width), Math.min(length, width)];
  const [A, B] = [Math.max(L, product.piece_width_m), Math.min(L, product.piece_width_m)];
  return b >= MIN_CUT_M && a <= A && b <= B;
}

/** Kesilgan bo'lak narxi (butun somgacha yaxlitlanadi) */
function cutPrice(product, length, width) {
  const share =
    product.cut_mode === 'sheet' ? (length * width) / (product.piece_length_m * product.piece_width_m) : length / product.piece_length_m;
  return Math.max(1, Math.round(product.price * share));
}

/** Qator summasi: kasr miqdorda butun somgacha yaxlitlanadi */
const lineTotal = (unitPrice, quantity) =>
  Number.isInteger(quantity) ? round2(unitPrice * quantity) : Math.round(unitPrice * quantity);

const fmt = (n) => String(round3(Number(n))).replace('.', ',');

/** "2,4 м" yoki "1,25 × 1,25 м" (butun bo'lsa null) */
function cutLabel(item) {
  if (!item.cut_length_m) return null;
  return item.cut_width_m ? `${fmt(item.cut_length_m)} × ${fmt(item.cut_width_m)} м` : `${fmt(item.cut_length_m)} м`;
}

module.exports = { MEASURE_UNITS, CUT_MODES, isMeasureUnit, round2, round3, cutFits, cutPrice, lineTotal, cutLabel, fmt };
