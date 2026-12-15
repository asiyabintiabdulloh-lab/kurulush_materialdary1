'use strict';

/**
 * Rasm yuklash: admin ilovaning o'zidan (telefon galereyasi yoki kamera) rasm tanlaydi.
 * Frontend rasmni avval kichraytiradi (≈1600px, JPEG/WebP), so'ng xom baytlarni yuboradi.
 * Rasmlar bazada saqlanadi va GET /api/media/:id orqali (avtorizatsiyasiz, keshlanadi) beriladi.
 */

const Media = require('../models/Media');
const v = require('../utils/validate');
const { badRequest, notFound } = require('../utils/http');

/** POST /api/media — body: rasm baytlari (Content-Type: image/jpeg|png|webp) */
async function upload(req, res) {
  const data = req.body;
  if (!Buffer.isBuffer(data) || data.length === 0) throw badRequest('media_type');
  if (data.length > Media.MAX_BYTES) throw badRequest('media_too_big');
  const mime = Media.sniffMime(data);
  if (!mime) throw badRequest('media_type');
  const width = v.num(req.query.w, 'w', { optional: true, min: 1, max: 10000, integer: true });
  const height = v.num(req.query.h, 'h', { optional: true, min: 1, max: 10000, integer: true });
  const media = await Media.create({ mime, data, width, height }, req.user.id);
  res.status(201).json({ media: { ...media, url: `/api/media/${media.id}` } });
}

/** GET /api/media/:id — ochiq; rasm o'zgarmaydi, shuning uchun uzoq keshlanadi */
async function serve(req, res) {
  const id = v.id(req.params.id);
  const media = await Media.find(id);
  if (!media) throw notFound();
  res.set({
    'Content-Type': media.mime,
    'Content-Length': String(media.data.length),
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(media.data);
}

async function remove(req, res) {
  const removed = await Media.remove(v.id(req.params.id));
  if (!removed) throw notFound();
  res.json({ ok: true });
}

module.exports = { upload, serve, remove };
