'use strict';

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const list = (v) =>
  String(v || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const bool = (v, def = false) =>
  v === undefined || v === '' ? def : ['1', 'true', 'yes'].includes(String(v).toLowerCase());

const crypto = require('crypto');

/** Vercel production'da domen avtomatik olinadi (preview deploylar webhook'ni egallab olmasligi uchun faqat production) */
function webhookDomain() {
  if (process.env.WEBHOOK_DOMAIN) return process.env.WEBHOOK_DOMAIN.replace(/\/+$/, '');
  if (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return '';
}

/** WEBHOOK_SECRET berilmasa — bot tokenidan barqaror maxfiy kalit (Telegram: faqat A-Z a-z 0-9 _ -) */
function derivedSecret(token) {
  return token ? crypto.createHash('sha256').update(`webhook:${token}`).digest('hex').slice(0, 48) : '';
}

/** Mijoz havolalari siri. Alohida berilmasa — bot tokenidan hosil qilinadi (webhook siri kabi) */
function linkSecret() {
  if (process.env.LINK_SIGNING_SECRET) return process.env.LINK_SIGNING_SECRET;
  const token = process.env.BOT_TOKEN;
  return token ? crypto.createHash('sha256').update(`gate-link:${token}`).digest('hex') : crypto.randomBytes(32).toString('hex');
}

const config = {
  env: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 4000,
  // Vercel'da TZ tizim o'zgaruvchisi band (UTC) — u yerda APP_TZ ishlatiladi
  timezone: process.env.APP_TZ || (process.env.VERCEL ? '' : process.env.TZ) || 'Asia/Bishkek',
  // Vercel serverless rejimi (doimiy jarayon yo'q: webhook + Vercel Cron)
  isServerless: Boolean(process.env.VERCEL),
  // Vercel Cron so'rovlarini tekshirish uchun (Authorization: Bearer <CRON_SECRET>)
  cronSecret: process.env.CRON_SECRET || '',
  defaultLang: ['ru', 'ky', 'uz'].includes(process.env.DEFAULT_LANG) ? process.env.DEFAULT_LANG : 'ru',
  currency: { code: 'KGS', symbol: process.env.CURRENCY_SYMBOL || 'сом' },
  webAppUrl: process.env.WEBAPP_URL || 'http://localhost:3000',
  corsOrigins: list(process.env.CORS_ORIGINS || process.env.WEBAPP_URL || 'http://localhost:3000'),

  linkSecret: linkSecret(),

  telegram: {
    botToken: process.env.BOT_TOKEN || '',
    botUsername: (process.env.BOT_USERNAME || '').replace(/^@/, ''),
    adminIds: list(process.env.ADMIN_TELEGRAM_IDS).map(String),
    webhookDomain: webhookDomain(),
    webhookSecret: process.env.WEBHOOK_SECRET || derivedSecret(process.env.BOT_TOKEN),
    initDataTtl: Number(process.env.INIT_DATA_TTL) || 86400,
    devAuthTelegramId: process.env.DEV_AUTH_TELEGRAM_ID || '',
  },

  db: {
    url: process.env.DATABASE_URL || '',
    ssl: bool(process.env.DB_SSL, true),
  },

  whatsapp: {
    provider: (process.env.WHATSAPP_PROVIDER || 'log').toLowerCase(),
    apiUrl: (process.env.WHATSAPP_API_URL || '').replace(/\/+$/, ''),
    token: process.env.WHATSAPP_TOKEN || '',
    instanceId: process.env.WHATSAPP_INSTANCE_ID || '',
    from: process.env.WHATSAPP_FROM || '',
    cronEnabled: bool(process.env.WHATSAPP_CRON_ENABLED, true),
  },

  shop: {
    name: process.env.SHOP_NAME || 'Темир Уста',
    phone: process.env.SHOP_PHONE || '',
  },

  // Qirg'iziston to'lov rekvizitlari (mijozga buyurtmadan keyin ko'rsatiladi)
  payments: {
    mbankPhone: process.env.PAY_MBANK_PHONE || '',      // MBank: telefon raqami bo'yicha o'tkazma
    odengiPhone: process.env.PAY_ODENGI_PHONE || '',    // О!Деньги hamyon raqami
    cardNumber: process.env.PAY_CARD_NUMBER || '',      // Элкарт / Visa / Mastercard karta raqami
    cardHolder: process.env.PAY_CARD_HOLDER || '',      // Karta egasi (F.I.Sh.)
    cardBank: process.env.PAY_CARD_BANK || '',          // Bank nomi (Optima, Bakai, Demir...)
  },
};

function assertConfig() {
  const missing = [];
  if (!config.telegram.botToken) missing.push('BOT_TOKEN');
  if (!config.db.url) missing.push('DATABASE_URL');
  if (missing.length) {
    throw new Error(`.env: ${missing.join(', ')}`);
  }
}

module.exports = config;
module.exports.assertConfig = assertConfig;
