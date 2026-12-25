'use strict';

const crypto = require('crypto');
const config = require('../config/default');
const User = require('../models/User');
const Session = require('../models/Session');
const { HttpError } = require('../utils/http');
const { normalizeLang } = require('../i18n');

/**
 * So'rov tili: X-Lang sarlavhasi (ilovada tanlangan til) → keyin foydalanuvchi profili → standart.
 * Avtorizatsiyadan OLDIN ishlaydi, shuning uchun 401 xatolar ham to'g'ri tilda qaytadi.
 */
function detectLang(req, _res, next) {
  req.lang = normalizeLang(req.get('x-lang')) || config.defaultLang;
  req.langExplicit = Boolean(normalizeLang(req.get('x-lang')));
  next();
}

/**
 * Telegram WebApp initData ni HMAC-SHA256 orqali tekshiradi.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * @returns {{ user: object, authDate: number } | null}
 */
function verifyInitData(initData, botToken, maxAgeSec) {
  if (!initData || typeof initData !== 'string' || !botToken) return null;

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computed = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest();
  const received = Buffer.from(hash, 'hex');
  if (computed.length !== received.length || !crypto.timingSafeEqual(computed, received)) return null;

  const authDate = Number(params.get('auth_date'));
  if (!authDate || (maxAgeSec > 0 && Date.now() / 1000 - authDate > maxAgeSec)) return null;

  let user;
  try {
    user = JSON.parse(params.get('user') || 'null');
  } catch {
    return null;
  }
  if (!user || !user.id) return null;

  return { user, authDate };
}

function extractInitData(req) {
  const header = req.get('authorization') || '';
  if (header.toLowerCase().startsWith('tma ')) return header.slice(4).trim();
  return req.get('x-telegram-init-data') || '';
}

/**
 * Har bir API so'rovida foydalanuvchini aniqlaydi va avtomatik ro'yxatdan o'tkazadi.
 * Natija: req.user — bazadagi foydalanuvchi qatori.
 */
async function authenticate(req, _res, next) {
  try {
    const initData = extractInitData(req);
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
    let tgUser = null;
    let user = null;

    if (bearer) {
      // Telefon ekraniga o'rnatilgan ilova (PWA) — bot orqali tasdiqlangan sessiya
      const userId = await Session.findUserId(bearer[1]);
      user = userId ? await User.findById(userId) : null;
      if (!user) throw new HttpError(401, 'session_expired');
      req.sessionToken = bearer[1];
    } else if (initData) {
      const verified = verifyInitData(initData, config.telegram.botToken, config.telegram.initDataTtl);
      if (!verified) throw new HttpError(401, 'auth_invalid');
      tgUser = verified.user;
    } else if (!config.isProd && config.telegram.devAuthTelegramId) {
      // Faqat lokal ishlab chiqish: brauzerda Telegramsiz ochish
      tgUser = { id: Number(config.telegram.devAuthTelegramId), first_name: 'Dev', username: 'dev' };
    } else {
      throw new HttpError(401, 'auth_open_in_tg');
    }

    if (!user) user = await User.upsertFromTelegram(tgUser, config.telegram.adminIds);
    if (!user.is_active) throw new HttpError(403, 'blocked');
    req.user = user;
    // Sarlavha yuborilmagan bo'lsa — profilda saqlangan til
    if (!req.langExplicit && user.lang) req.lang = user.lang;
    next();
  } catch (err) {
    next(err);
  }
}

/** Rolga asoslangan kirish nazorati: requireRole('admin') yoki requireRole('staff', 'admin') */
function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'auth_required'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'forbidden_section'));
    next();
  };
}

const requireStaff = requireRole('staff', 'admin');
const requireAdmin = requireRole('admin');

module.exports = { verifyInitData, detectLang, authenticate, requireRole, requireStaff, requireAdmin };
