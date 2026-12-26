'use strict';

const db = require('../database/connection');
const C = require('../services/gateContract');
const { sha256 } = require('../utils/sha256');
const { TOKEN_RE, createLinkToken, restoreLinkToken, approvalCode } = require('../utils/token');
const { HttpError, badRequest, notFound } = require('../utils/http');

const LINK_TTL_DAYS = 14;

// Usta faqat o'zi olgan zakazlarni ko'radi, admin — hammasini
const canSee = (user, order) => user.role === 'admin' || order.owner_id === user.id;

const Gate = {
  // ---------------- Zakazlar ----------------
  async _lock(client, id, user) {
    const { rows: [order] } = await client.query('SELECT * FROM gate_orders WHERE id = $1 FOR UPDATE', [id]);
    if (!order || !canSee(user, order)) throw notFound('order_not_found');
    if (order.status === 'cancelled') throw badRequest('gate_cancelled');
    return order;
  },

  _withCraftsman(id) {
    return db.one(
      `SELECT o.*, c.name AS craftsman_name FROM gate_orders o LEFT JOIN gate_craftsmen c ON c.id = o.craftsman_id WHERE o.id = $1`,
      [id]
    );
  },

  list(user) {
    return db.many(
      `SELECT id, status, approval_unseen, created_at, data->>'customer_name' AS customer_name, data->>'gate_type' AS gate_type,
              (data->>'price')::numeric AS price, data->>'currency' AS currency, data->>'ready_date' AS ready_date
         FROM gate_orders WHERE $1 OR owner_id = $2 ORDER BY id DESC LIMIT 300`,
      [user.role === 'admin', user.id]
    );
  },

  async get(id, user) {
    const order = await this._withCraftsman(id);
    if (!order || !canSee(user, order)) throw notFound('order_not_found');
    const versions = await db.many(
      `SELECT v.id, v.version_no, v.sha256, v.created_at,
              CASE WHEN a.id IS NULL THEN NULL ELSE json_build_object('code', a.code, 'customer_name', a.customer_name,
                'phone', a.phone, 'approved_at', a.approved_at, 'ip', a.ip, 'user_agent', a.user_agent) END AS approval
         FROM gate_versions v LEFT JOIN gate_approvals a ON a.version_id = v.id
        WHERE v.order_id = $1 ORDER BY v.version_no DESC`,
      [id]
    );
    const files = await db.many('SELECT id, kind, mime, size_bytes, created_at FROM gate_files WHERE order_id = $1 ORDER BY id', [id]);
    const link = await db.one('SELECT nonce, token_hash, expires_at, viewed_at FROM gate_links WHERE order_id = $1 AND revoked_at IS NULL', [id]);
    const token = link && link.expires_at > new Date() ? restoreLinkToken(link.nonce, link.token_hash) : null;
    return { order, versions, files, link: token ? { token, expires_at: link.expires_at, viewed_at: link.viewed_at } : null };
  },

  /** Yangi zakaz uchun boshlang'ich qiymatlar: shu ustaning oxirgi zakazidan */
  lastMaster(userId) {
    return db.one(
      `SELECT data->>'master_name' AS master_name, data->>'master_phone' AS master_phone, data->>'currency' AS currency, data->>'lang' AS lang
         FROM gate_orders WHERE owner_id = $1 ORDER BY id DESC LIMIT 1`,
      [userId]
    );
  },

  async create(data, craftsmanId, user) {
    if (data.drawing_id) await this.file(data.drawing_id, user, 'drawing');
    const { id } = await db.one('INSERT INTO gate_orders (owner_id, craftsman_id, data) VALUES ($1, $2, $3) RETURNING id', [
      user.id,
      craftsmanId,
      JSON.stringify(data),
    ]);
    return id;
  },

  /**
   * Shartnoma bir marta tuzilgan bo'lsa, unga kiradigan har qanday o'zgarish yangi versiya ochadi:
   * eski havola o'chadi, eski versiya va tasdiq tarixda qoladi. Yasovchi usta shartnomaga kirmaydi.
   */
  async update(id, data, craftsmanId, user) {
    if (data.drawing_id) await this.file(data.drawing_id, user, 'drawing');
    return db.withTransaction(async (client) => {
      const order = await this._lock(client, id, user);
      const changed = !C.sameData(order.data, data);
      await client.query('UPDATE gate_orders SET data = $2, craftsman_id = $3 WHERE id = $1', [id, JSON.stringify(data), craftsmanId]);
      if (!changed || !order.current_version_id) return;
      C.assertComplete(data);
      await this._revoke(client, id);
      await this._newVersion(client, order, data, user);
      await client.query(`UPDATE gate_orders SET status = 'reapprove', approval_unseen = FALSE WHERE id = $1`, [id]);
    });
  },

  async _newVersion(client, order, data, user) {
    const { rows: [{ n }] } = await client.query('SELECT COALESCE(MAX(version_no), 0) + 1 AS n FROM gate_versions WHERE order_id = $1', [order.id]);
    const { rows: [drawing] } = await client.query('SELECT sha256 FROM gate_files WHERE id = $1', [data.drawing_id]);
    const snapshot = JSON.stringify(C.buildSnapshot({ order, data, versionNo: n, drawingSha256: drawing && drawing.sha256 }));
    const { rows: [version] } = await client.query(
      `INSERT INTO gate_versions (order_id, version_no, snapshot, sha256, drawing_id, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [order.id, n, snapshot, sha256(snapshot), data.drawing_id, user.id]
    );
    await client.query('UPDATE gate_orders SET current_version_id = $2 WHERE id = $1', [order.id, version.id]);
    return version.id;
  },

  _revoke(client, orderId) {
    return client.query('UPDATE gate_links SET revoked_at = NOW() WHERE order_id = $1 AND revoked_at IS NULL', [orderId]);
  },

  /** Joriy versiya uchun yangi havola (oldingisi shu zahoti ishlamay qoladi) */
  async send(id, user) {
    return db.withTransaction(async (client) => {
      const order = await this._lock(client, id, user);
      C.assertComplete(order.data);
      const versionId = order.current_version_id || (await this._newVersion(client, order, order.data, user));
      await this._revoke(client, id);
      const { nonce, tokenHash } = createLinkToken();
      await client.query(
        `INSERT INTO gate_links (order_id, version_id, nonce, token_hash, expires_at) VALUES ($1,$2,$3,$4, NOW() + make_interval(days => $5))`,
        [id, versionId, nonce, tokenHash, LINK_TTL_DAYS]
      );
      // Tasdiqlangan versiyaga havola qayta berilsa (mijoz yo'qotgan) — holat o'zgarmaydi
      await client.query(
        `UPDATE gate_orders SET status = CASE WHEN EXISTS (SELECT 1 FROM gate_approvals WHERE version_id = $2) THEN 'approved' ELSE 'sent' END WHERE id = $1`,
        [id, versionId]
      );
    });
  },

  async revokeLink(id, user) {
    return db.withTransaction(async (client) => {
      await this._lock(client, id, user);
      await this._revoke(client, id);
      // Mijozda ishlaydigan havola qolmadi: "Yuborildi" deb ko'rsatish noto'g'ri bo'lardi
      await client.query(
        `UPDATE gate_orders SET status = CASE WHEN EXISTS (SELECT 1 FROM gate_approvals WHERE order_id = $1) THEN 'reapprove' ELSE 'draft' END
          WHERE id = $1 AND status IN ('sent', 'viewed')`,
        [id]
      );
    });
  },

  async cancel(id, user) {
    return db.withTransaction(async (client) => {
      await this._lock(client, id, user);
      await this._revoke(client, id);
      await client.query(`UPDATE gate_orders SET status = 'cancelled', approval_unseen = FALSE WHERE id = $1`, [id]);
    });
  },

  // ---------------- Bildirishnoma ----------------
  unseen(userId) {
    return db.many(
      `SELECT id, data->>'customer_name' AS customer_name FROM gate_orders WHERE owner_id = $1 AND approval_unseen ORDER BY id DESC LIMIT 20`,
      [userId]
    );
  },

  markSeen(id, userId) {
    return db.query('UPDATE gate_orders SET approval_unseen = FALSE WHERE id = $1 AND owner_id = $2 AND approval_unseen', [id, userId]);
  },

  // ---------------- Fayllar ----------------
  async addFile({ orderId = null, kind, mime, data }, user) {
    if (orderId) {
      const order = await db.one('SELECT owner_id FROM gate_orders WHERE id = $1', [orderId]);
      if (!order || !canSee(user, order)) throw notFound('order_not_found');
    }
    return db.one(
      `INSERT INTO gate_files (order_id, kind, mime, data, size_bytes, sha256, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, kind, mime, size_bytes, created_at`,
      [orderId, kind, mime, data, data.length, sha256(data), user.id]
    );
  },

  async file(id, user, kind = null) {
    const file = await db.one(
      `SELECT f.id, f.kind, f.mime, f.data FROM gate_files f
        WHERE f.id = $1 AND ($4::text IS NULL OR f.kind = $4)
          AND ($2 OR f.uploaded_by = $3
               OR EXISTS (SELECT 1 FROM gate_orders o WHERE o.owner_id = $3 AND (o.id = f.order_id OR (o.data->>'drawing_id')::int = f.id)))`,
      [id, user.role === 'admin', user.id, kind]
    );
    if (!file) throw notFound();
    return file;
  },

  // ---------------- Yasovchi ustalar ----------------
  craftsmen() {
    return db.many('SELECT id, name FROM gate_craftsmen WHERE is_active ORDER BY name');
  },

  /** Ro'yxatdan olingan usta qayta qo'shilsa — tiklanadi */
  addCraftsman(name, phone) {
    return db.one(
      `INSERT INTO gate_craftsmen (name, phone) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET is_active = TRUE, phone = COALESCE(EXCLUDED.phone, gate_craftsmen.phone) RETURNING id, name`,
      [name, phone]
    );
  },

  hideCraftsman(id) {
    return db.one('UPDATE gate_craftsmen SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  },

  // ---------------- Pechat ----------------
  /** Joriy versiya; hali yuborilmagan bo'lsa — qoralama ko'rinishi */
  async forPrint(orderId) {
    const order = await this._withCraftsman(orderId);
    if (!order) return null;
    const version = await db.one('SELECT id, snapshot, drawing_id FROM gate_versions WHERE id = $1', [order.current_version_id]);
    const drawing = await this.drawing(version ? version.drawing_id : order.data.drawing_id);
    return {
      contract: version ? JSON.parse(version.snapshot) : C.buildSnapshot({ order, data: order.data, versionNo: 0 }),
      craftsman: order.craftsman_name,
      drawing: drawing && drawing.data,
      approval: version && (await db.one('SELECT * FROM gate_approvals WHERE version_id = $1', [version.id])),
    };
  },

  drawing(id) {
    return id ? db.one('SELECT mime, data FROM gate_files WHERE id = $1', [id]) : null;
  },

  // ---------------- Mijoz (faqat token orqali) ----------------
  /** Token → o'z versiyasi. Zakaz raqami qabul qilinmaydi, shuning uchun boshqa zakazga yo'l yo'q */
  async byToken(token, client = db) {
    if (!TOKEN_RE.test(String(token))) throw notFound('link_not_found');
    const { rows: [link] } = await client.query(
      `SELECT l.id AS link_id, l.order_id, l.version_id, l.revoked_at, l.expires_at, v.snapshot, v.sha256, v.drawing_id,
              o.current_version_id, o.status
         FROM gate_links l JOIN gate_versions v ON v.id = l.version_id JOIN gate_orders o ON o.id = l.order_id
        WHERE l.token_hash = $1`,
      [sha256(token)]
    );
    if (!link) throw notFound('link_not_found');
    if (link.revoked_at || link.status === 'cancelled' || link.current_version_id !== link.version_id) throw new HttpError(410, 'link_revoked');
    if (link.expires_at <= new Date()) throw new HttpError(410, 'link_expired');
    const { rows: [approval] } = await client.query('SELECT * FROM gate_approvals WHERE version_id = $1', [link.version_id]);
    return { ...link, contract: JSON.parse(link.snapshot), approval: approval || null };
  },

  async markViewed(token) {
    const link = await this.byToken(token);
    await db.query('UPDATE gate_links SET viewed_at = COALESCE(viewed_at, NOW()) WHERE id = $1', [link.link_id]);
    await db.query(`UPDATE gate_orders SET status = 'viewed' WHERE id = $1 AND status = 'sent' AND current_version_id = $2`, [link.order_id, link.version_id]);
  },

  /**
   * Yagona tasdiqlash joyi. Zakaz qatori qulflanadi: usta ayni paytda narxni o'zgartirsa,
   * yo tasdiq eski versiyaga ulguradi, yo mijoz "havola ishlamaydi" xabarini oladi.
   */
  async approve(token, { sha, ip, userAgent }) {
    return db.withTransaction(async (client) => {
      const { order_id } = await this.byToken(token, client);
      await client.query('SELECT 1 FROM gate_orders WHERE id = $1 FOR UPDATE', [order_id]);
      const link = await this.byToken(token, client);
      if (link.approval) return link.approval;
      if (sha !== link.sha256) throw badRequest('bad_data');
      const { rows: [approval] } = await client.query(
        `INSERT INTO gate_approvals (order_id, version_id, link_id, code, customer_name, phone, sha256, ip, user_agent)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [order_id, link.version_id, link.link_id, approvalCode(), link.contract.customer_name, link.contract.whatsapp, link.sha256, ip, userAgent]
      );
      await client.query(`UPDATE gate_orders SET status = 'approved', approval_unseen = TRUE WHERE id = $1`, [order_id]);
      return approval;
    });
  },
};

module.exports = Gate;
