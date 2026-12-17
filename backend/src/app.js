'use strict';

/**
 * Express ilovasi (listen qilmaydi). Ikki joyda ishlatiladi:
 *   • src/index.js  — lokal / doimiy server (long-polling yoki webhook + node-cron)
 *   • api/index.js  — Vercel serverless funksiyasi (webhook + Vercel Cron)
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const config = require('./config/default');
const bot = require('./core/bot');
const apiRoutes = require('./routes/api.routes');
const { registerBotRoutes } = require('./routes/bot.routes');
const { morningJob, eveningJob } = require('./services/whatsappCron');
const { syncTelegram, WEBHOOK_PATH } = require('./services/telegramSetup');
const background = require('./utils/background');
const { errorHandler, asyncHandler: h } = require('./utils/http');
const { detectLang } = require('./middlewares/auth.middleware');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // Telegram bot: webhook (Telegram'dan keladigan so'rov, CORS/til kerak emas)
  registerBotRoutes(bot);
  if (config.telegram.webhookDomain) {
    app.use(
      bot.webhookCallback(WEBHOOK_PATH, {
        secretToken: config.telegram.webhookSecret || undefined,
      })
    );
  }

  // Vercel Cron — nasiya eslatmalari (Authorization: Bearer <CRON_SECRET>)
  const cronAuth = (req, res, next) => {
    if (!config.cronSecret || req.get('authorization') !== `Bearer ${config.cronSecret}`) {
      return res.status(401).json({ error: 'unauthorized' });
    }
    next();
  };
  const cronRun = (job) =>
    h(async (_req, res) => {
      if (!config.whatsapp.cronEnabled) return res.json({ ok: true, skipped: 'WHATSAPP_CRON_ENABLED=false' });
      res.json({ ok: true, result: await job() });
    });
  app.get('/cron/morning', cronAuth, cronRun(morningJob));
  app.get('/cron/evening', cronAuth, cronRun(eveningJob));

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

  // Serverless: har bir yangi instansda webhook va menyu tugmasini (kerak bo'lsa) yangilaymiz
  if (config.isServerless) {
    app.use((_req, _res, next) => {
      background(syncTelegram());
      next();
    });
  }

  app.get('/', (_req, res) => res.json({ name: `${config.shop.name} API`, ok: true }));
  app.use('/api', apiRoutes);

  app.use((req, res) => res.status(404).json({ error: require('./i18n').t(req.lang, 'not_found') }));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
