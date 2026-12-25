'use strict';

/**
 * Kirish nuqtasi: bot /start buyrug'i va Mini App ochilganda foydalanuvchini yuklash (bootstrap).
 */

const { Markup } = require('telegraf');
const config = require('../config/default');
const User = require('../models/User');
const Order = require('../models/Order');
const v = require('../utils/validate');
const { t, normalizeLang, LANGS } = require('../i18n');
const { formatMoney } = require('../utils/time');
const { paymentRequisites } = require('../services/payments');

/** Bot xabari tili: profilda tanlangan til → Telegram tili → standart */
function botLang(user, from) {
  return (user && user.lang) || normalizeLang(from && from.language_code) || config.defaultLang;
}

// ------------------------------------------------------------------
// BOT
// ------------------------------------------------------------------
function webAppKeyboard(text) {
  return Markup.inlineKeyboard([[Markup.button.webApp(text, config.webAppUrl)]]);
}

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

async function onStart(ctx) {
  const user = await User.upsertFromTelegram(ctx.from, config.telegram.adminIds);
  const lang = botLang(user, ctx.from);
  await ctx.replyWithHTML(
    t(lang, 'bot_welcome', {
      name: esc(ctx.from.first_name || ''),
      shop: esc(config.shop.name),
      role: t(lang, `role_${user.role}`),
    }),
    webAppKeyboard(t(lang, 'bot_open_app'))
  );
}

async function onHelp(ctx) {
  const user = await User.findByTelegramId(ctx.from.id);
  const lang = botLang(user, ctx.from);
  await ctx.replyWithHTML(
    t(lang, 'bot_help') + (config.shop.phone ? `\n\n${t(lang, 'bot_contact', { phone: esc(config.shop.phone) })}` : '')
  );
}

async function onApp(ctx) {
  const user = await User.findByTelegramId(ctx.from.id);
  const lang = botLang(user, ctx.from);
  await ctx.reply(t(lang, 'bot_tap_button'), webAppKeyboard(t(lang, 'bot_open_app')));
}

async function onId(ctx) {
  const user = await User.findByTelegramId(ctx.from.id);
  await ctx.replyWithHTML(t(botLang(user, ctx.from), 'bot_your_id', { id: ctx.from.id }));
}

async function onMyOrders(ctx) {
  const user = await User.findByTelegramId(ctx.from.id);
  if (!user) return onStart(ctx);
  const lang = botLang(user, ctx.from);
  const orders = await Order.list({ userId: user.id, limit: 5 });
  if (!orders.length) return ctx.reply(t(lang, 'bot_no_orders'), webAppKeyboard(t(lang, 'bot_open_catalog')));
  const lines = orders.map((o) => `#${o.id} — ${t(lang, `status_${o.status}`)} — ${formatMoney(o.total)}`);
  await ctx.reply(`${t(lang, 'bot_last_orders')}\n\n${lines.join('\n')}`, webAppKeyboard(t(lang, 'bot_details')));
}

async function onWebAppData(ctx) {
  const user = await User.findByTelegramId(ctx.from.id);
  return ctx.reply(t(botLang(user, ctx.from), 'bot_web_app_data'));
}

// ------------------------------------------------------------------
// API
// ------------------------------------------------------------------

/** GET /api/me — foydalanuvchi + ilova sozlamalari (do'kon, valyuta, to'lov rekvizitlari) */
async function me(req, res) {
  res.json({
    user: req.user,
    lang: req.lang,
    shop: {
      name: config.shop.name,
      phone: config.shop.phone,
      currency: config.currency,
      payments: await paymentRequisites(),
    },
  });
}

/** POST /api/me/onboarded — onboarding faqat bir marta ko'rsatiladi */
async function markOnboarded(req, res) {
  const user = await User.markOnboarded(req.user.id);
  res.json({ user });
}

/** PATCH /api/me — telefon raqami va/yoki ilova tilini saqlash */
async function updateMe(req, res) {
  const phone = v.phone(req.body.phone, 'phone', { optional: true });
  const lang = v.oneOf(req.body.lang, 'lang', LANGS, { optional: true });
  const user = await User.updateProfile(req.user.id, { phone, lang });
  res.json({ user });
}

module.exports = { onStart, onHelp, onApp, onId, onMyOrders, onWebAppData, me, markOnboarded, updateMe, botLang };
