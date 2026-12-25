'use strict';

/**
 * Telefon ekraniga o'rnatilgan ilova (PWA) uchun kirish. PWA Telegramdan tashqarida ishlaydi,
 * shuning uchun initData yo'q — foydalanuvchi bot orqali tasdiqlaydi:
 *
 *   1. PWA so'rov ochadi: ochiq `id` (bot havolasida), maxfiy `secret` (faqat PWA'da) va 4 xonali kod
 *   2. Foydalanuvchi t.me/<bot>?start=login_<id> ni ochib, kodni solishtirib tasdiqlaydi
 *   3. PWA `secret` bilan so'rab, bir martalik ravishda uzoq muddatli sessiya tokenini oladi
 */

const crypto = require('crypto');
const db = require('../database/connection');

const REQUEST_TTL_MIN = 10;
const SESSION_TTL_DAYS = 180;

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const random = (bytes) => crypto.randomBytes(bytes).toString('base64url');
const FRESH = `created_at > NOW() - interval '${REQUEST_TTL_MIN} minutes'`;

const Session = {
  REQUEST_TTL_MIN,

  async createRequest() {
    await db.query(`DELETE FROM login_requests WHERE NOT (${FRESH})`);
    await db.query(`DELETE FROM app_sessions WHERE last_used_at < NOW() - interval '${SESSION_TTL_DAYS} days'`);
    const id = random(16);
    const secret = random(32);
    const code = String(crypto.randomInt(1000, 10000));
    await db.query('INSERT INTO login_requests (id, secret_hash, code) VALUES ($1, $2, $3)', [id, hash(secret), code]);
    return { id, secret, code };
  },

  findRequest(id) {
    return db.one(`SELECT id, code FROM login_requests WHERE id = $1 AND user_id IS NULL AND ${FRESH}`, [id]);
  },

  approveRequest(id, userId) {
    return db.one(`UPDATE login_requests SET user_id = $2 WHERE id = $1 AND user_id IS NULL AND ${FRESH} RETURNING id`, [id, userId]);
  },

  rejectRequest(id) {
    return db.query('DELETE FROM login_requests WHERE id = $1 AND user_id IS NULL', [id]);
  },

  /** Tasdiqlangan bo'lsa token qaytaradi va so'rovni o'chiradi (bir martalik) */
  async claim(id, secret) {
    const found = await db.one(`SELECT user_id FROM login_requests WHERE id = $1 AND secret_hash = $2 AND ${FRESH}`, [id, hash(secret)]);
    if (!found) return { status: 'expired' };
    if (!found.user_id) return { status: 'pending' };
    return db.withTransaction(async (client) => {
      const { rows } = await client.query('DELETE FROM login_requests WHERE id = $1 AND secret_hash = $2 RETURNING user_id', [id, hash(secret)]);
      if (!rows.length) return { status: 'expired' };
      const token = random(32);
      await client.query('INSERT INTO app_sessions (token_hash, user_id) VALUES ($1, $2)', [hash(token), rows[0].user_id]);
      return { status: 'ok', token };
    });
  },

  async findUserId(token) {
    const s = await db.one(
      `UPDATE app_sessions SET last_used_at = NOW()
        WHERE token_hash = $1 AND last_used_at > NOW() - interval '${SESSION_TTL_DAYS} days' RETURNING user_id`,
      [hash(token)]
    );
    return s ? s.user_id : null;
  },

  remove(token) {
    return db.query('DELETE FROM app_sessions WHERE token_hash = $1', [hash(token)]);
  },
};

module.exports = Session;
