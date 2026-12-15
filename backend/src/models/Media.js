'use strict';

const db = require('../database/connection');

const MAX_BYTES = 4 * 1024 * 1024;
const MIME = ['image/jpeg', 'image/png', 'image/webp'];

/** Fayl boshidagi "sehrli baytlar" bo'yicha haqiqiy turini aniqlaydi (Content-Type ga ishonmaymiz) */
function sniffMime(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

const Media = {
  MAX_BYTES,
  MIME,
  sniffMime,

  create({ mime, data, width, height }, userId) {
    return db.one(
      `INSERT INTO media (mime, data, size_bytes, width, height, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, mime, size_bytes, width, height, created_at`,
      [mime, data, data.length, width || null, height || null, userId]
    );
  },

  find(id) {
    return db.one('SELECT id, mime, data, created_at FROM media WHERE id = $1', [id]);
  },

  remove(id) {
    return db.one('DELETE FROM media WHERE id = $1 RETURNING id', [id]);
  },
};

module.exports = Media;
