'use strict';

/**
 * Telegram orqali admin va ishchilarga ichki bildirishnomalar
 * (yangi buyurtma, kam qolgan tovar va h.k.). Har bir xodimga o'z tilida yuboriladi.
 */

const bot = require('../core/bot');
const config = require('../config/default');
const User = require('../models/User');
const { formatMoney } = require('../utils/time');
const { t, unitLabel } = require('../i18n');
const { printUrl } = require('./printSheet');
const { cutLabel, fmt, isMeasureUnit } = require('../utils/quantity');
const background = require('../utils/background');

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

/**
 * html — (lang) => string funksiyasi: har bir qabul qiluvchi uchun o'z tilida.
 * markup — (lang) => reply_markup | undefined (ixtiyoriy tugmalar)
 */
async function broadcast(roles, html, markup) {
  const users = await User.listByRoles(roles);
  await Promise.allSettled(
    users.map((u) => {
      const lang = u.lang || config.defaultLang;
      const reply_markup = markup ? markup(lang) : undefined;
      return bot.telegram.sendMessage(u.telegram_id, html(lang), {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        ...(reply_markup ? { reply_markup } : {}),
      });
    })
  );
}

function notifyNewOrder(order) {
  const items = (lang) => order.items
    .map((i) => {
      const extra = [cutLabel(i), i.color_name, ...(i.pattern_names || [])].filter(Boolean).join(', ');
      return `• ${esc(i.product_name)} × ${fmt(i.quantity)}${isMeasureUnit(i.unit) ? ` ${unitLabel(lang, i.unit)}` : ''}${extra ? ` <i>(${esc(extra)})</i>` : ''}`;
    })
    .join('\n');
  const bumps = order.bumps.length ? `\n➕ ${order.bumps.map((b) => esc(b.name)).join(', ')}` : '';
  const depositLines = (lang) => {
    if (!order.deposit) return '';
    const received = order.paid_amount > 0;
    return (
      `\n${t(lang, received ? 'staff_deposit' : 'staff_deposit_wait')}: <b>${formatMoney(order.deposit)}</b>` +
      `\n${t(lang, 'staff_rest')}: <b>${formatMoney(order.total - order.deposit)}</b>`
    );
  };
  const html = (lang) =>
    `${t(lang, 'staff_new_order', { id: order.id })}\n\n` +
    `👤 ${esc(order.customer_name)}\n📞 +${esc(order.customer_phone)}\n` +
    (order.address ? `📍 ${esc(order.address)}\n` : '') +
    `\n${items(lang)}${bumps}\n\n` +
    `💰 <b>${formatMoney(order.total)}</b> — ${t(lang, `pay_${order.payment_method}`)}` +
    depositLines(lang) +
    (order.note ? `\n📝 ${esc(order.note)}` : '');
  // A4 pechat tugmasi (faqat backend https manzilda bo'lsa — PUBLIC_API_URL yoki WEBHOOK_DOMAIN)
  const markup = (lang) => {
    const url = printUrl(order.id, lang);
    return url ? { inline_keyboard: [[{ text: t(lang, 'btn_print_order'), url }]] } : undefined;
  };
  return background(broadcast(['admin', 'staff'], html, markup).catch((err) => console.warn('[notify] order:', err.message)));
}

function notifyLowStock(item) {
  const html = (lang) =>
    t(lang, 'staff_low_stock', { name: esc(item.name), qty: item.quantity, unit: item.unit, min: item.min_quantity });
  return background(broadcast(['admin'], html).catch((err) => console.warn('[notify] stock:', err.message)));
}

function notifyUser(telegramId, html) {
  return background(bot.telegram.sendMessage(telegramId, html, { parse_mode: 'HTML' }).catch(() => {}));
}

module.exports = { notifyNewOrder, notifyLowStock, notifyUser, esc };
