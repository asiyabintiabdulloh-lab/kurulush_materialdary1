'use strict';

const Order = require('../models/Order');
const User = require('../models/User');
const v = require('../utils/validate');
const { badRequest, notFound, forbidden } = require('../utils/http');
const { todayLocal } = require('../utils/time');
const { round3 } = require('../utils/quantity');
const { paymentInfoFor, isMethodAvailable } = require('../services/payments');
const { notifyNewOrder, notifyUser } = require('../services/notifier');
const { t } = require('../i18n');

const NOTIFY_STATUSES = ['confirmed', 'measuring', 'in_production', 'installing', 'completed', 'cancelled'];

const isStaff = (u) => u.role === 'admin' || u.role === 'staff';

/** POST /api/orders — savatchadan buyurtma berish (mijoz yoki ishchi kiritadi) */
async function createOrder(req, res) {
  const b = req.body;
  if (!Array.isArray(b.items) || b.items.length === 0) throw badRequest('cart_empty');
  const payment_method = v.oneOf(b.payment_method, 'payment_method', Order.PAYMENT_METHODS);
  // Rekviziti sozlanmagan usul (masalan MBank raqami yo'q) qabul qilinmaydi
  if (!(await isMethodAvailable(payment_method))) throw badRequest('v_one_of', { field: 'payment_method' });

  let debt_due_date = null;
  if (payment_method === 'debt') {
    // Nasiya — faqat kelishilgan holda. Mijoz o'zi tanlasa, xodim tasdiqlashi uchun sana majburiy
    debt_due_date = v.date(b.debt_due_date, 'debt_due_date');
    if (debt_due_date <= todayLocal()) throw badRequest('debt_due_future');
  }

  const items = (Array.isArray(b.items) ? b.items : []).map((i) => ({
    product_id: v.id(i.product_id, 'product_id'),
    quantity: round3(v.num(i.quantity, 'quantity', { min: 0.001, max: 1000 })),
    cut_length_m: round3(v.num(i.cut_length_m, 'cut', { optional: true, min: 0.001, max: 1000 })),
    cut_width_m: round3(v.num(i.cut_width_m, 'cut', { optional: true, min: 0.001, max: 1000 })),
    color_id: i.color_id ? v.id(i.color_id, 'color_id') : null,
    pattern_ids: Array.isArray(i.pattern_ids) ? i.pattern_ids.slice(0, 10).map((p) => v.id(p, 'pattern_id')) : [],
  }));
  const bump_ids = Array.isArray(b.bump_ids) ? b.bump_ids.slice(0, 10).map((x) => v.id(x, 'bump_id')) : [];

  const customer_phone = v.phone(b.customer_phone, 'customer_phone');
  const order = await Order.create({
    items,
    bump_ids,
    payment_method,
    debt_due_date,
    total: isStaff(req.user) ? v.num(b.total, 'total', { optional: true, min: 1, max: 1e11 }) : null,
    // Mijoz nasiyaga olganda zaklat xodim bilan kelishiladi
    deposit: isStaff(req.user) || payment_method !== 'debt' ? v.num(b.deposit, 'deposit', { optional: true, min: 0, max: 1e11 }) : null,
    customer_name: v.str(b.customer_name, 'customer_name', { max: 160 }),
    customer_phone,
    address: v.str(b.address, 'address', { optional: true, max: 500 }),
    note: v.str(b.note, 'note', { optional: true, max: 1000 }),
    userId: req.user.id,
    createdBy: isStaff(req.user) ? req.user.id : null,
    lang: req.lang,
  });

  // Mijoz telefonini profilda eslab qolamiz (keyingi buyurtmada avtomatik to'ldiriladi)
  if (!isStaff(req.user) && !req.user.phone) User.updateProfile(req.user.id, { phone: customer_phone }).catch(() => {});

  notifyNewOrder(order);
  res.status(201).json({ order, payment: await paymentInfoFor(order) });
}

/** GET /api/orders/my — mijozning o'z buyurtmalari */
async function myOrders(req, res) {
  res.json({ orders: await Order.list({ userId: req.user.id, limit: 50 }) });
}

/** GET /api/orders — barcha buyurtmalar (ishchi/admin) */
async function listOrders(req, res) {
  const status = v.oneOf(req.query.status, 'status', Order.STATUSES, { optional: true });
  const limit = v.num(req.query.limit, 'limit', { optional: true, min: 1, max: 200, integer: true }) || 50;
  const offset = v.num(req.query.offset, 'offset', { optional: true, min: 0, integer: true }) || 0;
  const [orders, counts] = await Promise.all([Order.list({ status, limit, offset }), Order.countByStatus()]);
  res.json({ orders, counts });
}

async function getOrder(req, res) {
  const order = await Order.findById(v.id(req.params.id));
  if (!order) throw notFound('order_not_found');
  if (!isStaff(req.user) && order.user_id !== req.user.id) throw forbidden();
  res.json({ order, payment: await paymentInfoFor(order) });
}

/** PATCH /api/orders/:id/status */
async function updateStatus(req, res) {
  const status = v.oneOf(req.body.status, 'status', Order.STATUSES);
  const order = await Order.setStatus(v.id(req.params.id), status, req.user.id);

  // Mijozga Telegram orqali holat haqida xabar
  if (order.user_id && order.created_by !== order.user_id && NOTIFY_STATUSES.includes(status)) {
    const client = await User.findById(order.user_id);
    if (client) {
      const lang = client.lang || order.lang;
      notifyUser(client.telegram_id, `<b>${t(lang, 'order_title', { id: order.id })}</b>\n${t(lang, `notify_${status}`)}`);
    }
  }
  res.json({ order });
}

/** POST /api/orders/:id/payments { amount, method } — zaklat yoki ostatokning bir qismi olindi */
async function addPayment(req, res) {
  const order = await Order.addPayment(
    v.id(req.params.id),
    {
      amount: v.num(req.body.amount, 'amount', { min: 1, max: 1e11 }),
      method: v.oneOf(req.body.method || 'cash', 'payment_method', Order.RECEIVE_METHODS),
    },
    req.user.id
  );
  res.status(201).json({ order });
}

/** PATCH /api/orders/:id/total { total } — kelishilgan umumiy summa */
async function setTotal(req, res) {
  const order = await Order.setTotal(v.id(req.params.id), v.num(req.body.total, 'total', { min: 1, max: 1e11 }));
  res.json({ order });
}

/** POST /api/orders/:id/paid — ostatok to'liq olindi */
async function markPaid(req, res) {
  const order = await Order.markPaid(v.id(req.params.id), req.user.id);
  res.json({ order });
}

module.exports = { createOrder, myOrders, listOrders, getOrder, updateStatus, addPayment, setTotal, markPaid };
