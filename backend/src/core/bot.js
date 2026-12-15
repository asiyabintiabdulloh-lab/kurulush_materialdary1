'use strict';

const { Telegraf } = require('telegraf');
const config = require('../config/default');

// Token bo'lmasa ham modul yuklanadi (masalan migratsiya skriptida); ishga tushirishda tekshiriladi
const bot = new Telegraf(config.telegram.botToken || 'missing-token', {
  handlerTimeout: 30_000,
});

bot.catch((err, ctx) => {
  console.error(`[bot] ${ctx.updateType} xatosi:`, err);
});

module.exports = bot;
