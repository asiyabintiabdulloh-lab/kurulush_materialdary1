'use strict';

const { t } = require('../i18n');

/**
 * HTTP xatosi. message — i18n kaliti (masalan 'cart_empty'), params — o'rinlar uchun qiymatlar.
 * Javob foydalanuvchi tilida (req.lang) qaytariladi.
 */
class HttpError extends Error {
  constructor(status, key, params, details) {
    super(key);
    this.status = status;
    this.params = params;
    this.details = details;
  }
}

const badRequest = (key, params, details) => new HttpError(400, key, params, details);
const notFound = (key = 'not_found', params) => new HttpError(404, key, params);
const forbidden = (key = 'forbidden', params) => new HttpError(403, key, params);

/** async controllerlar uchun o'ram — xatolarni next() ga uzatadi */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function errorHandler(err, req, res, _next) {
  const lang = req.lang;
  // PostgreSQL cheklov xatolarini tushunarli qilamiz
  if (err && err.code === '23505') {
    return res.status(409).json({ error: t(lang, 'duplicate') });
  }
  if (err && ['23514', '22P02', '23503'].includes(err.code)) {
    return res.status(400).json({ error: t(lang, 'bad_data'), details: err.detail || err.message });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: t(lang, 'bad_json') });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: t(lang, 'media_too_big') });
  }
  const status = err.status || 500;
  // Mijoz havolasi tokeni logga tushmasin
  if (status >= 500) console.error('[api]', req.method, req.originalUrl.replace(/(\/approve\/)[^/?]+/, '$1***'), err);
  res.status(status).json({
    error: status >= 500 ? t(lang, 'server_error') : t(lang, err.message, err.params),
    code: status >= 500 ? 'server_error' : err.message,
    details: err.details,
  });
}

module.exports = { HttpError, badRequest, notFound, forbidden, asyncHandler, errorHandler };
