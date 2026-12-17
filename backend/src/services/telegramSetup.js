'use strict';

/**
 * Serverless rejimda (Vercel) webhook va bot menyusini avtomatik sozlash.
 * Har bir yangi instansda bir marta tekshiriladi: manzil o'zgargan bo'lsagina Telegram'ga yoziladi.
 */

const bot = require('../core/bot');
const config = require('../config/default');
const { configureBotUi } = require('../routes/bot.routes');

const WEBHOOK_PATH = '/telegram/webhook';

let pending = null;
let done = false;

async function doSync() {
  const { webhookDomain, webhookSecret } = config.telegram;
  if (!webhookDomain || !config.telegram.botToken) return;

  const wantUrl = `${webhookDomain}${WEBHOOK_PATH}`;
  const info = await bot.telegram.getWebhookInfo();
  let changed = false;
  if (info.url !== wantUrl) {
    await bot.telegram.setWebhook(wantUrl, {
      secret_token: webhookSecret || undefined,
      allowed_updates: ['message', 'callback_query'],
    });
    console.log(`[bot] webhook o'rnatildi: ${wantUrl}`);
    changed = true;
  }

  const menu = await bot.telegram.getChatMenuButton().catch(() => null);
  const menuUrl = menu && menu.type === 'web_app' ? menu.web_app.url : null;
  if (changed || menuUrl !== config.webAppUrl) {
    await configureBotUi(bot);
    console.log(`[bot] menyu tugmasi: ${config.webAppUrl}`);
  }
  done = true;
}

function syncTelegram() {
  if (done) return Promise.resolve();
  if (!pending) {
    pending = doSync()
      .catch((err) => console.warn('[bot] sozlanmadi:', err.message))
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

module.exports = { syncTelegram, WEBHOOK_PATH };
