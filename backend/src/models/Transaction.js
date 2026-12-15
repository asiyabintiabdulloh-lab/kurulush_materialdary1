'use strict';

const db = require('../database/connection');

const INCOME_CATEGORIES = ['order', 'service', 'shop_sale', 'debt_payment', 'other_income'];
const EXPENSE_CATEGORIES = ['raw_material', 'electricity', 'salary', 'rent', 'transport', 'tools', 'other_expense'];

const SERVICE_TYPES = ['welding', 'cutting', 'repair', 'fabrication', 'shop_sale', 'other'];

const Transaction = {
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  SERVICE_TYPES,

  create({ type, category, amount, description, ref_type = null, ref_id = null, user_id = null, occurred_at = null }, client = db) {
    return client
      .query(
        `INSERT INTO transactions (type, category, amount, description, ref_type, ref_id, user_id, occurred_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, NOW())) RETURNING *`,
        [type, category, amount, description || null, ref_type, ref_id, user_id, occurred_at]
      )
      .then((r) => r.rows[0]);
  },

  list({ type, category, from, to, limit = 100, offset = 0 } = {}) {
    const where = [];
    const params = [];
    if (type) {
      params.push(type);
      where.push(`t.type = $${params.length}`);
    }
    if (category) {
      params.push(category);
      where.push(`t.category = $${params.length}`);
    }
    if (from) {
      params.push(from);
      where.push(`t.occurred_at >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      where.push(`t.occurred_at < ($${params.length}::date + 1)`);
    }
    params.push(limit, offset);
    return db.many(
      `SELECT t.*, u.first_name AS user_name
       FROM transactions t LEFT JOIN users u ON u.id = t.user_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY t.occurred_at DESC, t.id DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
  },

  remove(id) {
    return db.one(`DELETE FROM transactions WHERE id = $1 AND ref_type IS NULL RETURNING id`, [id]);
  },

  /**
   * Hisobot: kunlik / oylik / yillik.
   *  - day:   tanlangan kun jami + oxirgi 14 kunlik grafik (kunlar bo'yicha)
   *  - month: tanlangan oy jami + oy ichidagi kunlar bo'yicha grafik
   *  - year:  tanlangan yil jami + oylar bo'yicha grafik
   */
  async report(period, anchorDate) {
    const anchor = anchorDate; // 'YYYY-MM-DD'
    let rangeSql;
    let seriesSql;
    let bucket;

    if (period === 'day') {
      rangeSql = `$1::date, $1::date + 1`;
      seriesSql = `generate_series($1::date - 13, $1::date, interval '1 day')`;
      bucket = 'day';
    } else if (period === 'month') {
      rangeSql = `date_trunc('month', $1::date), date_trunc('month', $1::date) + interval '1 month'`;
      seriesSql = `generate_series(date_trunc('month', $1::date), date_trunc('month', $1::date) + interval '1 month' - interval '1 day', interval '1 day')`;
      bucket = 'day';
    } else {
      rangeSql = `date_trunc('year', $1::date), date_trunc('year', $1::date) + interval '1 year'`;
      seriesSql = `generate_series(date_trunc('year', $1::date), date_trunc('year', $1::date) + interval '11 months', interval '1 month')`;
      bucket = 'month';
    }

    const [totals, series, byCategory, prev] = await Promise.all([
      db.one(
        `WITH r AS (SELECT * FROM (VALUES (${rangeSql})) AS v(s, e))
         SELECT
           COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0)  AS income,
           COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0) AS expense,
           COUNT(*)::int AS count
         FROM transactions, r
         WHERE occurred_at >= r.s AND occurred_at < r.e`,
        [anchor]
      ),
      db.many(
        `SELECT to_char(g.d, 'YYYY-MM-DD') AS bucket,
                COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'income'), 0)  AS income,
                COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'expense'), 0) AS expense
         FROM ${seriesSql} AS g(d)
         LEFT JOIN transactions t ON date_trunc('${bucket}', t.occurred_at) = date_trunc('${bucket}', g.d)
         GROUP BY g.d ORDER BY g.d`,
        [anchor]
      ),
      db.many(
        `WITH r AS (SELECT * FROM (VALUES (${rangeSql})) AS v(s, e))
         SELECT type, category, SUM(amount) AS amount, COUNT(*)::int AS count
         FROM transactions, r
         WHERE occurred_at >= r.s AND occurred_at < r.e
         GROUP BY type, category ORDER BY amount DESC`,
        [anchor]
      ),
      // Oldingi davr bilan solishtirish
      db.one(
        `WITH r AS (SELECT * FROM (VALUES (${rangeSql})) AS v(s, e)),
              p AS (SELECT s - (e - s) AS s, s AS e FROM r)
         SELECT
           COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0)  AS income,
           COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0) AS expense
         FROM transactions, p
         WHERE occurred_at >= p.s AND occurred_at < p.e`,
        [anchor]
      ),
    ]);

    return {
      period,
      anchor,
      totals: { ...totals, profit: totals.income - totals.expense },
      previous: { ...prev, profit: prev.income - prev.expense },
      series: series.map((s) => ({ ...s, profit: s.income - s.expense })),
      byCategory,
    };
  },

  // ---------------- Xizmatlar jurnali ----------------
  async logService({ staff_id, service_type, description, amount, payment_method, customer_name }) {
    return db.withTransaction(async (client) => {
      const { rows: [service] } = await client.query(
        `INSERT INTO services_log (staff_id, service_type, description, amount, payment_method, customer_name)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [staff_id, service_type, description, amount, payment_method, customer_name || null]
      );
      // Nasiya bo'lmagan xizmat darhol kirimga yoziladi
      if (payment_method !== 'debt') {
        await this.create(
          {
            type: 'income',
            category: service_type === 'shop_sale' ? 'shop_sale' : 'service',
            amount,
            description,
            ref_type: 'service',
            ref_id: service.id,
            user_id: staff_id,
          },
          client
        );
      }
      return service;
    });
  },

  listServices({ staffId, date, limit = 50 } = {}) {
    const where = [];
    const params = [];
    if (staffId) {
      params.push(staffId);
      where.push(`s.staff_id = $${params.length}`);
    }
    if (date) {
      params.push(date);
      where.push(`s.created_at >= $${params.length}::date AND s.created_at < $${params.length}::date + 1`);
    }
    params.push(limit);
    return db.many(
      `SELECT s.*, u.first_name AS staff_name
       FROM services_log s LEFT JOIN users u ON u.id = s.staff_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY s.created_at DESC LIMIT $${params.length}`,
      params
    );
  },

  async removeService(id) {
    return db.withTransaction(async (client) => {
      await client.query(`DELETE FROM transactions WHERE ref_type = 'service' AND ref_id = $1`, [id]);
      const { rows } = await client.query('DELETE FROM services_log WHERE id = $1 RETURNING id', [id]);
      return rows[0] || null;
    });
  },

  todayServiceSummary(date) {
    return db.one(
      `SELECT COUNT(*)::int AS count, COALESCE(SUM(amount), 0) AS total
       FROM services_log WHERE created_at >= $1::date AND created_at < $1::date + 1`,
      [date]
    );
  },
};

module.exports = Transaction;
