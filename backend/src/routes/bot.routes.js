'use strict';

const config = require('../config/default');
const start = require('../controllers/startController');
const auth = require('../controllers/authController');
const { t, LANGS } = require('../i18n');

/** Bot buyruqlari va tugmalarini ro'yxatdan o'tkazish */
function registerBotRoutes(bot) {
  bot.start(async (ctx) => (await auth.onLoginStart(ctx, ctx.payload)) || start.onStart(ctx));
  bot.action(/^login:([yn]):([A-Za-z0-9_-]{22})$/, auth.onLoginAnswer);
  bot.help(start.onHelp);
  bot.command('app', start.onApp);
  bot.command('id', start.onId);
  bot.command('orders', start.onMyOrders);

  // Mini App dan sendData() orqali kelgan ma'lumot (zaxira kanal)
  bot.on('message', async (ctx, next) => {
    if (ctx.message && ctx.message.web_app_data) return start.onWebAppData(ctx);
    return next();
  });

  bot.on('text', (ctx) => start.onApp(ctx));
}

function commandsFor(lang) {
  return [
    { command: 'start', description: t(lang, 'cmd_start') },
    { command: 'app', description: t(lang, 'cmd_app') },
    { command: 'orders', description: t(lang, 'cmd_orders') },
    { command: 'help', description: t(lang, 'cmd_help') },
  ];
}

/**
 * Telegram'dagi buyruqlar menyusi va pastki "Menu" tugmasi.
 * Har bir til uchun alohida: Telegram foydalanuvchi interfeysi tiliga qarab ko'rsatadi.
 */
async function configureBotUi(bot) {
  await bot.telegram.setMyCommands(commandsFor(config.defaultLang));
  for (const lang of LANGS) {
    await bot.telegram.setMyCommands(commandsFor(lang), { language_code: lang });
  }
  if (config.webAppUrl.startsWith('https://')) {
    await bot.telegram.setChatMenuButton({
      menuButton: { type: 'web_app', text: t(config.defaultLang, 'bot_menu_button'), web_app: { url: config.webAppUrl } },
    });
  }
}

module.exports = { registerBotRoutes, configureBotUi };
