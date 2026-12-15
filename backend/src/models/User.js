'use strict';

const db = require('../database/connection');

const { normalizeLang } = require('../i18n');

const PUBLIC_FIELDS = `id, telegram_id, first_name, last_name, username, phone, photo_url, role,
  lang, language_code, is_active, onboarded, last_seen_at, created_at`;

const User = {
  /**
   * Telegram foydalanuvchisini yaratadi yoki yangilaydi.
   * ADMIN_TELEGRAM_IDS ro'yxatidagi ID lar har doim admin bo'ladi.
   */
  async upsertFromTelegram(tg, adminIds = []) {
    const isAdmin = adminIds.includes(String(tg.id));
    return db.one(
      `INSERT INTO users (telegram_id, first_name, last_name, username, language_code, photo_url, role, lang)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $9)
       ON CONFLICT (telegram_id) DO UPDATE SET
         first_name    = EXCLUDED.first_name,
         last_name     = EXCLUDED.last_name,
         username      = EXCLUDED.username,
         language_code = EXCLUDED.language_code,
         photo_url     = COALESCE(EXCLUDED.photo_url, users.photo_url),
         role          = CASE WHEN $8 THEN 'admin'::user_role ELSE users.role END,
         last_seen_at  = NOW()
       RETURNING ${PUBLIC_FIELDS}`,
      [
        tg.id,
        tg.first_name || null,
        tg.last_name || null,
        tg.username || null,
        tg.language_code || null,
        tg.photo_url || null,
        isAdmin ? 'admin' : 'client',
        isAdmin,
        // Birinchi kirishda Telegram tilidan (ru/ky/uz); keyin foydalanuvchi o'zi tanlaydi
        normalizeLang(tg.language_code),
      ]
    );
  },

  findById(id) {
    return db.one(`SELECT ${PUBLIC_FIELDS} FROM users WHERE id = $1`, [id]);
  },

  findByTelegramId(telegramId) {
    return db.one(`SELECT ${PUBLIC_FIELDS} FROM users WHERE telegram_id = $1`, [telegramId]);
  },

  list({ role, search, limit = 100, offset = 0 } = {}) {
    const where = [];
    const params = [];
    if (role) {
      params.push(role);
      where.push(`role = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      where.push(`(first_name ILIKE ${p} OR last_name ILIKE ${p} OR username ILIKE ${p} OR phone ILIKE ${p} OR telegram_id::text ILIKE ${p})`);
    }
    params.push(limit, offset);
    return db.many(
      `SELECT ${PUBLIC_FIELDS} FROM users
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'staff' THEN 1 ELSE 2 END, last_seen_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
  },

  listByRoles(roles) {
    return db.many(`SELECT ${PUBLIC_FIELDS} FROM users WHERE role = ANY($1::user_role[]) AND is_active`, [roles]);
  },

  setRole(id, role) {
    return db.one(`UPDATE users SET role = $2 WHERE id = $1 RETURNING ${PUBLIC_FIELDS}`, [id, role]);
  },

  setActive(id, isActive) {
    return db.one(`UPDATE users SET is_active = $2 WHERE id = $1 RETURNING ${PUBLIC_FIELDS}`, [id, isActive]);
  },

  updateProfile(id, { phone, lang }) {
    return db.one(
      `UPDATE users SET phone = COALESCE($2, phone), lang = COALESCE($3, lang) WHERE id = $1 RETURNING ${PUBLIC_FIELDS}`,
      [id, phone || null, lang || null]
    );
  },

  markOnboarded(id) {
    return db.one(`UPDATE users SET onboarded = TRUE WHERE id = $1 RETURNING ${PUBLIC_FIELDS}`, [id]);
  },
};

module.exports = User;
