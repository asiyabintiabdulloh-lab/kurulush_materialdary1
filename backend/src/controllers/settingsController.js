'use strict';

const v = require('../utils/validate');
const { badRequest } = require('../utils/http');
const { getPaymentSettings, savePaymentSettings, paymentRequisites } = require('../services/payments');

/** "996555123456" -> "+996 555 123 456" */
const prettyPhone = (d) => (/^996\d{9}$/.test(d) ? `+996 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}` : `+${d}`);

const phone = (value, field) => {
  const d = v.phone(value, field, { optional: true });
  return d ? prettyPhone(d) : '';
};

function cardNumber(value) {
  const d = String(value || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length < 12 || d.length > 19) throw badRequest('v_card');
  return d.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Faqat ilovaga yuklangan rasm: tashqi havola QR ni almashtirib qo'yishga yo'l ochardi */
function qrImage(value) {
  const s = String(value || '').trim();
  if (s && !/^\/api\/media\/\d+$/.test(s)) throw badRequest('v_one_of', { field: 'mbank_qr' });
  return s;
}

/** GET /api/settings/payments (admin) */
async function getPayments(_req, res) {
  res.json({ settings: await getPaymentSettings() });
}

/** PATCH /api/settings/payments (admin): faqat yuborilgan maydonlar o'zgaradi, '' — o'chirish */
async function updatePayments(req, res) {
  const b = req.body;
  const has = (k) => b[k] !== undefined;
  const text = (k, max) => (has(k) ? v.str(b[k], k, { optional: true, max }) || '' : undefined);
  await savePaymentSettings(
    {
      mbank_phone: has('mbank_phone') ? phone(b.mbank_phone, 'phone') : undefined,
      mbank_holder: text('mbank_holder', 120),
      mbank_qr: has('mbank_qr') ? qrImage(b.mbank_qr) : undefined,
      odengi_phone: has('odengi_phone') ? phone(b.odengi_phone, 'phone') : undefined,
      card_number: has('card_number') ? cardNumber(b.card_number) : undefined,
      card_holder: text('card_holder', 120),
      card_bank: text('card_bank', 60),
    },
    req.user.id
  );
  res.json({ settings: await getPaymentSettings(), payments: await paymentRequisites() });
}

module.exports = { getPayments, updatePayments };
