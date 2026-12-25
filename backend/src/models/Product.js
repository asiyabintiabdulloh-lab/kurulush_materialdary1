'use strict';

const db = require('../database/connection');
const { localizeRow, LANGS } = require('../i18n');

const CATEGORIES = ['gates', 'pergolas', 'stoves', 'swings', 'ornaments', 'materials'];

const EDITABLE = [
  'category',
  'name',
  'description',
  'price',
  'unit',
  'image_url',
  'gallery',
  'video_url',
  'metal_thickness_mm',
  'profile_size',
  'paint_type',
  'dimensions',
  'cut_mode',
  'piece_length_m',
  'piece_width_m',
  'customizable',
  'is_active',
  'sort_order',
];

// Tarjima qilinadigan maydonlar (jadval bo'yicha)
const TR = {
  products: ['name', 'description', 'paint_type'],
  patterns_colors: ['name'],
  order_bumps: ['name', 'description'],
  stories: ['title', 'caption'],
};

/**
 * Tarjimalarni birlashtiradi. input: {ru:{name:..}, ky:{..}, uz:{..}} (qisman bo'lishi mumkin).
 * Bo'sh qiymat shu tildagi tarjimani o'chiradi (zaxira — rus tili).
 */
function mergeI18n(current, input, fields) {
  const next = { ...(current || {}) };
  for (const lang of LANGS) {
    const src = input && input[lang];
    if (!src || typeof src !== 'object') continue;
    const cur = { ...(next[lang] || {}) };
    for (const f of fields) {
      if (src[f] === undefined) continue;
      const val = src[f] === null ? '' : String(src[f]).trim();
      if (val) cur[f] = val;
      else delete cur[f];
    }
    next[lang] = cur;
  }
  return next;
}

/**
 * Yozish uchun tayyorlash: oddiy maydonlar (name, description...) joriy tilga tegishli deb
 * hisoblanib i18n[lang] ga yoziladi; data.i18n orqali bir vaqtda uchala til ham berilishi mumkin.
 * Asosiy ustunlar doim rus tilidagi qiymatni saqlaydi; rus tarjimasi yo'q bo'lsa — birinchi
 * mavjud tarjima zaxira sifatida qo'yiladi.
 */
function prepareTranslated(existing, data, lang, fields) {
  const plain = {};
  for (const f of fields) if (data[f] !== undefined) plain[f] = data[f];
  const input = { ...(data.i18n || {}) };
  if (Object.keys(plain).length) input[lang] = { ...(input[lang] || {}), ...plain };

  const i18n = mergeI18n(existing ? existing.i18n : {}, input, fields);
  const base = {};
  for (const f of fields) {
    const ru = i18n.ru && i18n.ru[f];
    if (ru) base[f] = ru;
    else if (!existing || !existing[f]) {
      const any = LANGS.map((l) => i18n[l] && i18n[l][f]).find(Boolean);
      if (any) base[f] = any;
    }
  }
  return { i18n, base };
}

const loc = (table, lang) => (row) => localizeRow(row, lang, TR[table]);

const Product = {
  CATEGORIES,
  EDITABLE,
  TR,

  async list({ category, search, includeInactive = false, lang } = {}) {
    const where = [];
    const params = [];
    if (!includeInactive) where.push('is_active');
    if (category) {
      params.push(category);
      where.push(`category = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      where.push(`(name ILIKE ${p} OR description ILIKE ${p} OR i18n::text ILIKE ${p})`);
    }
    const rows = await db.many(
      `SELECT * FROM products ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY array_position($${params.length + 1}::product_category[], category), sort_order, id`,
      [...params, CATEGORIES]
    );
    return rows.map(loc('products', lang));
  },

  async findById(id, lang) {
    const row = await db.one('SELECT * FROM products WHERE id = $1', [id]);
    return loc('products', lang)(row);
  },

  async findManyByIds(ids, client = db, lang) {
    const { rows } = await client.query('SELECT * FROM products WHERE id = ANY($1::int[]) AND is_active', [ids]);
    return rows.map(loc('products', lang));
  },

  async create(data, lang) {
    const { i18n, base } = prepareTranslated(null, data, lang, TR.products);
    const merged = { ...data, ...base };
    const cols = EDITABLE.filter((k) => merged[k] !== undefined);
    const values = cols.map((k) => merged[k]);
    cols.push('i18n');
    values.push(JSON.stringify(i18n));
    const row = await db.one(
      `INSERT INTO products (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
      values
    );
    return loc('products', lang)(row);
  },

  async update(id, data, lang) {
    const existing = await db.one('SELECT * FROM products WHERE id = $1', [id]);
    if (!existing) return null;
    const merged = { ...data };
    let i18n = null;
    if (data.i18n || TR.products.some((f) => data[f] !== undefined)) {
      const prep = prepareTranslated(existing, data, lang, TR.products);
      i18n = prep.i18n;
      for (const f of TR.products) {
        // Asosiy (rus) ustun faqat rus qiymati o'zgarganda yangilanadi
        if (prep.base[f] !== undefined) merged[f] = prep.base[f];
        else delete merged[f];
      }
    }
    const cols = EDITABLE.filter((k) => merged[k] !== undefined);
    const values = cols.map((k) => merged[k]);
    if (i18n) {
      cols.push('i18n');
      values.push(JSON.stringify(i18n));
    }
    if (!cols.length) return loc('products', lang)(existing);
    const sets = cols.map((k, i) => `${k} = $${i + 2}`);
    const row = await db.one(`UPDATE products SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
    return loc('products', lang)(row);
  },

  async updatePrice(id, price, lang) {
    const row = await db.one('UPDATE products SET price = $2 WHERE id = $1 RETURNING *', [id, price]);
    return loc('products', lang)(row);
  },

  /** Yumshoq o'chirish — eski buyurtmalardagi bog'lanish saqlanadi */
  deactivate(id) {
    return db.one('UPDATE products SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  },

  // ---------------- Ranglar va naqshlar ----------------
  async listOptions({ includeInactive = false, lang } = {}) {
    const rows = await db.many(
      `SELECT * FROM patterns_colors ${includeInactive ? '' : 'WHERE is_active'} ORDER BY kind, sort_order, id`
    );
    return rows.map(loc('patterns_colors', lang));
  },

  async findOptionsByIds(ids, client = db, lang) {
    const { rows } = await client.query('SELECT * FROM patterns_colors WHERE id = ANY($1::int[]) AND is_active', [ids]);
    return rows.map(loc('patterns_colors', lang));
  },

  async createOption(data, lang) {
    const { i18n, base } = prepareTranslated(null, data, lang, TR.patterns_colors);
    const row = await db.one(
      `INSERT INTO patterns_colors (kind, name, ral_code, hex, image_url, price_delta, sort_order, i18n)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        data.kind,
        base.name || data.name,
        data.ral_code || null,
        data.hex || null,
        data.image_url || null,
        data.price_delta || 0,
        data.sort_order || 0,
        JSON.stringify(i18n),
      ]
    );
    return loc('patterns_colors', lang)(row);
  },

  updateOption(id, data, lang) {
    return this._updateSimple('patterns_colors', id, data, lang, ['ral_code', 'hex', 'image_url', 'price_delta', 'is_active', 'sort_order']);
  },

  // ---------------- Order bump (kassa oldi takliflar) ----------------
  async listBumps({ includeInactive = false, lang } = {}) {
    const rows = await db.many(`SELECT * FROM order_bumps ${includeInactive ? '' : 'WHERE is_active'} ORDER BY sort_order, id`);
    return rows.map(loc('order_bumps', lang));
  },

  async findBumpsByIds(ids, client = db, lang) {
    const { rows } = await client.query('SELECT * FROM order_bumps WHERE id = ANY($1::int[]) AND is_active', [ids]);
    return rows.map(loc('order_bumps', lang));
  },

  async createBump(data, lang) {
    const { i18n, base } = prepareTranslated(null, data, lang, TR.order_bumps);
    const row = await db.one(
      'INSERT INTO order_bumps (name, description, price, sort_order, i18n) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [base.name || data.name, base.description || data.description || null, data.price, data.sort_order || 0, JSON.stringify(i18n)]
    );
    return loc('order_bumps', lang)(row);
  },

  updateBump(id, data, lang) {
    return this._updateSimple('order_bumps', id, data, lang, ['price', 'is_active', 'sort_order']);
  },

  // ---------------- Stories ----------------
  async listStories({ lang } = {}) {
    const rows = await db.many('SELECT * FROM stories WHERE is_active ORDER BY sort_order, id');
    return rows.map(loc('stories', lang));
  },

  async createStory(data, lang) {
    const { i18n, base } = prepareTranslated(null, data, lang, TR.stories);
    const row = await db.one(
      `INSERT INTO stories (title, caption, media_url, media_type, accent, sort_order, i18n)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        base.title || data.title,
        base.caption || data.caption || null,
        data.media_url || null,
        data.media_type || 'image',
        data.accent || '#8E8E93',
        data.sort_order || 0,
        JSON.stringify(i18n),
      ]
    );
    return loc('stories', lang)(row);
  },

  updateStory(id, data, lang) {
    return this._updateSimple('stories', id, data, lang, ['media_url', 'media_type', 'accent', 'sort_order', 'is_active']);
  },

  deleteStory(id) {
    return db.one('UPDATE stories SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  },

  /** Tarjima maydonlari + oddiy ustunlarni yangilash (rang/naqsh, bump, story uchun umumiy) */
  async _updateSimple(table, id, data, lang, plainCols) {
    const existing = await db.one(`SELECT * FROM ${table} WHERE id = $1`, [id]);
    if (!existing) return null;
    const fields = TR[table];
    const sets = [];
    const values = [];
    const push = (col, val) => {
      values.push(val);
      sets.push(`${col} = $${values.length + 1}`);
    };
    if (data.i18n || fields.some((f) => data[f] !== undefined)) {
      const { i18n, base } = prepareTranslated(existing, data, lang, fields);
      push('i18n', JSON.stringify(i18n));
      for (const f of fields) if (base[f] !== undefined) push(f, base[f]);
    }
    for (const c of plainCols) if (data[c] !== undefined) push(c, data[c]);
    const row = sets.length
      ? await db.one(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values])
      : existing;
    return loc(table, lang)(row);
  },
};

module.exports = Product;
