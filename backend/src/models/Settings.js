'use strict';

const db = require('../database/connection');

/** Admin ilovadan o'zgartiradigan sozlamalar (kalit → matn). Hozircha: to'lov rekvizitlari */
const Settings = {
  async getMany(keys) {
    const rows = await db.many('SELECT key, value FROM app_settings WHERE key = ANY($1::text[])', [keys]);
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },

  async setMany(values, userId) {
    const keys = Object.keys(values);
    if (!keys.length) return;
    await db.query(
      `INSERT INTO app_settings (key, value, updated_by)
       SELECT k, v, $3 FROM unnest($1::text[], $2::text[]) AS x(k, v)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [keys, keys.map((k) => values[k]), userId]
    );
  },
};

module.exports = Settings;
