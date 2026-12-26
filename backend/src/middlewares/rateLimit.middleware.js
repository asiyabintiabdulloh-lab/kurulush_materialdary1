'use strict';

const { HttpError } = require('../utils/http');

/**
 * Bitta IP dan `windowMs` ichida `max` tadan ko'p so'rov o'tmaydi. Hisob jarayon xotirasida:
 * serverless'da har bir instans alohida sanaydi, asosiy himoya — tokenning 256 bitligi.
 */
function rateLimit({ max, windowMs = 60_000 }) {
  const hits = new Map();
  return (req, _res, next) => {
    const now = Date.now();
    if (hits.size > 5000) hits.clear();
    const h = hits.get(req.ip);
    if (!h || now - h.at > windowMs) {
      hits.set(req.ip, { at: now, n: 1 });
      return next();
    }
    h.n += 1;
    return h.n > max ? next(new HttpError(429, 'too_many_requests')) : next();
  };
}

module.exports = { rateLimit };
