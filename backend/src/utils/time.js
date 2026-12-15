'use strict';

const config = require('../config/default');

/** Ustaxona vaqt mintaqasidagi sana: "YYYY-MM-DD" (offsetDays — kunlar siljishi) */
function todayLocal(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  // en-CA lokali YYYY-MM-DD formatini beradi
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/** "2026-12-15" -> "15.12.2026" */
function formatDate(iso) {
  if (!iso) return '';
  const s = iso instanceof Date ? iso.toISOString() : String(iso);
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

/** 54000 -> "54 000 сом" (Qirg'iziston somi, uchala tilda ham "сом") */
function formatMoney(n) {
  const v = Math.round(Number(n) || 0);
  return `${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ${config.currency.symbol}`;
}

module.exports = { todayLocal, formatDate, formatMoney };
