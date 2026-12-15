'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const config = require('./config/default');
const db = require('./database/connection');
const bot = require('./core/bot');
const apiRoutes = require('./routes/api.routes');
const { registerBotRoutes, configureBotUi } = require('./routes/bot.routes');
const { startDebtReminderCron } = require('./services/whatsappCron');
const { errorHandler } = require('./utils/http');
const { detectLang } = require('./middlewares/auth.middleware');

async function main() {
  config.assertConfig();

  // 1) Ma'lumotlar bazasi
  await db.migrate();

  // 2) HTTP server
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, cb) {
        // Telegram ichidagi WebView ba'zan Origin yubormaydi
        if (!origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) return cb(null, true);
        cb(new Error(`CORS: ${origin} ruxsat etilmagan`));
      },
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Telegram-Init-Data', 'X-Lang'],
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 86400,
    })
  );
  app.use(detectLang);
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => res.json({ name: `${config.shop.name} API`, ok: true }));
  app.use('/api', apiRoutes);

  // 3) Telegram bot
  registerBotRoutes(bot);
  let webhookPath = null;
  if (config.telegram.webhookDomain) {
    webhookPath = `/telegram/webhook/${config.telegram.webhookSecret || 'hook'}`;
    app.use(
      await bot.createWebhook({
        domain: config.telegram.webhookDomain,
        path: webhookPath,
        secret_token: config.telegram.webhookSecret || undefined,
      })
    );
  }

  app.use((req, res) => res.status(404).json({ error: require('./i18n').t(req.lang, 'not_found') }));
  app.use(errorHandler);

  const server = app.listen(config.port, () => {
    console.log(`[api] http://localhost:${config.port} (${config.env}, TZ=${config.timezone})`);
  });

  if (!webhookPath) {
    // Long-polling rejimi (lokal ishlab chiqish yoki webhooksiz hosting)
    bot.launch({ dropPendingUpdates: true }).catch((err) => console.error('[bot] ishga tushmadi:', err.message));
    console.log('[bot] long-polling rejimida');
  } else {
    console.log(`[bot] webhook: ${config.telegram.webhookDomain}${webhookPath}`);
  }
  configureBotUi(bot).catch((err) => console.warn('[bot] menyu sozlanmadi:', err.message));

  // 4) Cron — nasiya eslatmalari
  const jobs = startDebtReminderCron();

  // Toza to'xtatish
  const shutdown = async (signal) => {
    console.log(`\n[app] ${signal} — to'xtatilmoqda...`);
    jobs.forEach((j) => j.stop());
    if (!webhookPath) bot.stop(signal);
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
