'use strict';

const Transaction = require('../models/Transaction');
const Order = require('../models/Order');
const Inventory = require('../models/Inventory');
const Debt = require('../models/Debt');
const v = require('../utils/validate');
const { notFound, badRequest, forbidden } = require('../utils/http');
const { todayLocal } = require('../utils/time');

// Xizmatlar faqat darhol to'lanadi; nasiyaga berilgan ish "Nasiyalar" bo'limida ochiladi
const PAYMENT_METHODS = ['cash', 'card', 'mbank', 'odengi'];

/** GET /api/finance/report?period=day|month|year&date=YYYY-MM-DD */
async function report(req, res) {
  const period = v.oneOf(req.query.period || 'day', 'period', ['day', 'month', 'year']);
  const date = v.date(req.query.date, 'date', { optional: true }) || todayLocal();
  res.json(await Transaction.report(period, date));
}

/** GET /api/finance/dashboard — admin bosh paneli uchun qisqa ko'rsatkichlar */
async function dashboard(req, res) {
  const today = todayLocal();
  const [day, month, stock, debts, orders] = await Promise.all([
    Transaction.report('day', today).then((r) => r.totals),
    Transaction.report('month', today).then((r) => r.totals),
    Inventory.summary(),
    Debt.summary(),
    Order.countByStatus(),
  ]);
  res.json({ today: day, month, stock, debts, orders });
}

/** GET /api/finance/transactions */
async function listTransactions(req, res) {
  const type = v.oneOf(req.query.type, 'type', ['income', 'expense'], { optional: true });
  const from = v.date(req.query.from, 'from', { optional: true });
  const to = v.date(req.query.to, 'to', { optional: true });
  const limit = v.num(req.query.limit, 'limit', { optional: true, min: 1, max: 500, integer: true }) || 100;
  const offset = v.num(req.query.offset, 'offset', { optional: true, min: 0, integer: true }) || 0;
  const category = v.str(req.query.category, 'category', { optional: true, max: 48 });
  res.json({ transactions: await Transaction.list({ type, category, from, to, limit, offset }) });
}

/** POST /api/finance/transactions — qo'lda kirim/chiqim (xomashyo, elektr, ish haqi...) */
async function createTransaction(req, res) {
  const type = v.oneOf(req.body.type, 'type', ['income', 'expense']);
  const categories = type === 'income' ? Transaction.INCOME_CATEGORIES : Transaction.EXPENSE_CATEGORIES;
  const category = v.oneOf(req.body.category, 'category', categories);
  if (['order', 'service', 'debt_payment'].includes(category)) {
    throw badRequest('manual_tx_auto');
  }
  const occurredDate = v.date(req.body.date, 'date', { optional: true });
  const tx = await Transaction.create({
    type,
    category,
    amount: v.num(req.body.amount, 'amount', { min: 1, max: 1e12 }),
    description: v.str(req.body.description, 'description', { optional: true, max: 500 }),
    user_id: req.user.id,
    // Sana tanlansa — o'sha kunning tushlik vaqti (vaqt mintaqasi chegarasida adashmaslik uchun)
    occurred_at: occurredDate ? `${occurredDate}T12:00:00` : null,
  });
  res.status(201).json({ transaction: tx });
}

/** DELETE /api/finance/transactions/:id — faqat qo'lda kiritilgan yozuvlar */
async function deleteTransaction(req, res) {
  const removed = await Transaction.remove(v.id(req.params.id));
  if (!removed) throw notFound('tx_not_found');
  res.json({ ok: true });
}

// ---------------- Tezkor xizmat kiritish doskasi ----------------

/** POST /api/services — ishchi bosh sahifadan bajarilgan ishni kiritadi */
async function logService(req, res) {
  const service = await Transaction.logService({
    staff_id: req.user.id,
    service_type: v.oneOf(req.body.service_type, 'service_type', Transaction.SERVICE_TYPES),
    description: v.str(req.body.description, 'description', { max: 500 }),
    amount: v.num(req.body.amount, 'amount', { min: 1, max: 1e11 }),
    payment_method: v.oneOf(req.body.payment_method || 'cash', 'payment_method', PAYMENT_METHODS),
    customer_name: v.str(req.body.customer_name, 'customer_name', { optional: true, max: 160 }),
  });
  res.status(201).json({ service });
}

/** GET /api/services?date=YYYY-MM-DD — kunlik xizmatlar (ishchi faqat o'zinikini ko'radi) */
async function listServices(req, res) {
  const date = v.date(req.query.date, 'date', { optional: true }) || todayLocal();
  const staffId = req.user.role === 'admin' ? undefined : req.user.id;
  const [services, summary] = await Promise.all([
    Transaction.listServices({ staffId, date, limit: 100 }),
    Transaction.todayServiceSummary(date),
  ]);
  const mine = services.reduce((s, x) => s + x.amount, 0);
  res.json({ services, summary: req.user.role === 'admin' ? summary : { count: services.length, total: mine } });
}

/** DELETE /api/services/:id — xato kiritilgan yozuvni o'chirish (admin yoki o'sha kuni o'zi kiritgan ishchi) */
async function deleteService(req, res) {
  const id = v.id(req.params.id);
  if (req.user.role !== 'admin') {
    const own = await Transaction.listServices({ staffId: req.user.id, date: todayLocal(), limit: 200 });
    if (!own.some((s) => s.id === id)) throw forbidden('service_delete_own');
  }
  const removed = await Transaction.removeService(id);
  if (!removed) throw notFound();
  res.json({ ok: true });
}

module.exports = {
  report,
  dashboard,
  listTransactions,
  createTransaction,
  deleteTransaction,
  logService,
  listServices,
  deleteService,
};
