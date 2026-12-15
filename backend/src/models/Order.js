'use strict';

const db = require('../database/connection');
const Product = require('./Product');
const { badRequest, notFound } = require('../utils/http');

const STATUSES = ['new', 'confirmed', 'measuring', 'in_production', 'installing', 'completed', 'cancelled'];
const PAYMENT_METHODS = ['cash', 'card', 'mbank', 'odengi', 'debt'];

const round2 = (n) => Math.round(n * 100) / 100;

const Order = {
  STATUSES,
  PAYMENT_METHODS,

  /**
   * Buyurtma yaratish. Narxlar FAQAT serverda, bazadagi joriy narxlardan hisoblanadi —
   * mijoz yuborgan narxga ishonilmaydi.
   *
   * @param {object} input
   * @param {Array<{product_id:number, quantity:number, color_id?:number, pattern_ids?:number[]}>} input.items
   * @param {number[]} input.bump_ids
   */
  async create(input) {
    const { items, bump_ids = [], userId, createdBy = null } = input;
    const lang = input.lang;
    if (!Array.isArray(items) || !items.length) throw badRequest('cart_empty');
    if (items.length > 50) throw badRequest('too_many_items');

    return db.withTransaction(async (client) => {
      const productIds = [...new Set(items.map((i) => Number(i.product_id)))];
      const optionIds = [
        ...new Set(items.flatMap((i) => [i.color_id, ...(i.pattern_ids || [])].filter(Boolean).map(Number))),
      ];

      // Bitta tranzaksiya ulanishida so'rovlar ketma-ket bajariladi.
      // Nomlar mijoz tilida saqlanadi (chek va xabarlarda shunday ko'rinadi)
      const products = await Product.findManyByIds(productIds, client, lang);
      const options = optionIds.length ? await Product.findOptionsByIds(optionIds, client, lang) : [];
      const bumps = bump_ids.length ? await Product.findBumpsByIds([...new Set(bump_ids.map(Number))], client, lang) : [];

      const productMap = new Map(products.map((p) => [p.id, p]));
      const optionMap = new Map(options.map((o) => [o.id, o]));

      let subtotal = 0;
      const lines = items.map((raw, idx) => {
        const product = productMap.get(Number(raw.product_id));
        if (!product) throw badRequest('item_not_found', { n: idx + 1 });
        const quantity = Number(raw.quantity);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
          throw badRequest('quantity_invalid', { name: product.name });
        }

        let color = null;
        let patterns = [];
        if (product.customizable) {
          if (raw.color_id) {
            color = optionMap.get(Number(raw.color_id));
            if (!color || color.kind !== 'color') throw badRequest('color_not_found', { name: product.name });
          }
          patterns = [...new Set((raw.pattern_ids || []).map(Number))].map((pid) => {
            const p = optionMap.get(pid);
            if (!p || p.kind !== 'pattern') throw badRequest('pattern_not_found', { name: product.name });
            return p;
          });
        }

        const optionsPrice = (color ? color.price_delta : 0) + patterns.reduce((s, p) => s + p.price_delta, 0);
        const unitPrice = round2(product.price + optionsPrice);
        const lineTotal = round2(unitPrice * quantity);
        subtotal += lineTotal;

        return { product, quantity, color, patterns, optionsPrice, unitPrice, lineTotal };
      });

      const bumpsTotal = round2(bumps.reduce((s, b) => s + b.price, 0));
      subtotal = round2(subtotal);
      const total = round2(subtotal + bumpsTotal);

      const paymentStatus =
        input.payment_method === 'debt' ? 'debt' : input.payment_method === 'cash' ? 'unpaid' : 'pending';

      const { rows: [order] } = await client.query(
        `INSERT INTO orders (user_id, customer_name, customer_phone, address, note, payment_method, payment_status,
                             subtotal, bumps_total, total, debt_due_date, created_by, lang)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [
          userId,
          input.customer_name,
          input.customer_phone,
          input.address,
          input.note,
          input.payment_method,
          paymentStatus,
          subtotal,
          bumpsTotal,
          total,
          input.debt_due_date || null,
          createdBy,
          lang || null,
        ]
      );

      for (const l of lines) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, product_name, quantity, base_price, color_id, color_name,
                                    pattern_ids, pattern_names, options_price, unit_price, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            order.id,
            l.product.id,
            l.product.name,
            l.quantity,
            l.product.price,
            l.color ? l.color.id : null,
            l.color ? `${l.color.name}${l.color.ral_code ? ` (${l.color.ral_code})` : ''}` : null,
            l.patterns.map((p) => p.id),
            l.patterns.map((p) => p.name),
            l.optionsPrice,
            l.unitPrice,
            l.lineTotal,
          ]
        );
      }

      for (const b of bumps) {
        await client.query('INSERT INTO order_bump_items (order_id, bump_id, name, price) VALUES ($1,$2,$3,$4)', [
          order.id,
          b.id,
          b.name,
          b.price,
        ]);
      }

      // Nasiya: qarzdorlik yozuvi avtomatik ochiladi (WhatsApp eslatmalari shu yozuvdan ishlaydi)
      if (input.payment_method === 'debt') {
        await client.query(
          `INSERT INTO debts (customer_name, whatsapp_phone, amount, due_date, description, order_id, created_by, lang)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            input.customer_name,
            input.customer_phone,
            total,
            input.debt_due_date,
            `#${order.id}`,
            order.id,
            createdBy || userId,
            lang || 'ru',
          ]
        );
      }

      return this._loadFull(order.id, client);
    });
  },

  async _loadFull(id, client = db) {
    const q = (text, params) => client.query(text, params).then((r) => r.rows);
    const [order] = await q('SELECT * FROM orders WHERE id = $1', [id]);
    if (!order) return null;
    const items = await q('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [id]);
    const bumps = await q('SELECT * FROM order_bump_items WHERE order_id = $1 ORDER BY id', [id]);
    return { ...order, items, bumps };
  },

  findById(id) {
    return this._loadFull(id);
  },

  async list({ userId, status, limit = 50, offset = 0 } = {}) {
    const where = [];
    const params = [];
    if (userId) {
      params.push(userId);
      where.push(`o.user_id = $${params.length}`);
    }
    if (status) {
      params.push(status);
      where.push(`o.status = $${params.length}`);
    }
    params.push(limit, offset);
    return db.many(
      `SELECT o.*,
              COALESCE((SELECT json_agg(json_build_object(
                  'product_name', i.product_name, 'quantity', i.quantity, 'color_name', i.color_name,
                  'pattern_names', i.pattern_names, 'line_total', i.line_total) ORDER BY i.id)
                FROM order_items i WHERE i.order_id = o.id), '[]') AS items,
              COALESCE((SELECT json_agg(json_build_object('name', b.name, 'price', b.price))
                FROM order_bump_items b WHERE b.order_id = o.id), '[]') AS bumps
       FROM orders o
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY o.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
  },

  /**
   * Holatni o'zgartirish. "completed" bo'lganda (nasiya bo'lmasa) to'lov qabul qilingan deb hisoblanadi
   * va kirim tranzaksiyasi yoziladi. "cancelled" — bog'liq nasiya bekor qilinadi.
   */
  async setStatus(id, status, userId) {
    return db.withTransaction(async (client) => {
      const { rows: [order] } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
      if (!order) throw notFound('order_not_found');
      if (order.status === 'cancelled') throw badRequest('order_cancelled_locked');

      await client.query('UPDATE orders SET status = $2 WHERE id = $1', [id, status]);

      if (status === 'completed' && order.payment_status !== 'debt' && order.payment_status !== 'paid') {
        await this._markPaid(client, order, userId);
      }

      if (status === 'cancelled') {
        await client.query(
          `UPDATE debts SET status = 'cancelled', closed_at = NOW() WHERE order_id = $1 AND status = 'open'`,
          [id]
        );
        // Agar to'lov olingan bo'lsa, kirim yozuvini qaytaramiz
        await client.query(`DELETE FROM transactions WHERE ref_type = 'order' AND ref_id = $1`, [id]);
        await client.query(
          `UPDATE orders SET payment_status = CASE WHEN payment_status = 'paid' THEN 'unpaid' ELSE payment_status END
           WHERE id = $1`,
          [id]
        );
      }

      return this._loadFull(id, client);
    });
  },

  /** To'lov qabul qilindi deb belgilash (naqd / Click / Payme) */
  async markPaid(id, userId) {
    return db.withTransaction(async (client) => {
      const { rows: [order] } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
      if (!order) throw notFound('order_not_found');
      if (order.payment_status === 'debt') throw badRequest('order_debt_pay_in_debts');
      if (order.status === 'cancelled') throw badRequest('order_cancelled');
      if (order.payment_status !== 'paid') await this._markPaid(client, order, userId);
      return this._loadFull(id, client);
    });
  },

  async _markPaid(client, order, userId) {
    await client.query(`UPDATE orders SET payment_status = 'paid' WHERE id = $1`, [order.id]);
    await client.query(
      `INSERT INTO transactions (type, category, amount, description, ref_type, ref_id, user_id)
       VALUES ('income', 'order', $1, $2, 'order', $3, $4)
       ON CONFLICT (ref_type, ref_id) WHERE ref_type IN ('order', 'service') DO NOTHING`,
      // Tavsif tilga bog'liq emas: ilova "Buyurtmalar" toifasi nomini o'zi tarjima qiladi
      [order.total, `#${order.id} — ${order.customer_name}`, order.id, userId]
    );
  },

  countByStatus() {
    return db.many(`SELECT status, COUNT(*)::int AS count FROM orders GROUP BY status`);
  },
};

module.exports = Order;
