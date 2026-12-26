'use strict';

/** Usta tomoni: darvoza zakazlari, mijozga havola, fayllar va A4 pechat */

const config = require('../config/default');
const Gate = require('../models/Gate');
const C = require('../services/gateContract');
const { renderPdf } = require('../services/gatePdf');
const v = require('../utils/validate');
const { badRequest, notFound } = require('../utils/http');
const { signPrint, verifyPrint } = require('../utils/token');
const { todayLocal } = require('../utils/time');

const PRINT_KINDS = ['customer', 'workshop'];

async function detail(id, user) {
  const { link, ...rest } = await Gate.get(id, user);
  const url = link && `${config.webAppUrl.replace(/\/+$/, '')}/approve/${link.token}`;
  return {
    ...rest,
    link: link && { url, whatsapp_url: C.whatsappUrl(rest.order.data, url), expires_at: link.expires_at, viewed_at: link.viewed_at },
  };
}

async function list(req, res) {
  res.json({ orders: await Gate.list(req.user) });
}

async function formMeta(req, res) {
  const [craftsmen, last] = await Promise.all([Gate.craftsmen(), Gate.lastMaster(req.user.id)]);
  res.json({ craftsmen, last, today: todayLocal() });
}

async function get(req, res) {
  const id = v.id(req.params.id);
  const body = await detail(id, req.user);
  await Gate.markSeen(id, req.user.id);
  res.json(body);
}

const craftsmanId = (b) => (b.craftsman_id ? v.id(b.craftsman_id, 'craftsman_id') : null);

async function create(req, res) {
  const id = await Gate.create(C.normalize(req.body), craftsmanId(req.body), req.user);
  res.status(201).json(await detail(id, req.user));
}

async function update(req, res) {
  const id = v.id(req.params.id);
  await Gate.update(id, C.normalize(req.body), craftsmanId(req.body), req.user);
  res.json(await detail(id, req.user));
}

const action = (name) => async (req, res) => {
  const id = v.id(req.params.id);
  await Gate[name](id, req.user);
  res.json(await detail(id, req.user));
};

async function unseen(req, res) {
  res.json({ orders: await Gate.unseen(req.user.id) });
}

// ---------------- Fayllar ----------------
/** Fayl boshidagi baytlar bo'yicha haqiqiy turi (Content-Type ga ishonmaymiz) */
function sniff(b) {
  const ascii = (from, to) => b.subarray(from, to).toString('latin1');
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (ascii(1, 4) === 'PNG') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(0, 5) === '%PDF-') return 'application/pdf';
  if (ascii(0, 4) === 'OggS') return 'audio/ogg'; // WhatsApp va Telegram ovozli xabari
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return 'audio/wav';
  if (ascii(0, 5) === '#!AMR') return 'audio/amr';
  if (ascii(4, 8) === 'ftyp') return 'audio/mp4';
  if (b.readUInt32BE(0) === 0x1a45dfa3) return 'audio/webm';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'audio/aac';
  if (ascii(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  return null;
}

const KIND_MIME = {
  drawing: /^image\/jpeg$/, // ilova har qanday rasmni JPEG ga siqib yuboradi
  voice: /^audio\//,
  receipt: /^(image\/|application\/pdf$)/,
};

async function saveFile(req, kind, orderId) {
  const mime = Buffer.isBuffer(req.body) ? sniff(req.body) : null;
  if (!mime || !KIND_MIME[kind].test(mime)) throw badRequest('file_type');
  return Gate.addFile({ orderId, kind, mime, data: req.body }, req.user);
}

async function uploadDrawing(req, res) {
  res.status(201).json({ file: await saveFile(req, 'drawing', null) });
}

async function uploadProof(req, res) {
  const kind = v.oneOf(req.query.kind, 'kind', ['voice', 'receipt']);
  res.status(201).json({ file: await saveFile(req, kind, v.id(req.params.id)) });
}

async function serveFile(req, res) {
  const file = await Gate.file(v.id(req.params.id), req.user);
  res.set({ 'Content-Type': file.mime, 'Cache-Control': 'private, no-store', 'Content-Disposition': 'attachment' });
  res.end(file.data);
}

// ---------------- Yasovchi ustalar ----------------
async function addCraftsman(req, res) {
  const name = v.str(req.body.name, 'name', { max: 160 });
  const phone = v.intlPhone(req.body.phone, 'phone', { optional: true });
  res.status(201).json({ craftsman: await Gate.addCraftsman(name, phone) });
}

async function removeCraftsman(req, res) {
  if (!(await Gate.hideCraftsman(v.id(req.params.id)))) throw notFound();
  res.json({ ok: true });
}

// ---------------- Pechat ----------------
async function printLink(req, res) {
  const id = v.id(req.params.id);
  const kind = v.oneOf(req.body.kind, 'kind', PRINT_KINDS);
  await Gate.get(id, req.user); // begona zakaz bo'lsa — 404
  res.json({ path: `/api/print/gate/${id}/${kind}?t=${signPrint(id, kind)}` });
}

async function printPdf(req, res) {
  const { kind } = req.params;
  const id = Number(req.params.id);
  const doc = PRINT_KINDS.includes(kind) && verifyPrint(id, kind, req.query.t) ? await Gate.forPrint(id) : null;
  if (!doc) throw notFound('link_not_found');
  const pdf = await renderPdf(kind, doc);
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="zakaz-${id}-${kind}.pdf"`,
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(pdf);
}

module.exports = {
  list,
  formMeta,
  get,
  create,
  update,
  unseen,
  send: action('send'),
  revokeLink: action('revokeLink'),
  cancel: action('cancel'),
  uploadDrawing,
  uploadProof,
  serveFile,
  addCraftsman,
  removeCraftsman,
  printLink,
  printPdf,
};
