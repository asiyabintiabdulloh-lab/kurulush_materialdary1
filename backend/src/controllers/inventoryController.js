'use strict';

const Inventory = require('../models/Inventory');
const v = require('../utils/validate');
const { notFound } = require('../utils/http');
const { notifyLowStock } = require('../services/notifier');
const { UNITS } = require('./catalogController');

function parseItem(body, partial) {
  const o = { optional: partial };
  const data = {
    sku: v.str(body.sku, 'sku', { optional: true, max: 48 }),
    name: v.str(body.name, 'name', { ...o, max: 160 }),
    category: v.str(body.category, 'category', { optional: true, max: 64 }),
    unit: v.oneOf(body.unit, 'unit', UNITS, { optional: true }),
    min_quantity: v.num(body.min_quantity, 'min_quantity', { optional: true, min: 0, max: 1e9 }),
    cost_price: v.num(body.cost_price, 'cost_price', { optional: true, min: 0, max: 1e12 }),
    sale_price: v.num(body.sale_price, 'sale_price', { optional: true, min: 0, max: 1e12 }),
  };
  if (partial) {
    for (const k of Object.keys(data)) if (body[k] === undefined) data[k] = undefined;
  }
  return data;
}

/** GET /api/inventory?q=&category=&low=1 */
async function list(req, res) {
  const [items, summary] = await Promise.all([
    Inventory.list({
      search: v.str(req.query.q, 'q', { optional: true, max: 100 }),
      category: v.str(req.query.category, 'category', { optional: true, max: 64 }),
      lowOnly: req.query.low === '1',
    }),
    Inventory.summary(),
  ]);
  res.json({ items, summary });
}

async function lowStock(_req, res) {
  res.json({ items: await Inventory.lowStock() });
}

async function create(req, res) {
  const data = parseItem(req.body, false);
  data.quantity = v.num(req.body.quantity, 'quantity', { optional: true, min: 0, max: 1e9 }) || 0;
  const item = await Inventory.create(data, req.user.id);
  res.status(201).json({ item });
}

async function update(req, res) {
  const item = await Inventory.update(v.id(req.params.id), parseItem(req.body, true));
  if (!item) throw notFound('stock_not_found');
  res.json({ item });
}

/** POST /api/inventory/:id/move — kirim / chiqim / inventarizatsiya */
async function move(req, res) {
  const type = v.oneOf(req.body.type, 'type', ['in', 'out', 'adjust']);
  const result = await Inventory.move(
    v.id(req.params.id),
    {
      type,
      quantity: v.num(req.body.quantity, 'quantity', { min: type === 'adjust' ? 0 : 0.001, max: 1e9 }),
      unit_price: v.num(req.body.unit_price, 'unit_price', { optional: true, min: 0, max: 1e12 }),
      note: v.str(req.body.note, 'note', { optional: true, max: 300 }),
      sell: v.bool(req.body.sell),
      record_expense: v.bool(req.body.record_expense),
    },
    req.user.id
  );
  if (result.item.is_low && type !== 'in') notifyLowStock(result.item);
  res.json(result);
}

async function movements(req, res) {
  res.json({ movements: await Inventory.movements(v.id(req.params.id)) });
}

async function remove(req, res) {
  const item = await Inventory.deactivate(v.id(req.params.id));
  if (!item) throw notFound('stock_not_found');
  res.json({ ok: true });
}

module.exports = { list, lowStock, create, update, move, movements, remove };
