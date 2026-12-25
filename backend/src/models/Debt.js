'use strict';

const db = require('../database/connection');
const Transaction = require('./Transaction');
const { badRequest, notFound } = require('../utils/http');
const { formatMoney } = require('../utils/time');

const SELECT = `
  d.*,
  (d.amount - d.paid_amount) AS remaining,
  (d.due_date - CURRENT_DATE) AS days_left,
  (SELECT MAX(r.created_at) FROM debt_reminders r WHERE r.debt_id = d.id AND r.success) AS last_reminder_at,
  (SELECT COUNT(*)::int FROM debt_reminders r WHERE r.debt_id = d.id AND r.success) AS reminders_sent
`;

const Debt = {
  create({ customer_name, whatsapp_phone, amount, due_date, description, order_id = null, lang = 'ru' }, userId) {
    return db.one(
      `INSERT INTO debts (customer_name, whatsapp_phone, amount, due_date, description, order_id, created_by, lang)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [customer_name, whatsapp_phone, amount, due_date, description || null, order_id, userId, lang]
    );
  },

  list({ status = 'open', search, limit = 200 } = {}) {
    const where = [];
    const params = [];
    if (status && status !== 'all') {
      params.push(status);
      where.push(`d.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(d.customer_name ILIKE $${params.length} OR d.whatsapp_phone LIKE $${params.length})`);
    }
    params.push(limit);
    return db.many(
      `SELECT ${SELECT} FROM debts d
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY (d.status = 'open') DESC, d.due_date ASC, d.id DESC
       LIMIT $${params.length}`,
      params
    );
  },

  async findById(id) {
    const debt = await db.one(`SELECT ${SELECT} FROM debts d WHERE d.id = $1`, [id]);
    if (!debt) return null;
    const [payments, reminders] = await Promise.all([
      db.many(
        `SELECT p.*, u.first_name AS user_name FROM debt_payments p LEFT JOIN users u ON u.id = p.user_id
         WHERE p.debt_id = $1 ORDER BY p.created_at DESC`,
        [id]
      ),
      db.many('SELECT * FROM debt_reminders WHERE debt_id = $1 ORDER BY created_at DESC LIMIT 30', [id]),
    ]);
    return { ...debt, payments, reminders };
  },

  summary() {
    return db.one(
      `SELECT COUNT(*)::int AS open_count,
              COALESCE(SUM(amount - paid_amount), 0) AS total_remaining,
              COUNT(*) FILTER (WHERE due_date < CURRENT_DATE)::int AS overdue_count,
              COALESCE(SUM(amount - paid_amount) FILTER (WHERE due_date < CURRENT_DATE), 0) AS overdue_amount,
              COUNT(*) FILTER (WHERE due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 3)::int AS due_soon_count
       FROM debts WHERE status = 'open'`
    );
  },

  /** To'lov qabul qilish (qisman yoki to'liq). To'liq yopilsa — status 'paid' */
  async addPayment(id, { amount, note }, userId) {
    return db.withTransaction(async (client) => {
      const { rows: [debt] } = await client.query('SELECT * FROM debts WHERE id = $1 FOR UPDATE', [id]);
      if (!debt) throw notFound('debt_not_found');
      if (debt.status !== 'open') throw badRequest('debt_closed');
      const remaining = Math.round((debt.amount - debt.paid_amount) * 100) / 100;
      if (amount > remaining) throw badRequest('payment_exceeds', { rest: formatMoney(remaining) });

      await client.query('INSERT INTO debt_payments (debt_id, amount, note, user_id) VALUES ($1, $2, $3, $4)', [
        id,
        amount,
        note || null,
        userId,
      ]);

      const fullyPaid = amount >= remaining;
      await client.query(
        `UPDATE debts SET paid_amount = paid_amount + $2,
           status = CASE WHEN $3 THEN 'paid'::debt_status ELSE status END,
           closed_at = CASE WHEN $3 THEN NOW() ELSE closed_at END
         WHERE id = $1`,
        [id, amount, fullyPaid]
      );

      await Transaction.create(
        {
          type: 'income',
          category: 'debt_payment',
          amount,
          description: `${debt.customer_name}${note ? ` — ${note}` : ''}`,
          ref_type: 'debt',
          ref_id: id,
          user_id: userId,
        },
        client
      );

      // Buyurtmaga bog'langan nasiya to'liq yopilsa — buyurtma ham to'langan bo'ladi
      if (debt.order_id) {
        await client.query(
          `UPDATE orders SET paid_amount = LEAST(total, paid_amount + $2),
                  payment_status = CASE WHEN $3 THEN 'paid'::payment_status ELSE payment_status END
           WHERE id = $1`,
          [debt.order_id, amount, fullyPaid]
        );
      }

      return { fullyPaid };
    });
  },

  update(id, data) {
    const allowed = ['customer_name', 'whatsapp_phone', 'due_date', 'description', 'reminders_enabled', 'lang'];
    const cols = allowed.filter((k) => data[k] !== undefined);
    if (!cols.length) return this.findById(id);
    return db.one(
      `UPDATE debts SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1 AND status = 'open' RETURNING *`,
      [id, ...cols.map((k) => data[k])]
    );
  },

  cancel(id) {
    return db.one(
      `UPDATE debts SET status = 'cancelled', closed_at = NOW() WHERE id = $1 AND status = 'open' RETURNING *`,
      [id]
    );
  },

  // ---------------- Cron uchun ----------------

  /** To'lov kunidan aynan N kun oldin turgan va hali shu tur eslatma yuborilmagan nasiyalar */
  findForPreDue(targetDate, today) {
    return db.many(
      `SELECT d.*, (d.amount - d.paid_amount) AS remaining FROM debts d
       WHERE d.status = 'open' AND d.reminders_enabled AND d.due_date = $1::date
         AND NOT EXISTS (SELECT 1 FROM debt_reminders r
                         WHERE r.debt_id = d.id AND r.kind = 'pre_due' AND r.sent_for = $2::date AND r.success)`,
      [targetDate, today]
    );
  },

  /** To'lov kuni kelgan yoki o'tib ketgan, yopilmagan nasiyalar (bugun shu turdagi eslatma yuborilmagan) */
  findDue(today, kind) {
    return db.many(
      `SELECT d.*, (d.amount - d.paid_amount) AS remaining, (CURRENT_DATE - d.due_date) AS overdue_days FROM debts d
       WHERE d.status = 'open' AND d.reminders_enabled AND d.due_date <= $1::date
         AND NOT EXISTS (SELECT 1 FROM debt_reminders r
                         WHERE r.debt_id = d.id AND r.kind = $2 AND r.sent_for = $1::date AND r.success)`,
      [today, kind]
    );
  },

  /** Eslatma natijasini yozish. Muvaffaqiyatsiz urinish keyingi ishga tushishda qayta sinaladi */
  recordReminder(debtId, kind, sentFor, success, response) {
    return db.query(
      `INSERT INTO debt_reminders (debt_id, kind, sent_for, success, response)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (debt_id, kind, sent_for) DO UPDATE
         SET success = EXCLUDED.success, response = EXCLUDED.response, created_at = NOW()
         WHERE debt_reminders.success = FALSE`,
      [debtId, kind, sentFor, success, String(response || '').slice(0, 1000)]
    );
  },
};

module.exports = Debt;
