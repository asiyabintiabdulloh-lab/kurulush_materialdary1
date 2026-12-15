'use strict';

const Debt = require('../models/Debt');
const v = require('../utils/validate');
const { notFound, badRequest } = require('../utils/http');
const { todayLocal } = require('../utils/time');
const { sendManualReminder, morningJob, eveningJob } = require('../services/whatsappCron');
const { LANGS } = require('../i18n');

/** GET /api/debts?status=open|paid|cancelled|all&q= */
async function list(req, res) {
  const status = v.oneOf(req.query.status || 'open', 'status', ['open', 'paid', 'cancelled', 'all']);
  const [debts, summary] = await Promise.all([
    Debt.list({ status, search: v.str(req.query.q, 'q', { optional: true, max: 100 }) }),
    Debt.summary(),
  ]);
  res.json({ debts, summary });
}

async function get(req, res) {
  const debt = await Debt.findById(v.id(req.params.id));
  if (!debt) throw notFound('debt_not_found');
  res.json({ debt });
}

/** POST /api/debts — nasiya ochish: ism, WhatsApp raqam, summa, kelishilgan sana */
async function create(req, res) {
  const due_date = v.date(req.body.due_date, 'due_date');
  if (due_date < todayLocal()) throw badRequest('debt_due_past');
  const debt = await Debt.create(
    {
      customer_name: v.str(req.body.customer_name, 'customer_name', { max: 160 }),
      whatsapp_phone: v.phone(req.body.whatsapp_phone, 'whatsapp_phone'),
      amount: v.num(req.body.amount, 'amount', { min: 1, max: 1e12 }),
      due_date,
      description: v.str(req.body.description, 'description', { optional: true, max: 500 }),
      // Eslatma tili: forma orqali tanlanadi, aks holda xodimning joriy tili
      lang: v.oneOf(req.body.lang, 'lang', LANGS, { optional: true }) || req.lang,
    },
    req.user.id
  );
  res.status(201).json({ debt });
}

async function update(req, res) {
  const b = req.body;
  const debt = await Debt.update(v.id(req.params.id), {
    customer_name: b.customer_name === undefined ? undefined : v.str(b.customer_name, 'customer_name', { max: 160 }),
    whatsapp_phone: b.whatsapp_phone === undefined ? undefined : v.phone(b.whatsapp_phone, 'whatsapp_phone'),
    due_date: b.due_date === undefined ? undefined : v.date(b.due_date, 'due_date'),
    description: b.description === undefined ? undefined : v.str(b.description, 'description', { optional: true, max: 500 }),
    reminders_enabled: b.reminders_enabled === undefined ? undefined : v.bool(b.reminders_enabled),
    lang: b.lang === undefined ? undefined : v.oneOf(b.lang, 'lang', LANGS),
  });
  if (!debt) throw notFound('open_debt_not_found');
  res.json({ debt });
}

/** POST /api/debts/:id/payments — to'lov qabul qilish */
async function addPayment(req, res) {
  const id = v.id(req.params.id);
  const result = await Debt.addPayment(
    id,
    {
      amount: v.num(req.body.amount, 'amount', { min: 1, max: 1e12 }),
      note: v.str(req.body.note, 'note', { optional: true, max: 300 }),
    },
    req.user.id
  );
  res.json({ ...result, debt: await Debt.findById(id) });
}

async function cancel(req, res) {
  const debt = await Debt.cancel(v.id(req.params.id));
  if (!debt) throw notFound('open_debt_not_found');
  res.json({ debt });
}

/** POST /api/debts/:id/remind — hoziroq WhatsApp eslatma yuborish */
async function remindNow(req, res) {
  const result = await sendManualReminder(v.id(req.params.id));
  if (!result.ok) throw badRequest('remind_failed', { reason: result.response });
  res.json({ ok: true });
}

/** POST /api/debts/cron/run?slot=morning|evening — cron jobni qo'lda ishga tushirish (admin) */
async function runCron(req, res) {
  const slot = v.oneOf(req.query.slot || 'morning', 'slot', ['morning', 'evening']);
  const result = slot === 'evening' ? await eveningJob() : await morningJob();
  res.json({ ok: true, result });
}

module.exports = { list, get, create, update, addPayment, cancel, remindNow, runCron };
