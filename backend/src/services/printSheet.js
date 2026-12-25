'use strict';

/**
 * Buyurtma varag'i — A4 formatda pechat uchun HTML.
 * Ustaxona uchun: har bir mahsulotning rasmi, o'lchami, profil/metall qalinligi,
 * bo'yoq turi, rang (namunasi + RAL) va naqsh rasmlari.
 *
 * Varaq Telegram ichida emas, tashqi brauzerda ochiladi (Telegram WebView pechat qilolmaydi),
 * shuning uchun kirish — imzolangan vaqtinchalik havola: /api/print/orders/:id?t=<token>
 */

const crypto = require('crypto');
const db = require('../database/connection');
const config = require('../config/default');
const { t, unitLabel, normalizeLang, LANGS, DEFAULT_LANG } = require('../i18n');
const { formatMoney } = require('../utils/time');
const { cutLabel, fmt } = require('../utils/quantity');

const TOKEN_TTL_SEC = 14 * 86400; // havola 14 kun amal qiladi

const secret = () => process.env.PRINT_SECRET || config.telegram.botToken || 'dev-print-secret';

function sign(orderId, exp) {
  return crypto.createHmac('sha256', secret()).update(`order-print:${orderId}:${exp}`).digest('base64url').slice(0, 32);
}

/** Imzolangan token: "<exp>.<sig>" */
function createToken(orderId, ttlSec = TOKEN_TTL_SEC) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  return `${exp}.${sign(orderId, exp)}`;
}

function verifyToken(orderId, token) {
  const m = /^(\d{9,11})\.([A-Za-z0-9_-]{32})$/.exec(String(token || ''));
  if (!m) return false;
  const exp = Number(m[1]);
  if (exp < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(orderId, exp));
  const got = Buffer.from(m[2]);
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}

/** Nisbiy yo'l: "/api/print/orders/12?t=..." */
function printPath(orderId, lang) {
  const q = new URLSearchParams({ t: createToken(orderId) });
  if (lang) q.set('lang', lang);
  return `/api/print/orders/${orderId}?${q}`;
}

/** Bot xabaridagi tugma uchun to'liq manzil (faqat https — Telegram localhost'ni qabul qilmaydi) */
function printUrl(orderId, lang) {
  const base = (process.env.PUBLIC_API_URL || config.telegram.webhookDomain || '').replace(/\/+$/, '').replace(/\/api$/, '');
  if (!/^https:\/\//.test(base)) return null;
  return `${base}${printPath(orderId, lang)}`;
}

// ---------------------------------------------------------------------
// Matnlar (faqat shu varaq uchun)
// ---------------------------------------------------------------------
const S = {
  doc_title: { ru: 'Заказ-наряд №{id}', ky: '№{id} буйрутма-наряд', uz: '№{id} буюртма-наряд' },
  created: { ru: 'Оформлен', ky: 'Берилген', uz: 'Расмийлаштирилган' },
  status: { ru: 'Статус', ky: 'Абалы', uz: 'Ҳолати' },
  customer: { ru: 'Клиент', ky: 'Кардар', uz: 'Мижоз' },
  phone: { ru: 'Телефон', ky: 'Телефон', uz: 'Телефон' },
  address: { ru: 'Адрес', ky: 'Дарек', uz: 'Манзил' },
  note: { ru: 'Комментарий клиента', ky: 'Кардардын эскертмеси', uz: 'Мижоз изоҳи' },
  items: { ru: 'Позиции заказа', ky: 'Буйрутманын курамы', uz: 'Буюртма таркиби' },
  dimensions: { ru: 'Размер', ky: 'Өлчөмү', uz: 'Ўлчами' },
  cut: { ru: 'Отрезать', ky: 'Кесүү', uz: 'Кесиш ўлчами' },
  profile: { ru: 'Профиль', ky: 'Профиль', uz: 'Профиль' },
  thickness: { ru: 'Толщина металла', ky: 'Металлдын калыңдыгы', uz: 'Металл қалинлиги' },
  paint: { ru: 'Покраска', ky: 'Боёк', uz: 'Бўёқ' },
  color: { ru: 'Цвет', ky: 'Түсү', uz: 'Ранги' },
  patterns: { ru: 'Узор / ковка', ky: 'Оюм / согуу', uz: 'Нақш / темир гул' },
  qty: { ru: 'Кол-во', ky: 'Саны', uz: 'Сони' },
  unit_price: { ru: 'Цена за ед.', ky: 'Бирдиктин баасы', uz: 'Дона нархи' },
  line_total: { ru: 'Сумма', ky: 'Сумма', uz: 'Сумма' },
  not_set: { ru: 'не указано', ky: 'көрсөтүлгөн эмес', uz: 'кўрсатилмаган' },
  no_photo: { ru: 'Нет фото', ky: 'Сүрөт жок', uz: 'Расм йўқ' },
  extras: { ru: 'Дополнительно', ky: 'Кошумча', uz: 'Қўшимча' },
  subtotal: { ru: 'Товары', ky: 'Товарлар', uz: 'Маҳсулотлар' },
  by_price: { ru: 'По прайсу', ky: 'Прайс боюнча', uz: 'Прайс бўйича' },
  total: { ru: 'Общая сумма', ky: 'Жалпы сумма', uz: 'Умумий сумма' },
  paid_sum: { ru: 'Задаток (оплачено)', ky: 'Закалат (төлөндү)', uz: 'Заклат (берилди)' },
  paid_all: { ru: 'Оплачено', ky: 'Төлөндү', uz: 'Тўланди' },
  deposit_wait: { ru: 'Задаток ожидается', ky: 'Закалат күтүлүүдө', uz: 'Заклат кутилмоқда' },
  rest: { ru: 'Остаток', ky: 'Калдык', uz: 'Қолдиқ (остаток)' },
  payment: { ru: 'Оплата', ky: 'Төлөм', uz: 'Тўлов' },
  pay_unpaid: { ru: 'не оплачено', ky: 'төлөнгөн жок', uz: 'тўланмаган' },
  pay_pending: { ru: 'ожидает подтверждения', ky: 'тастыктоону күтүүдө', uz: 'тасдиқ кутилмоқда' },
  pay_paid: { ru: 'оплачено', ky: 'төлөндү', uz: 'тўланган' },
  pay_debt: { ru: 'в долг до {date}', ky: '{date} чейин насыяга', uz: '{date} гача насияга' },
  master: { ru: 'Мастер', ky: 'Уста', uz: 'Уста' },
  client_sign: { ru: 'Клиент', ky: 'Кардар', uz: 'Мижоз' },
  sign_hint: { ru: 'подпись / дата', ky: 'кол тамга / күнү', uz: 'имзо / сана' },
  print_btn: { ru: 'Печать / PDF', ky: 'Басып чыгаруу / PDF', uz: 'Чоп этиш / PDF' },
  print_hint: {
    ru: 'Формат A4. В окне печати выберите принтер или «Сохранить как PDF».',
    ky: 'A4 форматы. Басып чыгаруу терезесинде принтерди же «PDF катары сактоо» тандаңыз.',
    uz: 'A4 формат. Чоп этиш ойнасида принтерни ёки «PDF сифатида сақлаш»ни танланг.',
  },
  link_invalid: {
    ru: 'Ссылка на печать недействительна или устарела. Откройте заказ в приложении и нажмите «Печать» ещё раз.',
    ky: 'Басып чыгаруу шилтемеси жараксыз же эскирген. Буйрутманы тиркемеден ачып, «Басып чыгаруу» дегенди кайра басыңыз.',
    uz: 'Чоп этиш ҳаволаси яроқсиз ёки эскирган. Буюртмани иловада очиб, «Чоп этиш»ни қайта босинг.',
  },
  cat_gates: { ru: 'Ворота', ky: 'Дарбаза', uz: 'Дарвоза' },
  cat_pergolas: { ru: 'Навесы', ky: 'Тосмолор', uz: 'Айвонлар' },
  cat_stoves: { ru: 'Печи', ky: 'Мештер', uz: 'Печлар' },
  cat_swings: { ru: 'Качели', ky: 'Селкинчектер', uz: 'Арғимчоқлар' },
  cat_ornaments: { ru: 'Ковка', ky: 'Согуу', uz: 'Темир гуллар' },
  cat_materials: { ru: 'Материалы', ky: 'Материалдар', uz: 'Материаллар' },
};

const tr = (lang, key, params) => {
  const e = S[key];
  if (!e) return key;
  return String(e[lang] || e[DEFAULT_LANG]).replace(/\{(\w+)\}/g, (_, k) => (params && params[k] !== undefined ? params[k] : ''));
};

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Faqat xavfsiz rasm manzillari: o'zimizning /api/media/.. yoki https:// */
const safeImg = (u) => (typeof u === 'string' && (/^\/api\/media\/\d+$/.test(u) || /^https:\/\/[^\s"'<>]+$/.test(u)) ? u : null);
const safeHex = (h) => (typeof h === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(h) ? h : null);

const pick = (i18n, lang, field, fallback) => {
  const v = i18n && i18n[lang] && i18n[lang][field];
  return v && String(v).trim() ? v : fallback;
};

const fmtDateTime = (d) =>
  new Intl.DateTimeFormat('ru-RU', {
    timeZone: config.timezone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(d));

const fmtDate = (d) => {
  if (!d) return '';
  const s = d instanceof Date ? d.toISOString() : String(d);
  const [y, m, day] = s.slice(0, 10).split('-');
  return `${day}.${m}.${y}`;
};

// ---------------------------------------------------------------------
// Ma'lumot
// ---------------------------------------------------------------------
async function loadOrderForPrint(orderId, lang) {
  const order = await db.one('SELECT * FROM orders WHERE id = $1', [orderId]);
  if (!order) return null;

  const { rows: items } = await db.query(
    `SELECT i.*, p.image_url, p.gallery, p.category, p.unit, p.dimensions, p.profile_size,
            p.metal_thickness_mm, p.paint_type, p.i18n AS p_i18n,
            c.hex AS color_hex, c.ral_code AS color_ral, c.image_url AS color_image
       FROM order_items i
       LEFT JOIN products p ON p.id = i.product_id
       LEFT JOIN patterns_colors c ON c.id = i.color_id
      WHERE i.order_id = $1
      ORDER BY i.id`,
    [orderId]
  );

  const patternIds = [...new Set(items.flatMap((i) => i.pattern_ids || []))];
  const { rows: patterns } = patternIds.length
    ? await db.query('SELECT id, name, image_url, i18n FROM patterns_colors WHERE id = ANY($1::int[])', [patternIds])
    : { rows: [] };
  const patternMap = new Map(patterns.map((p) => [p.id, p]));

  const { rows: bumps } = await db.query('SELECT name, price FROM order_bump_items WHERE order_id = $1 ORDER BY id', [orderId]);

  const { rows: payments } = await db.query(
    `SELECT amount, method::text, created_at FROM order_payments WHERE order_id = $1
     UNION ALL
     SELECT p.amount, NULL, p.created_at FROM debt_payments p JOIN debts d ON d.id = p.debt_id WHERE d.order_id = $1
     ORDER BY created_at`,
    [orderId]
  );

  return {
    ...order,
    bumps,
    payments,
    items: items.map((i) => ({
      ...i,
      paint_type: pick(i.p_i18n, lang, 'paint_type', i.paint_type),
      patterns: (i.pattern_ids || []).map((pid, k) => {
        const p = patternMap.get(pid);
        // Buyurtmadagi nom (mijoz tilida) saqlanadi; naqsh o'chirilgan bo'lsa ham nomi qoladi
        return { name: (i.pattern_names || [])[k] || (p && p.name) || '', image_url: p ? p.image_url : null };
      }),
    })),
  };
}

// ---------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------
function renderItem(i, idx, lang) {
  const img = safeImg(i.image_url) || safeImg((i.gallery || [])[0]);
  const ns = `<span class="muted">${esc(tr(lang, 'not_set'))}</span>`;
  const unit = unitLabel(lang, i.unit || 'pcs');
  const hex = safeHex(i.color_hex);
  const colorImg = safeImg(i.color_image);

  const cut = cutLabel(i);

  const specs = [
    ['cut', cut ? esc(cut) : null, true],
    ['dimensions', i.dimensions ? esc(i.dimensions) : ns, true],
    ['profile', i.profile_size ? esc(i.profile_size) : null],
    ['thickness', i.metal_thickness_mm ? `${esc(Number(i.metal_thickness_mm))} мм` : null],
    ['paint', i.paint_type ? esc(i.paint_type) : null],
  ].filter(([, v]) => v);

  const color = i.color_name
    ? `<div class="color">
         <span class="swatch"${hex ? ` style="background:${hex}"` : ''}>${!hex && colorImg ? `<img src="${esc(colorImg)}" alt="">` : ''}</span>
         <span><b>${esc(i.color_name)}</b>${hex ? `<br><span class="muted mono">${esc(hex.toUpperCase())}</span>` : ''}</span>
       </div>`
    : ns;

  const patterns = i.patterns.length
    ? `<div class="patterns">${i.patterns
        .map((p) => {
          const src = safeImg(p.image_url);
          return `<figure>${src ? `<img src="${esc(src)}" alt="">` : '<div class="ph small"></div>'}<figcaption>${esc(p.name)}</figcaption></figure>`;
        })
        .join('')}</div>`
    : null;

  return `
  <section class="item">
    <div class="photo">${
      img
        ? `<img src="${esc(img)}" alt="${esc(i.product_name)}">`
        : `<div class="ph"><span>${esc(i.category ? tr(lang, `cat_${i.category}`) : '')}</span><small>${esc(tr(lang, 'no_photo'))}</small></div>`
    }</div>
    <div class="body">
      <div class="item-head">
        <span class="num">${idx + 1}</span>
        <h3>${esc(i.product_name)}</h3>
        <span class="qty">× ${esc(fmt(i.quantity))} ${esc(unit)}</span>
      </div>
      <table class="specs">
        ${specs.map(([k, v, strong]) => `<tr${strong ? ' class="strong"' : ''}><th>${esc(tr(lang, k))}</th><td>${v}</td></tr>`).join('')}
        <tr class="strong"><th>${esc(tr(lang, 'color'))}</th><td>${color}</td></tr>
        ${patterns ? `<tr><th>${esc(tr(lang, 'patterns'))}</th><td>${patterns}</td></tr>` : ''}
      </table>
      <div class="money">
        <span>${esc(tr(lang, 'unit_price'))}: <b>${esc(formatMoney(i.unit_price))}</b></span>
        <span>${esc(tr(lang, 'line_total'))}: <b>${esc(formatMoney(i.line_total))}</b></span>
      </div>
    </div>
  </section>`;
}

function renderSheet(order, lang, { nonce, langLinks }) {
  const status = t(lang, `status_${order.status}`).replace(/^[^\p{L}]+/u, '');
  const payStatus =
    order.payment_status === 'debt'
      ? tr(lang, 'pay_debt', { date: fmtDate(order.debt_due_date) })
      : tr(lang, `pay_${order.payment_status}`);
  const rest = Math.round((order.total - order.paid_amount) * 100) / 100;
  const catalogSum = Math.round((order.subtotal + order.bumps_total) * 100) / 100;
  const shopPhone = config.shop.phone ? `+${String(config.shop.phone).replace(/^\+/, '')}` : '';

  return `<!DOCTYPE html>
<html lang="${lang === 'ky' ? 'ky' : lang === 'uz' ? 'uz-Cyrl' : 'ru'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(tr(lang, 'doc_title', { id: order.id }))} — ${esc(config.shop.name)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm 12mm 14mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html { background: #e9e7e3; }
  body { margin: 0; font: 10.5pt/1.4 -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #1d1d1f; }
  .page { width: 210mm; min-height: 297mm; margin: 16px auto 40px; padding: 12mm; background: #fff; box-shadow: 0 2px 16px rgba(0,0,0,.12); }
  .muted { color: #7a7a7e; font-weight: 400; }
  .mono { font-variant-numeric: tabular-nums; letter-spacing: .02em; }

  .toolbar { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: center;
    padding: 10px 14px; background: #1d1d1f; color: #fff; font-size: 13px; }
  .toolbar button { font: inherit; font-weight: 600; padding: 9px 18px; border: 0; border-radius: 10px; background: #b4703a; color: #fff; cursor: pointer; }
  .toolbar a { color: #fff; opacity: .6; text-decoration: none; padding: 4px 6px; }
  .toolbar a.on { opacity: 1; font-weight: 600; text-decoration: underline; }
  .toolbar .hint { opacity: .7; }

  header.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12mm; padding-bottom: 5mm; border-bottom: 2px solid #1d1d1f; }
  .shop { font-size: 9pt; color: #555; }
  .shop b { display: block; font-size: 15pt; color: #1d1d1f; letter-spacing: .01em; }
  .doc { text-align: right; }
  .doc h1 { margin: 0; font-size: 18pt; line-height: 1.15; }
  .doc div { font-size: 9.5pt; color: #555; margin-top: 1mm; }
  .badge { display: inline-block; padding: 1px 8px; border: 1px solid #1d1d1f; border-radius: 99px; font-weight: 600; color: #1d1d1f; }

  .client { display: grid; grid-template-columns: 1fr 1fr; gap: 2mm 8mm; margin: 5mm 0; padding: 4mm 5mm; background: #f4f2ee; border-radius: 3mm; }
  .client .full { grid-column: 1 / -1; }
  .lbl { display: block; font-size: 8pt; text-transform: uppercase; letter-spacing: .06em; color: #7a7a7e; }
  .client .val { font-size: 11pt; font-weight: 600; }
  .client .note { font-weight: 400; white-space: pre-wrap; }

  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: .08em; color: #7a7a7e; margin: 6mm 0 3mm; }

  .item { display: grid; grid-template-columns: 62mm 1fr; gap: 5mm; padding: 4mm 0; border-top: 1px solid #ddd; break-inside: avoid; page-break-inside: avoid; }
  .item:first-of-type { border-top: 0; padding-top: 0; }
  .photo { width: 62mm; height: 50mm; border: 1px solid #ddd; border-radius: 2mm; overflow: hidden; background: #f4f2ee; }
  .photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ph { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1mm; color: #8a8580; text-align: center;
    background: repeating-linear-gradient(135deg, #f4f2ee 0 6px, #ece9e3 6px 12px); }
  .ph span { font-weight: 600; font-size: 11pt; }
  .ph.small { width: 22mm; height: 22mm; border-radius: 1.5mm; }
  .item-head { display: flex; align-items: baseline; gap: 2.5mm; margin-bottom: 2mm; }
  .item-head h3 { margin: 0; font-size: 13pt; line-height: 1.2; flex: 1; }
  .num { flex: none; width: 6mm; height: 6mm; border-radius: 50%; background: #1d1d1f; color: #fff; font-size: 8.5pt; font-weight: 700;
    display: inline-flex; align-items: center; justify-content: center; transform: translateY(-1px); }
  .qty { flex: none; font-size: 13pt; font-weight: 700; }
  table.specs { width: 100%; border-collapse: collapse; }
  table.specs th { width: 34mm; text-align: left; font-weight: 400; color: #6b6b70; vertical-align: top; padding: 1.2mm 2mm 1.2mm 0; }
  table.specs td { padding: 1.2mm 0; vertical-align: top; border-bottom: 1px dotted #ccc; }
  table.specs tr.strong td { font-weight: 600; font-size: 11pt; }
  .color { display: flex; align-items: center; gap: 3mm; }
  .swatch { flex: none; width: 14mm; height: 14mm; border-radius: 2mm; border: 1px solid rgba(0,0,0,.25); background: #fff; overflow: hidden; }
  .swatch img { width: 100%; height: 100%; object-fit: cover; }
  .patterns { display: flex; flex-wrap: wrap; gap: 3mm; }
  .patterns figure { margin: 0; width: 22mm; font-size: 8.5pt; text-align: center; }
  .patterns img { width: 22mm; height: 22mm; object-fit: cover; border: 1px solid #ddd; border-radius: 1.5mm; display: block; }
  .patterns figcaption { margin-top: .8mm; line-height: 1.2; }
  .money { display: flex; justify-content: flex-end; gap: 6mm; margin-top: 2mm; font-size: 9.5pt; color: #444; }

  .totals { margin-left: auto; width: 85mm; margin-top: 3mm; border-top: 2px solid #1d1d1f; padding-top: 2mm; break-inside: avoid; }
  .totals div { display: flex; justify-content: space-between; padding: .8mm 0; }
  .totals .grand { font-size: 14pt; font-weight: 700; border-top: 1px solid #ccc; margin-top: 1mm; padding-top: 2mm; }
  .totals .paid { font-size: 11.5pt; font-weight: 600; }
  .totals .sub { padding-left: 4mm; }
  .totals .rest { font-size: 14pt; font-weight: 700; border: 1.5px solid #1d1d1f; border-radius: 2mm; margin: 1.5mm 0; padding: 1.5mm 2.5mm; }
  .totals .pay { font-size: 9.5pt; color: #444; }

  .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 14mm; margin-top: 14mm; break-inside: avoid; }
  .signs div { border-top: 1px solid #1d1d1f; padding-top: 1.5mm; font-size: 9pt; }
  .signs span { color: #7a7a7e; }
  footer { margin-top: 8mm; font-size: 8pt; color: #9a9a9e; text-align: center; }

  @media screen and (max-width: 820px) {
    .page { width: auto; min-height: 0; margin: 0; padding: 14px; box-shadow: none; }
    .item { grid-template-columns: 1fr; }
    .photo { width: 100%; height: 56vw; }
    .totals { width: 100%; }
  }
  @media print {
    html { background: #fff; }
    .toolbar { display: none !important; }
    .page { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
  }
</style>
</head>
<body>
<div class="toolbar">
  <button type="button" id="printBtn">🖨 ${esc(tr(lang, 'print_btn'))}</button>
  <span>${langLinks}</span>
  <span class="hint">${esc(tr(lang, 'print_hint'))}</span>
</div>
<main class="page">
  <header class="top">
    <div class="shop"><b>${esc(config.shop.name)}</b>${shopPhone ? esc(shopPhone) : ''}</div>
    <div class="doc">
      <h1>${esc(tr(lang, 'doc_title', { id: order.id }))}</h1>
      <div>${esc(tr(lang, 'created'))}: <b>${esc(fmtDateTime(order.created_at))}</b></div>
      <div>${esc(tr(lang, 'status'))}: <span class="badge">${esc(status)}</span></div>
    </div>
  </header>

  <div class="client">
    <div><span class="lbl">${esc(tr(lang, 'customer'))}</span><span class="val">${esc(order.customer_name)}</span></div>
    <div><span class="lbl">${esc(tr(lang, 'phone'))}</span><span class="val mono">+${esc(order.customer_phone)}</span></div>
    ${order.address ? `<div class="full"><span class="lbl">${esc(tr(lang, 'address'))}</span><span class="val">${esc(order.address)}</span></div>` : ''}
    ${order.note ? `<div class="full"><span class="lbl">${esc(tr(lang, 'note'))}</span><span class="val note">${esc(order.note)}</span></div>` : ''}
  </div>

  <h2>${esc(tr(lang, 'items'))}</h2>
  ${order.items.map((i, k) => renderItem(i, k, lang)).join('')}

  <div class="totals">
    ${
      order.bumps.length
        ? `<div><span>${esc(tr(lang, 'subtotal'))}</span><b>${esc(formatMoney(order.subtotal))}</b></div>` +
          order.bumps.map((b) => `<div><span>+ ${esc(b.name)}</span><span>${esc(formatMoney(b.price))}</span></div>`).join('')
        : ''
    }
    ${catalogSum !== order.total ? `<div class="pay"><span>${esc(tr(lang, 'by_price'))}</span><span class="mono">${esc(formatMoney(catalogSum))}</span></div>` : ''}
    <div class="grand"><span>${esc(tr(lang, 'total'))}</span><span class="mono">${esc(formatMoney(order.total))}</span></div>
    <div class="paid"><span>${esc(tr(lang, rest <= 0 && order.total > 0 ? 'paid_all' : 'paid_sum'))}</span><span class="mono">${esc(formatMoney(order.paid_amount))}</span></div>
    ${order.payments
      .map(
        (p) =>
          `<div class="pay sub"><span>${esc(fmtDateTime(p.created_at))}${p.method ? ` · ${esc(t(lang, `pay_${p.method}`))}` : ''}</span><span class="mono">${esc(formatMoney(p.amount))}</span></div>`
      )
      .join('')}
    ${
      order.paid_amount === 0 && order.deposit > 0
        ? `<div class="pay sub"><span>${esc(tr(lang, 'deposit_wait'))}</span><span class="mono">${esc(formatMoney(order.deposit))}</span></div>`
        : ''
    }
    <div class="rest"><span>${esc(tr(lang, 'rest'))}</span><span class="mono">${esc(formatMoney(rest))}</span></div>
    <div class="pay"><span>${esc(tr(lang, 'payment'))}: ${esc(t(lang, `pay_${order.payment_method}`))}</span><span>${esc(payStatus)}</span></div>
  </div>

  <div class="signs">
    <div>${esc(tr(lang, 'master'))} <span>— ${esc(tr(lang, 'sign_hint'))}</span></div>
    <div>${esc(tr(lang, 'client_sign'))} <span>— ${esc(tr(lang, 'sign_hint'))}</span></div>
  </div>
  <footer>${esc(config.shop.name)} · ${esc(tr(lang, 'doc_title', { id: order.id }))}</footer>
</main>
<script nonce="${nonce}">
  document.getElementById('printBtn').addEventListener('click', function () { window.print(); });
  // Rasmlar yuklangach avtomatik pechat oynasi (?auto=1)
  if (/[?&]auto=1/.test(location.search)) {
    window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 300); });
  }
</script>
</body>
</html>`;
}

function renderError(lang) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(config.shop.name)}</title>
<style>body{font:16px/1.5 -apple-system,Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px;background:#f4f2ee;color:#1d1d1f;text-align:center}</style>
</head><body><p>${esc(tr(lang, 'link_invalid'))}</p></body></html>`;
}

/** Til: ?lang= → standart */
const resolveLang = (q) => normalizeLang(q) || config.defaultLang;

module.exports = {
  createToken,
  verifyToken,
  printPath,
  printUrl,
  loadOrderForPrint,
  renderSheet,
  renderError,
  resolveLang,
  LANGS,
  tr,
};
