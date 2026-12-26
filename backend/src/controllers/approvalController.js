'use strict';

/** Mijoz tomoni: /api/approve/:token. Login yo'q, yagona kalit — havoladagi token */

const Gate = require('../models/Gate');
const { renderPdf } = require('../services/gatePdf');
const { notFound } = require('../utils/http');

/** Kesh va indekslash taqiqlanadi (xato javoblarida ham) */
function privateHeaders(_req, res, next) {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  next();
}

const publicApproval = (a) => a && { code: a.code, approved_at: a.approved_at };

/** Hech narsani o'zgartirmaydi: havola preview'i yoki sahifa ochilishi tasdiq emas */
async function show(req, res) {
  const { contract, sha256, approval, drawing_id } = await Gate.byToken(req.params.token);
  res.json({ contract, sha256, has_drawing: Boolean(drawing_id), approval: publicApproval(approval) });
}

async function viewed(req, res) {
  await Gate.markViewed(req.params.token);
  res.json({ ok: true });
}

/** POST { sha256 } — mijoz o'qigan aynan shu matnga rozi bo'ladi */
async function confirm(req, res) {
  const approval = await Gate.approve(req.params.token, {
    sha: req.body.sha256,
    ip: req.ip,
    userAgent: String(req.get('user-agent') || '').slice(0, 500),
  });
  res.json({ approval: publicApproval(approval) });
}

async function drawing(req, res) {
  const { drawing_id } = await Gate.byToken(req.params.token);
  const file = await Gate.drawing(drawing_id);
  if (!file) throw notFound();
  res.set('Content-Type', file.mime);
  res.end(file.data);
}

async function pdf(req, res) {
  const { contract, approval, drawing_id } = await Gate.byToken(req.params.token);
  const file = await Gate.drawing(drawing_id);
  const body = await renderPdf('customer', { contract, approval, drawing: file && file.data });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="darvoza-zakaz.pdf"' });
  res.end(body);
}

module.exports = { privateHeaders, show, viewed, confirm, drawing, pdf };
