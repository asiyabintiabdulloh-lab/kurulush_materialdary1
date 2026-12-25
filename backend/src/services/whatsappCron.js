'use strict';

/**
 * Nasiya (qarzdorlik) eslatmalari — avtomatik WhatsApp xabarlari.
 *
 *  • To'lov sanasidan 3 kun oldin — soat 10:00 da bitta muloyim eslatma (pre_due)
 *  • To'lov kuni va undan keyin, qarz yopilmaguncha — har kuni 10:00 (due_morning) va 18:00 (due_evening)
 *
 * Har bir eslatma debt_reminders jadvalida (debt_id, kind, sana) bo'yicha bir marta yuboriladi,
 * shuning uchun server qayta ishga tushsa yoki bir nechta instans bo'lsa ham takroriy xabar ketmaydi.
 */

const cron = require('node-cron');
const config = require('../config/default');
const db = require('../database/connection');
const Debt = require('../models/Debt');
const { sendWhatsApp } = require('./whatsappClient');
const { todayLocal, formatDate, formatMoney } = require('../utils/time');
const { paymentRequisites } = require('./payments');
const { t } = require('../i18n');

const PRE_DUE_DAYS = 3;
const SEND_DELAY_MS = 1500; // provayder limitlariga tushmaslik uchun
const LOCK_KEY = 727002;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------
// Xabar matnlari
// ------------------------------------------------------------------
// Xabar debt.lang tilida (ru / ky / uz-kirill) tuziladi

/** Qirg'iziston to'lov rekvizitlari: MBank, О!Деньги, karta */
async function footer(lang) {
  const req = await paymentRequisites();
  const pay = [];
  if (req.mbank) pay.push(`MBank: ${req.mbank.phone}`);
  if (req.odengi) pay.push(`О!Деньги: ${req.odengi.phone}`);
  if (req.card?.number) pay.push(`${req.card.bank ? `${req.card.bank} ` : ''}${req.card.number}${req.card.holder ? ` (${req.card.holder})` : ''}`);
  const lines = [];
  if (pay.length) lines.push(t(lang, 'wa_pay_methods'), ...pay.map((p) => `• ${p}`));
  if (config.shop.phone) lines.push(`📞 ${config.shop.phone}`);
  lines.push(t(lang, 'wa_signature', { shop: config.shop.name }));
  return lines.join('\n');
}

async function preDueMessage(debt) {
  const lang = debt.lang;
  return [
    `${t(lang, 'wa_greeting', { name: debt.customer_name })} 😊`,
    '',
    t(lang, 'wa_pre_due', { shop: config.shop.name, date: formatDate(debt.due_date), amount: formatMoney(debt.remaining) }),
    debt.description ? t(lang, 'wa_note', { text: debt.description }) : null,
    '',
    t(lang, 'wa_pre_due_tail'),
    '',
    await footer(lang),
  ]
    .filter((l) => l !== null)
    .join('\n');
}

async function dueMessage(debt) {
  const lang = debt.lang;
  const overdue = Number(debt.overdue_days) || 0;
  const head =
    overdue > 0
      ? t(lang, 'wa_overdue', { date: formatDate(debt.due_date), days: overdue })
      : t(lang, 'wa_due_today', { date: formatDate(debt.due_date) });
  return [
    t(lang, 'wa_greeting', { name: debt.customer_name }),
    '',
    `${head} ${t(lang, 'wa_remaining', { amount: formatMoney(debt.remaining) })}`,
    debt.description ? t(lang, 'wa_note', { text: debt.description }) : null,
    '',
    t(lang, 'wa_due_tail'),
    '',
    await footer(lang),
  ]
    .filter((l) => l !== null)
    .join('\n');
}

// ------------------------------------------------------------------
// Ishga tushirish mantig'i
// ------------------------------------------------------------------

/** Bir vaqtda faqat bitta jarayon eslatma yuborishi uchun PostgreSQL advisory lock */
async function withLock(fn) {
  const client = await db.pool.connect();
  try {
    const { rows } = await client.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK_KEY]);
    if (!rows[0].ok) {
      console.log('[cron] boshqa jarayon allaqachon ishlayapti — o\'tkazib yuborildi');
      return null;
    }
    try {
      return await fn();
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    }
  } finally {
    client.release();
  }
}

async function deliver(debts, kind, sentFor, buildMessage) {
  let sent = 0;
  let failed = 0;
  for (const debt of debts) {
    const { ok, response } = await sendWhatsApp(debt.whatsapp_phone, await buildMessage(debt));
    await Debt.recordReminder(debt.id, kind, sentFor, ok, response);
    if (ok) sent++;
    else {
      failed++;
      console.warn(`[cron] #${debt.id} (${debt.customer_name}) ga yuborilmadi: ${response}`);
    }
    await sleep(SEND_DELAY_MS);
  }
  return { sent, failed };
}

/** 3 kun oldingi eslatmalar */
async function runPreDue() {
  const today = todayLocal();
  const target = todayLocal(PRE_DUE_DAYS);
  const debts = await Debt.findForPreDue(target, today);
  return deliver(debts, 'pre_due', today, preDueMessage);
}

/** To'lov kuni / muddati o'tgan eslatmalar. slot: 'morning' | 'evening' */
async function runDue(slot) {
  const today = todayLocal();
  const kind = slot === 'evening' ? 'due_evening' : 'due_morning';
  const debts = await Debt.findDue(today, kind);
  return deliver(debts, kind, today, dueMessage);
}

async function morningJob() {
  return withLock(async () => {
    const pre = await runPreDue();
    const due = await runDue('morning');
    console.log(`[cron] 10:00 — oldindan: ${pre.sent} ✓ / ${pre.failed} ✗; muddatli: ${due.sent} ✓ / ${due.failed} ✗`);
    return { pre, due };
  });
}

async function eveningJob() {
  return withLock(async () => {
    const due = await runDue('evening');
    console.log(`[cron] 18:00 — muddatli: ${due.sent} ✓ / ${due.failed} ✗`);
    return { due };
  });
}

/** Bitta nasiya uchun qo'lda (admin panelidan) eslatma yuborish */
async function sendManualReminder(debtId) {
  const debt = await db.one(
    `SELECT d.*, (d.amount - d.paid_amount) AS remaining, GREATEST(CURRENT_DATE - d.due_date, 0) AS overdue_days
     FROM debts d WHERE d.id = $1 AND d.status = 'open'`,
    [debtId]
  );
  if (!debt) return { ok: false, response: t(debt && debt.lang, 'open_debt_not_found') };
  const isDue = debt.due_date <= todayLocal();
  return sendWhatsApp(debt.whatsapp_phone, await (isDue ? dueMessage(debt) : preDueMessage(debt)));
}

function localHour() {
  return Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: config.timezone, hour: '2-digit', hour12: false }).format(new Date())
  );
}

const safe = (fn, name) => () =>
  fn().catch((err) => console.error(`[cron] ${name} xatosi:`, err));

/**
 * Cron joblarni ro'yxatdan o'tkazadi. Server eslatma vaqtida o'chiq bo'lgan bo'lsa,
 * ishga tushganda (kunduzgi soatlarda) o'tkazib yuborilgan eslatmalarni yetkazadi.
 */
function startDebtReminderCron() {
  if (!config.whatsapp.cronEnabled) {
    console.log('[cron] WhatsApp eslatmalari o\'chirilgan (WHATSAPP_CRON_ENABLED=false)');
    return [];
  }
  const opts = { timezone: config.timezone };
  const jobs = [
    cron.schedule('0 10 * * *', safe(morningJob, 'morning'), opts),
    cron.schedule('0 18 * * *', safe(eveningJob, 'evening'), opts),
  ];

  // O'tkazib yuborilganlarni yetkazish — faqat odob doirasidagi soatlarda (10:00–21:00)
  const h = localHour();
  setTimeout(() => {
    if (h >= 10 && h < 21) safe(morningJob, 'catch-up morning')().then(() => {
      if (h >= 18) return safe(eveningJob, 'catch-up evening')();
    });
  }, 10_000);

  console.log(`[cron] nasiya eslatmalari yoqildi (10:00, 18:00 ${config.timezone}, provayder: ${config.whatsapp.provider})`);
  return jobs;
}

module.exports = {
  startDebtReminderCron,
  morningJob,
  eveningJob,
  sendManualReminder,
  preDueMessage,
  dueMessage,
};

// `npm run cron:test` — hozirning o'zida ertalabki va kechki jobni bir marta bajaradi
if (require.main === module && process.argv.includes('--run-now')) {
  (async () => {
    await db.migrate();
    console.log(await morningJob());
    console.log(await eveningJob());
    await db.pool.end();
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
