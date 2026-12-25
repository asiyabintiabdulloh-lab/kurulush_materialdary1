'use strict';

/**
 * Qirg'iziston to'lov usullari: MBank, О!Деньги, bank kartasi (Элкарт / Visa / Mastercard), naqd.
 *
 * Mijoz buyurtma bergandan keyin ilova unga do'kon rekvizitlarini (telefon / karta raqami) va
 * aniq summani ko'rsatadi — mijoz o'z bank ilovasida o'tkazma qiladi. Pul kelgach, xodim
 * to'lovni qabul qiladi va kirim avtomatik yoziladi.
 *
 * Rekvizitlarni admin ilovaning o'zida kiritadi (Boshqaruv → To'lov). U hali kiritmagan maydon
 * uchun .env dagi PAY_* qiymati ishlatiladi. MBank va О!Деньги raqamsiz ko'rsatilmaydi;
 * naqd, karta va nasiya doim bor (karta raqami bo'lmasa — do'konda / terminalda to'lanadi).
 */

const config = require('../config/default');
const Settings = require('../models/Settings');

/** Sozlama maydoni -> .env dagi zaxira qiymat */
const FIELDS = {
  mbank_phone: (p) => p.mbankPhone,
  mbank_holder: (p) => (p.mbankPhone ? p.cardHolder : ''),
  mbank_qr: () => '', // MBank QR rasmi: /api/media/:id
  odengi_phone: (p) => p.odengiPhone,
  card_number: (p) => p.cardNumber,
  card_holder: (p) => p.cardHolder,
  card_bank: (p) => p.cardBank,
};
const KEYS = Object.keys(FIELDS);

/** Barcha maydonlar (bo'sh bo'lsa ''): admin formasi uchun */
async function getPaymentSettings() {
  const saved = await Settings.getMany(KEYS.map((k) => `pay_${k}`));
  return Object.fromEntries(KEYS.map((k) => [k, saved[`pay_${k}`] ?? FIELDS[k](config.payments) ?? '']));
}

/** '' — usulni o'chirish (shu holda .env qiymati ham ishlatilmaydi) */
function savePaymentSettings(values, userId) {
  const out = {};
  for (const k of KEYS) if (values[k] !== undefined) out[`pay_${k}`] = values[k] || '';
  return Settings.setMany(out, userId);
}

/** Ilovaga beriladigan rekvizitlar (faqat to'ldirilganlari) */
async function paymentRequisites() {
  const s = await getPaymentSettings();
  const out = {};
  const qr = s.mbank_qr || null;
  if (s.mbank_phone) out.mbank = { phone: s.mbank_phone, holder: s.mbank_holder || null, qr };
  if (s.odengi_phone) out.odengi = { phone: s.odengi_phone, holder: s.mbank_holder || null };
  // Karta tanlansa ham MBank QR va raqami chiqadi: mijoz istalgan yo'l bilan o'tkazadi
  if (s.card_number || s.mbank_phone || qr) {
    out.card = {
      number: s.card_number || null,
      holder: s.card_number ? s.card_holder || null : null,
      bank: s.card_number ? s.card_bank || null : null,
      phone: s.mbank_phone || null,
      phone_holder: s.mbank_holder || null,
      qr,
    };
  }
  return out;
}

/** Usul mavjudmi (naqd, karta va nasiya — doim) */
async function isMethodAvailable(method) {
  if (['cash', 'card', 'debt'].includes(method)) return true;
  return Boolean((await paymentRequisites())[method]);
}

/** Hozir o'tkaziladigan summa: zaklat hali olinmagan bo'lsa — zaklat, aks holda ostatok */
function amountDue(order) {
  const paid = order.paid_amount || 0;
  const isDeposit = paid === 0 && order.deposit > 0 && order.deposit < order.total;
  return { amount: isDeposit ? order.deposit : Math.round((order.total - paid) * 100) / 100, is_deposit: isDeposit };
}

/** Buyurtma uchun to'lov ma'lumoti: rekvizit + summa + izoh (o'tkazmada buyurtma raqamini yozish) */
async function paymentInfoFor(order) {
  if (!order || order.payment_status !== 'pending') return null;
  const req = (await paymentRequisites())[order.payment_method];
  const due = amountDue(order);
  if (!req || due.amount <= 0) return null;
  return {
    method: order.payment_method,
    ...due,
    currency: config.currency.code,
    reference: `#${order.id}`,
    ...req,
  };
}

module.exports = { getPaymentSettings, savePaymentSettings, paymentRequisites, paymentInfoFor, isMethodAvailable };
