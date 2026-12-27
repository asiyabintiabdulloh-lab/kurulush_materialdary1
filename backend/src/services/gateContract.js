'use strict';

/** Darvoza zakazi: forma qiymatlarini tekshirish va shartnomaning o'zgarmas nusxasini (snapshot) tuzish */

const config = require('../config/default');
const v = require('../utils/validate');
const { badRequest } = require('../utils/http');
const { formatDate } = require('../utils/time');
const { round2 } = require('../utils/quantity');

const STRINGS = { uz: require('../i18n/gate/uz.json'), ru: require('../i18n/gate/ru.json'), ky: require('../i18n/gate/ky.json') };
const LANGS = Object.keys(STRINGS);
const CURRENCIES = ['KGS', 'UZS', 'USD', 'RUB'];
const SIDES = ['none', 'left', 'middle', 'right'];
const NOTE_MAX = 2000;

const fill = (s, params) => s.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined && params[k] !== null ? params[k] : ''));

/** 54000 -> "54 000 som"; 1250.5 -> "1 250,5 USD" */
function money(n, currency, lang) {
  const [int, frac] = String(round2(n)).split('.');
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${frac ? `,${frac}` : ''} ${STRINGS[lang].currency[currency]}`;
}

/** 220 -> "2,20"; 235.5 -> "2,355" (sm → metr) */
const meters = (cm) => (cm / 100).toFixed(3).replace(/0$/, '').replace('.', ',');

/** Forma → data. Qoralama to'liq bo'lmasligi mumkin; to'liqlik assertComplete da tekshiriladi */
function normalize(b) {
  const opt = (field, max) => v.str(b[field], field, { optional: true, max });
  // O'lcham bazada sm da (eski shartnomalar bilan bir xil), ekranda va PDF da metrda
  const cm = (field) => {
    const n = v.num(b[field], field, { optional: true });
    if (n !== null && (n < 1 || n > 5000)) throw badRequest('gate_size', { field });
    return n;
  };
  const wicket_side = v.oneOf(b.wicket_side || 'none', 'wicket_side', SIDES);
  const data = {
    lang: v.oneOf(b.lang || 'uz', 'lang', LANGS),
    customer_name: v.str(b.customer_name, 'customer_name', { max: 160 }),
    whatsapp: v.intlPhone(b.whatsapp, 'whatsapp', { optional: true }),
    phone: v.intlPhone(b.phone, 'phone', { optional: true }),
    address: opt('address', 300),
    drawing_id: b.drawing_id ? v.id(b.drawing_id, 'drawing_id') : null,
    gate_type: opt('gate_type', 80),
    height_cm: cm('height_cm'),
    width_cm: cm('width_cm'),
    wicket_side,
    wicket_width_cm: wicket_side === 'none' ? null : cm('wicket_width_cm'),
    color: opt('color', 80),
    color_hex: /^#[0-9a-f]{6}$/i.test(b.color_hex || '') ? b.color_hex : null,
    note: opt('note', NOTE_MAX),
    price: v.num(b.price, 'price', { optional: true, min: 1, max: 1e11 }),
    deposit: v.num(b.deposit, 'deposit', { optional: true, min: 0, max: 1e11 }) || 0,
    currency: v.oneOf(b.currency || 'KGS', 'currency', CURRENCIES),
    accepted_date: v.date(b.accepted_date, 'accepted_date', { optional: true }),
    ready_date: v.date(b.ready_date, 'ready_date', { optional: true }),
    master_name: opt('master_name', 160),
    master_phone: v.intlPhone(b.master_phone, 'master_phone', { optional: true }),
    receiver_name: opt('receiver_name', 160),
    receiver_phone: v.intlPhone(b.receiver_phone, 'receiver_phone', { optional: true }),
    receiver_relation: opt('receiver_relation', 80),
  };
  if (data.price && data.deposit > data.price) throw badRequest('gate_deposit');
  if (data.accepted_date && data.ready_date && data.ready_date < data.accepted_date) throw badRequest('gate_dates');
  return data;
}

const REQUIRED = [
  'whatsapp', 'gate_type', 'height_cm', 'width_cm', 'price', 'accepted_date', 'ready_date', 'master_name', 'master_phone', 'receiver_name',
];

/** Mijozga ketadigan shartnomada bo'sh joy qolmasin */
function assertComplete(data) {
  for (const field of REQUIRED) if (!data[field]) throw badRequest('v_required', { field });
}

/** JSONB kalitlar tartibini saqlamaydi, shuning uchun qiymatma-qiymat solishtiramiz */
const sameData = (a, b) => Object.keys({ ...a, ...b }).every((k) => (a[k] ?? null) === (b[k] ?? null));

/** Shartnoma nusxasi. SHA-256 shu obyektning JSON matnidan olinadi */
function buildSnapshot({ order, data, versionNo, drawingSha256 }) {
  const rest = round2((data.price || 0) - data.deposit);
  const sum = (n) => money(n, data.currency, data.lang);
  return {
    format: 'gate-contract/1',
    order_id: order.id,
    version_no: versionNo,
    created_at: new Date(order.created_at).toISOString(),
    shop: { name: config.shop.name, phone: config.shop.phone },
    ...data,
    rest,
    drawing_sha256: drawingSha256 || null,
    clauses: STRINGS[data.lang].clauses.map((c) =>
      fill(c, {
        price: sum(data.price || 0),
        deposit: sum(data.deposit),
        rest: sum(rest),
        ready_date: formatDate(data.ready_date),
        receiver: data.receiver_name,
      })
    ),
  };
}

const whatsappUrl = (data, link) =>
  `https://wa.me/${data.whatsapp}?text=${encodeURIComponent(fill(STRINGS[data.lang].whatsapp, { name: data.customer_name, link }))}`;

module.exports = { STRINGS, normalize, assertComplete, sameData, buildSnapshot, whatsappUrl, money, meters, fill };
