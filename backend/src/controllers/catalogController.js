'use strict';

const Product = require('../models/Product');
const v = require('../utils/validate');
const { notFound, badRequest } = require('../utils/http');
const { LANGS } = require('../i18n');
const { CUT_MODES } = require('../utils/quantity');

const isStaff = (req) => req.user && (req.user.role === 'admin' || req.user.role === 'staff');

const UNITS = ['pcs', 'set', 'm', 'm2', 'kg', 't', 'l', 'box', 'can', 'bucket', 'pack'];

/** Rasm havolasi: ilovaga yuklangan (/api/media/12) yoki to'liq https:// manzil */
function mediaUrl(value, field) {
  const s = v.str(value, field, { optional: true, max: 2000 });
  if (s === null) return null;
  if (!/^\/api\/media\/\d+$/.test(s) && !/^https:\/\/\S+$/i.test(s)) throw badRequest('v_one_of', { field });
  return s;
}

/** {ru:{name,description}, ky:{...}, uz:{...}} — faqat ruxsat etilgan til va maydonlar */
function parseI18n(raw, fields, maxLen = 4000) {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = {};
  for (const lang of LANGS) {
    if (!raw[lang] || typeof raw[lang] !== 'object') continue;
    out[lang] = {};
    for (const f of fields) {
      if (raw[lang][f] === undefined) continue;
      out[lang][f] = raw[lang][f] === null ? '' : v.str(raw[lang][f], f, { optional: true, max: f === 'description' || f === 'caption' ? maxLen : 160 }) || '';
    }
  }
  return out;
}

/** Kesib sotish sozlamasi: uchala maydon doim birga yoziladi (cut_mode yuborilmasa — o'zgarmaydi) */
function parseCut(body) {
  if (body.cut_mode === undefined) return {};
  const cut_mode = v.oneOf(body.cut_mode, 'cut_mode', CUT_MODES, { optional: true });
  const dim = { min: 0.1, max: 100 };
  return {
    cut_mode,
    piece_length_m: cut_mode ? v.num(body.piece_length_m, 'piece_length_m', dim) : null,
    piece_width_m: cut_mode === 'sheet' ? v.num(body.piece_width_m, 'piece_width_m', dim) : null,
  };
}

function parseProduct(body, { partial = false } = {}) {
  const o = { optional: partial };
  const hasI18nName = body.i18n && Object.values(body.i18n).some((x) => x && x.name);
  const out = {
    category: v.oneOf(body.category, 'category', Product.CATEGORIES, o),
    name: v.str(body.name, 'name', { optional: partial || hasI18nName, max: 160 }),
    description: v.str(body.description, 'description', { optional: true, max: 4000 }),
    paint_type: v.str(body.paint_type, 'paint_type', { optional: true, max: 96 }),
    price: v.num(body.price, 'price', { ...o, min: 0, max: 1e12 }),
    unit: v.oneOf(body.unit, 'unit', UNITS, { optional: true }),
    image_url: mediaUrl(body.image_url, 'image_url'),
    gallery: Array.isArray(body.gallery) ? body.gallery.slice(0, 12).map((g) => mediaUrl(g, 'gallery')).filter(Boolean) : undefined,
    video_url: v.str(body.video_url, 'video_url', { optional: true, max: 2000 }),
    metal_thickness_mm: v.num(body.metal_thickness_mm, 'metal_thickness_mm', { optional: true, min: 0, max: 100 }),
    profile_size: v.str(body.profile_size, 'profile_size', { optional: true, max: 64 }),
    dimensions: v.str(body.dimensions, 'dimensions', { optional: true, max: 96 }),
    ...parseCut(body),
    customizable: body.customizable === undefined ? undefined : v.bool(body.customizable),
    is_active: body.is_active === undefined ? undefined : v.bool(body.is_active),
    sort_order: v.num(body.sort_order, 'sort_order', { optional: true, integer: true }),
    i18n: parseI18n(body.i18n, Product.TR.products),
  };
  // PATCH da yuborilmagan maydonlar o'zgarmaydi; ixtiyoriy matn maydonlarini tozalash uchun "" yuborish mumkin
  for (const k of Object.keys(out)) {
    if (out[k] === null && body[k] === undefined && !(body.cut_mode !== undefined && k.startsWith('piece_'))) out[k] = undefined;
  }
  return out;
}

/** GET /api/catalog — mahsulotlar + ranglar/naqshlar + order bump + stories (bitta so'rovda) */
async function getCatalog(req, res) {
  const includeInactive = isStaff(req) && req.query.all === '1';
  const lang = req.lang;
  const [products, options, bumps, stories] = await Promise.all([
    Product.list({ includeInactive, lang }),
    Product.listOptions({ includeInactive, lang }),
    Product.listBumps({ includeInactive, lang }),
    Product.listStories({ lang }),
  ]);
  res.json({
    products,
    colors: options.filter((o) => o.kind === 'color'),
    patterns: options.filter((o) => o.kind === 'pattern'),
    bumps,
    stories,
  });
}

async function listProducts(req, res) {
  const category = v.oneOf(req.query.category, 'category', Product.CATEGORIES, { optional: true });
  const search = v.str(req.query.q, 'q', { optional: true, max: 100 });
  res.json({
    products: await Product.list({ category, search, includeInactive: isStaff(req) && req.query.all === '1', lang: req.lang }),
  });
}

async function getProduct(req, res) {
  const product = await Product.findById(v.id(req.params.id), req.lang);
  if (!product || (!product.is_active && !isStaff(req))) throw notFound('product_not_found');
  res.json({ product });
}

async function createProduct(req, res) {
  const product = await Product.create(parseProduct(req.body), req.lang);
  res.status(201).json({ product });
}

async function updateProduct(req, res) {
  const product = await Product.update(v.id(req.params.id), parseProduct(req.body, { partial: true }), req.lang);
  if (!product) throw notFound('product_not_found');
  res.json({ product });
}

/** PATCH /api/products/:id/price — admin katalogning o'zida narxni tezkor o'zgartiradi */
async function updatePrice(req, res) {
  const price = v.num(req.body.price, 'price', { min: 0, max: 1e12 });
  const product = await Product.updatePrice(v.id(req.params.id), price, req.lang);
  if (!product) throw notFound('product_not_found');
  res.json({ product });
}

async function deleteProduct(req, res) {
  const product = await Product.deactivate(v.id(req.params.id));
  if (!product) throw notFound('product_not_found');
  res.json({ ok: true });
}

// ---------------- Ranglar va naqshlar ----------------
async function createOption(req, res) {
  const b = req.body;
  const i18n = parseI18n(b.i18n, ['name']);
  const option = await Product.createOption(
    {
      kind: v.oneOf(b.kind, 'kind', ['color', 'pattern']),
      name: v.str(b.name, 'name', { optional: Boolean(i18n), max: 96 }) || undefined,
      i18n,
      ral_code: v.str(b.ral_code, 'ral_code', { optional: true, max: 16 }),
      hex: b.hex ? v.str(b.hex, 'hex', { max: 9 }) : null,
      image_url: mediaUrl(b.image_url, 'image_url'),
      price_delta: v.num(b.price_delta, 'price_delta', { optional: true, min: 0, max: 1e12 }) || 0,
      sort_order: v.num(b.sort_order, 'sort_order', { optional: true, integer: true }) || 0,
    },
    req.lang
  );
  res.status(201).json({ option });
}

async function updateOption(req, res) {
  const b = req.body;
  const option = await Product.updateOption(
    v.id(req.params.id),
    {
      name: b.name === undefined ? undefined : v.str(b.name, 'name', { max: 96 }),
      i18n: parseI18n(b.i18n, ['name']),
      ral_code: b.ral_code === undefined ? undefined : v.str(b.ral_code, 'ral_code', { optional: true, max: 16 }),
      hex: b.hex === undefined ? undefined : v.str(b.hex, 'hex', { optional: true, max: 9 }),
      image_url: b.image_url === undefined ? undefined : mediaUrl(b.image_url, 'image_url'),
      price_delta: b.price_delta === undefined ? undefined : v.num(b.price_delta, 'price_delta', { min: 0, max: 1e12 }),
      is_active: b.is_active === undefined ? undefined : v.bool(b.is_active),
      sort_order: b.sort_order === undefined ? undefined : v.num(b.sort_order, 'sort_order', { integer: true }),
    },
    req.lang
  );
  if (!option) throw notFound();
  res.json({ option });
}

// ---------------- Order bump ----------------
async function createBump(req, res) {
  const i18n = parseI18n(req.body.i18n, ['name', 'description'], 1000);
  const bump = await Product.createBump(
    {
      name: v.str(req.body.name, 'name', { optional: Boolean(i18n), max: 160 }) || undefined,
      description: v.str(req.body.description, 'description', { optional: true, max: 1000 }) || undefined,
      i18n,
      price: v.num(req.body.price, 'price', { min: 0, max: 1e12 }),
      sort_order: v.num(req.body.sort_order, 'sort_order', { optional: true, integer: true }) || 0,
    },
    req.lang
  );
  res.status(201).json({ bump });
}

async function updateBump(req, res) {
  const b = req.body;
  const bump = await Product.updateBump(
    v.id(req.params.id),
    {
      name: b.name === undefined ? undefined : v.str(b.name, 'name', { max: 160 }),
      description: b.description === undefined ? undefined : v.str(b.description, 'description', { optional: true, max: 1000 }) || '',
      i18n: parseI18n(b.i18n, ['name', 'description'], 1000),
      price: b.price === undefined ? undefined : v.num(b.price, 'price', { min: 0, max: 1e12 }),
      is_active: b.is_active === undefined ? undefined : v.bool(b.is_active),
      sort_order: b.sort_order === undefined ? undefined : v.num(b.sort_order, 'sort_order', { integer: true }),
    },
    req.lang
  );
  if (!bump) throw notFound();
  res.json({ bump });
}

// ---------------- Stories ----------------
async function createStory(req, res) {
  const i18n = parseI18n(req.body.i18n, ['title', 'caption'], 1000);
  const story = await Product.createStory(
    {
      title: v.str(req.body.title, 'title', { optional: Boolean(i18n), max: 96 }) || undefined,
      caption: v.str(req.body.caption, 'caption', { optional: true, max: 1000 }) || undefined,
      i18n,
      media_url: mediaUrl(req.body.media_url, 'media_url'),
      media_type: v.oneOf(req.body.media_type || 'image', 'media_type', ['image', 'video']),
      accent: v.str(req.body.accent || '#8E8E93', 'accent', { max: 9 }),
      sort_order: v.num(req.body.sort_order, 'sort_order', { optional: true, integer: true }) || 0,
    },
    req.lang
  );
  res.status(201).json({ story });
}

async function updateStory(req, res) {
  const b = req.body;
  const story = await Product.updateStory(
    v.id(req.params.id),
    {
      title: b.title === undefined ? undefined : v.str(b.title, 'title', { max: 96 }),
      caption: b.caption === undefined ? undefined : v.str(b.caption, 'caption', { optional: true, max: 1000 }) || '',
      i18n: parseI18n(b.i18n, ['title', 'caption'], 1000),
      media_url: b.media_url === undefined ? undefined : mediaUrl(b.media_url, 'media_url'),
      accent: b.accent === undefined ? undefined : v.str(b.accent, 'accent', { max: 9 }),
      sort_order: b.sort_order === undefined ? undefined : v.num(b.sort_order, 'sort_order', { integer: true }),
    },
    req.lang
  );
  if (!story) throw notFound();
  res.json({ story });
}

async function deleteStory(req, res) {
  const story = await Product.deleteStory(v.id(req.params.id));
  if (!story) throw notFound();
  res.json({ ok: true });
}

module.exports = {
  UNITS,
  getCatalog,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  updatePrice,
  deleteProduct,
  createOption,
  updateOption,
  createBump,
  updateBump,
  createStory,
  updateStory,
  deleteStory,
};
