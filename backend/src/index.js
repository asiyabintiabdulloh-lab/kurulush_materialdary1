'use strict';

// Doimiy server rejimi (lokal ishlab chiqish yoki VPS/Railway). Vercel'da esa api/index.js ishlaydi.

const config = require('./config/default');
const db = require('./database/connection');
const bot = require('./core/bot');
const { createApp } = require('./app');
const { configureBotUi } = require('./routes/bot.routes');
const { syncTelegram } = require('./services/telegramSetup');
const { startDebtReminderCron } = require('./services/whatsappCron');

async function main() {
  config.assertConfig();

  // 1) Ma'lumotlar bazasi
  await db.migrate();

  // 2) HTTP server + bot yo'llari
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[api] http://localhost:${config.port} (${config.env}, TZ=${config.timezone})`);
  });

  // 3) Telegram bot
  const useWebhook = Boolean(config.telegram.webhookDomain);
  if (useWebhook) {
    syncTelegram();
    console.log(`[bot] webhook: ${config.telegram.webhookDomain}`);
  } else {
    // Long-polling rejimi (lokal ishlab chiqish yoki webhooksiz hosting)
    bot.launch({ dropPendingUpdates: true }).catch((err) => console.error('[bot] ishga tushmadi:', err.message));
    console.log('[bot] long-polling rejimida');
    configureBotUi(bot).catch((err) => console.warn('[bot] menyu sozlanmadi:', err.message));
  }

  // 4) Cron — nasiya eslatmalari
  const jobs = startDebtReminderCron();

  // Toza to'xtatish
  const shutdown = async (signal) => {
    console.log(`\n[app] ${signal} — to'xtatilmoqda...`);
    jobs.forEach((j) => j.stop());
    if (!useWebhook) bot.stop(signal);
    server.close();
    await db.pool.end().catch(() => {});
    process.exit(0);
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[app] ishga tushirishda xato:', err);
  process.exit(1);
});
