'use strict';

/**
 * Mijoz havolasi va pechat havolasi tokenlari.
 *
 * Mijoz tokeni = HMAC(server siri, tasodifiy nonce): 256 bit, taxmin qilib bo'lmaydi va hech qanday ma'lumot tashimaydi.
 * Bazada faqat nonce va tokenning SHA-256 xeshi turadi — baza sizib chiqsa ham havolani tiklab bo'lmaydi,
 * server esa ustaga havolani qayta ko'rsata oladi.
 */

const crypto = require('crypto');
const config = require('../config/default');
const { sha256 } = require('./sha256');

const hmac = (purpose, value) => crypto.createHmac('sha256', config.linkSecret).update(`${purpose}:${value}`).digest('base64url');

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

function createLinkToken() {
  const nonce = crypto.randomBytes(32).toString('base64url');
  const token = hmac('gate-link', nonce);
  return { nonce, token, tokenHash: sha256(token) };
}

/** Saqlangan nonce dan tokenni tiklash; server siri almashgan bo'lsa — null (yangi havola yaratish kerak) */
function restoreLinkToken(nonce, tokenHash) {
  const token = hmac('gate-link', nonce);
  return sha256(token) === tokenHash ? token : null;
}

/** Tashqi brauzerda ochiladigan PDF uchun qisqa muddatli imzo: "<exp>.<sig>" */
function signPrint(orderId, kind, ttlSec = 86400) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  return `${exp}.${hmac('gate-print', `${orderId}:${kind}:${exp}`)}`;
}

function verifyPrint(orderId, kind, value) {
  const m = /^(\d{9,11})\.([A-Za-z0-9_-]{43})$/.exec(String(value || ''));
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  return crypto.timingSafeEqual(Buffer.from(hmac('gate-print', `${orderId}:${kind}:${m[1]}`)), Buffer.from(m[2]));
}

// Tasdiq kodi: o'xshash belgilarsiz (0/O, 1/I yo'q)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const approvalCode = () => Array.from({ length: 8 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');

module.exports = { TOKEN_RE, createLinkToken, restoreLinkToken, signPrint, verifyPrint, approvalCode };
