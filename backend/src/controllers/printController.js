'use strict';

const crypto = require('crypto');
const v = require('../utils/validate');
const P = require('../services/printSheet');

/** POST /api/orders/:id/print-link (ishchi/admin) -> { path } — tashqi brauzerda ochiladigan imzolangan havola */
async function createLink(req, res) {
  const id = v.id(req.params.id);
  res.json({ path: P.printPath(id, req.lang) });
}

/** GET /api/print/orders/:id?t=<token>&lang=ru — A4 buyurtma varag'i (HTML) */
async function orderSheet(req, res) {
  const lang = P.resolveLang(req.query.lang);
  const id = Number(req.params.id);
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex');
  res.set('Referrer-Policy', 'no-referrer');

  const order = Number.isInteger(id) && id > 0 && P.verifyToken(id, req.query.t) ? await P.loadOrderForPrint(id, lang) : null;
  if (!order) {
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    return res.status(404).type('html').send(P.renderError(lang));
  }

  const nonce = crypto.randomBytes(16).toString('base64');
  res.set(
    'Content-Security-Policy',
    `default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  );

  const langLinks = P.LANGS.map((l) => {
    const q = new URLSearchParams({ t: req.query.t, lang: l });
    return `<a href="?${q}"${l === lang ? ' class="on"' : ''}>${l.toUpperCase()}</a>`;
  }).join(' ');

  res.type('html').send(P.renderSheet(order, lang, { nonce, langLinks }));
}

module.exports = { createLink, orderSheet };
