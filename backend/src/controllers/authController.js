'use strict';

/** Telefon ekranidagi ilovaga (PWA) Telegram bot orqali kirish. Oqim: models/Session.js */

const { Markup } = require('telegraf');
const bot = require('../core/bot');
const config = require('../config/default');
const Session = require('../models/Session');
const User = require('../models/User');
const v = require('../utils/validate');
const { HttpError } = require('../utils/http');
const { t, normalizeLang } = require('../i18n');

const ID_RE = /^[A-Za-z0-9_-]{22}$/;

let usernamePromise = null;
/** Bot username: .env (BOT_USERNAME) yoki Telegram'dan (bir marta) */
function botUsername() {
  if (config.telegram.botUsername) return Promise.resolve(config.telegram.botUsername);
  if (!usernamePromise) {
    usernamePromise = bot.telegram.getMe().then((me) => me.username);
    usernamePromise.catch(() => {
      usernamePromise = null;
    });
  }
  return usernamePromise;
}

// Avtorizatsiyasiz yo'l: bitta IP dan 10 daqiqada 30 tadan ko'p so'rov ochilmaydi
const WINDOW_MS = 600_000;
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const h = hits.get(ip);
  if (!h || now - h.at > WINDOW_MS) {
    hits.set(ip, { at: now, n: 1 });
    return false;
  }
  h.n += 1;
  return h.n > 30;
}

/** POST /api/auth/request -> { id, secret, code, url, expires_in } */
async function requestLogin(req, res) {
  if (limited(req.ip)) throw new HttpError(429, 'too_many_requests');
  let username;
  try {
    username = await botUsername();
  } catch (err) {
    console.warn('[auth] bot username olinmadi:', err.message);
    throw new HttpError(503, 'login_unavailable');
  }
  const r = await Session.createRequest();
  res.status(201).json({ ...r, url: `https://t.me/${username}?start=login_${r.id}`, expires_in: Session.REQUEST_TTL_MIN * 60 });
}

/** POST /api/auth/claim { id, secret } -> { status: 'pending' | 'expired' | 'ok', token? } */
async function claimLogin(req, res) {
  const id = v.str(req.body.id, 'id', { max: 64 });
  const secret = v.str(req.body.secret, 'secret', { max: 64 });
  res.json(await Session.claim(id, secret));
}

/** POST /api/auth/logout — shu qurilmadagi sessiyani yopish */
async function logout(req, res) {
  if (req.sessionToken) await Session.remove(req.sessionToken);
  res.json({ ok: true });
}

// ---------------- Bot ----------------
const langOf = (user, from) => (user && user.lang) || normalizeLang(from && from.language_code) || config.defaultLang;

/** /start login_<id> — tasdiqlash so'rovi (true: havola shu yerda qayta ishlandi) */
async function onLoginStart(ctx, payload) {
  const m = /^login_(.+)$/.exec(payload || '');
  if (!m) return false;
  const user = await User.upsertFromTelegram(ctx.from, config.telegram.adminIds);
  const lang = langOf(user, ctx.from);
  const request = ID_RE.test(m[1]) ? await Session.findRequest(m[1]) : null;
  if (!request) {
    await ctx.reply(t(lang, 'login_expired'));
    return true;
  }
  await ctx.replyWithHTML(
    t(lang, 'login_confirm', { code: request.code }),
    Markup.inlineKeyboard([
      [Markup.button.callback(t(lang, 'login_yes'), `login:y:${request.id}`)],
      [Markup.button.callback(t(lang, 'login_no'), `login:n:${request.id}`)],
    ])
  );
  return true;
}

async function onLoginAnswer(ctx) {
  const [, answer, id] = ctx.match;
  const user = await User.upsertFromTelegram(ctx.from, config.telegram.adminIds);
  const lang = langOf(user, ctx.from);
  let key = 'login_rejected';
  if (answer === 'y') key = user.is_active && (await Session.approveRequest(id, user.id)) ? 'login_done' : 'login_expired';
  else await Session.rejectRequest(id);
  await ctx.answerCbQuery().catch(() => {});
  await ctx.editMessageText(t(lang, key)).catch(() => {});
}

module.exports = { requestLogin, claimLogin, logout, onLoginStart, onLoginAnswer };
