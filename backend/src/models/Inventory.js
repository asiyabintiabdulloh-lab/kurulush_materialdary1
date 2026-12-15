'use strict';

const db = require('../database/connection');
const Transaction = require('./Transaction');
const { badRequest, notFound } = require('../utils/http');

const EDITABLE = ['sku', 'name', 'category', 'unit', 'min_quantity', 'cost_price', 'sale_price', 'is_active'];

const Inventory = {
  EDITABLE,

  list({ search, category, lowOnly = false } = {}) {
    const where = ['is_active'];
    const params = [];
    if (search) {
      params.push(`%${search}%`);
      where.push(`(name ILIKE $${params.length} OR sku ILIKE $${params.length})`);
    }
    if (category) {
      params.push(category);
      where.push(`category = $${params.length}`);
    }
    if (lowOnly) where.push('quantity <= min_quantity');
    return db.many(
      `SELECT *, (quantity <= min_quantity) AS is_low, quantity * cost_price AS stock_value
       FROM inventory WHERE ${where.join(' AND ')}
       ORDER BY (quantity <= min_quantity) DESC, category, name`,
      params
    );
  },

  summary() {
    return db.one(
      `SELECT COUNT(*)::int AS items,
              COUNT(*) FILTER (WHERE quantity <= min_quantity)::int AS low_count,
              COALESCE(SUM(quantity * cost_price), 0) AS stock_value,
              COALESCE(SUM(quantity * sale_price), 0) AS retail_value
       FROM inventory WHERE is_active`
    );
  },

  lowStock() {
    return db.many(
      `SELECT id, name, unit, quantity, min_quantity FROM inventory
       WHERE is_active AND quantity <= min_quantity ORDER BY quantity / NULLIF(min_quantity, 0) NULLS FIRST`
    );
  },

  findById(id) {
    return db.one('SELECT *, (quantity <= min_quantity) AS is_low FROM inventory WHERE id = $1', [id]);
  },

  async create(data, userId) {
    return db.withTransaction(async (client) => {
      const { rows: [item] } = await client.query(
        `INSERT INTO inventory (sku, name, category, unit, quantity, min_quantity, cost_price, sale_price)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [
          data.sku || null,
          data.name,
          data.category || 'Прочее',
          data.unit || 'pcs',
          data.quantity || 0,
          data.min_quantity || 0,
          data.cost_price || 0,
          data.sale_price || 0,
        ]
      );
      if (item.quantity > 0) {
        await client.query(
          `INSERT INTO inventory_movements (inventory_id, type, quantity, unit_price, note, user_id)
           VALUES ($1, 'in', $2, $3, 'initial', $4)`, // 'initial' — ilova "Boshlang'ich qoldiq" deb tarjima qiladi
          [item.id, item.quantity, item.cost_price, userId]
        );
      }
      return item;
    });
  },

  async update(id, data) {
    const cols = EDITABLE.filter((k) => data[k] !== undefined);
    if (!cols.length) return this.findById(id);
    return db.one(
      `UPDATE inventory SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING *`,
      [id, ...cols.map((k) => data[k])]
    );
  },

  /**
   * Ombor harakati.
   *  - in:     kirim (yangi partiya). record_expense=true bo'lsa xomashyo xarajati sifatida chiqimga yoziladi
   *  - out:    chiqim (sotuv / ishlab chiqarishga sarf). sell=true bo'lsa do'kon sotuvi sifatida kirimga yoziladi
   *  - adjust: inventarizatsiya — quantity yangi haqiqiy qoldiq
   */
  async move(id, { type, quantity, unit_price, note, sell = false, record_expense = false }, userId) {
    return db.withTransaction(async (client) => {
      const { rows: [item] } = await client.query('SELECT * FROM inventory WHERE id = $1 FOR UPDATE', [id]);
      if (!item) throw notFound('stock_not_found');

      let delta;
      if (type === 'in') delta = quantity;
      else if (type === 'out') {
        if (quantity > item.quantity) {
          throw badRequest('not_enough_stock', { qty: item.quantity, unit: item.unit });
        }
        delta = -quantity;
      } else {
        delta = quantity - item.quantity;
      }

      const price =
        unit_price != null ? unit_price : type === 'out' ? item.sale_price : type === 'in' ? item.cost_price : null;

      const { rows: [updated] } = await client.query(
        `UPDATE inventory SET quantity = quantity + $2,
           cost_price = CASE WHEN $3::boolean AND $4::numeric IS NOT NULL THEN $4 ELSE cost_price END
         WHERE id = $1 RETURNING *, (quantity <= min_quantity) AS is_low`,
        [id, delta, type === 'in', type === 'in' ? price : null]
      );

      const { rows: [movement] } = await client.query(
        `INSERT INTO inventory_movements (inventory_id, type, quantity, unit_price, note, user_id)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [id, type, delta, price, note || null, userId]
      );

      if (type === 'out' && sell && price > 0) {
        await Transaction.create(
          {
            type: 'income',
            category: 'shop_sale',
            amount: Math.round(price * quantity * 100) / 100,
            description: `${item.name} — ${quantity}`,
            ref_type: 'inventory',
            ref_id: movement.id,
            user_id: userId,
          },
          client
        );
      }
      if (type === 'in' && record_expense && price > 0) {
        await Transaction.create(
          {
            type: 'expense',
            category: 'raw_material',
            amount: Math.round(price * quantity * 100) / 100,
            description: `${item.name} — ${quantity}`,
            ref_type: 'inventory',
            ref_id: movement.id,
            user_id: userId,
          },
          client
        );
      }

      return { item: updated, movement };
    });
  },

  movements(id, limit = 50) {
    return db.many(
      `SELECT m.*, u.first_name AS user_name FROM inventory_movements m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.inventory_id = $1 ORDER BY m.created_at DESC LIMIT $2`,
      [id, limit]
    );
  },

  deactivate(id) {
    return db.one('UPDATE inventory SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  },
};

module.exports = Inventory;
