'use strict';

/**
 * Qirg'iziston to'lov usullari: MBank, О!Деньги, bank kartasi (Элкарт / Visa / Mastercard), naqd.
 *
 * Mijoz buyurtma bergandan keyin ilova unga do'kon rekvizitlarini (telefon / karta raqami) va
 * aniq summani ko'rsatadi — mijoz o'z bank ilovasida o'tkazma qiladi. Pul kelgach, xodim
 * "To'landi" tugmasini bosadi va kirim avtomatik yoziladi.
 *
 * Rekvizitlar .env da: PAY_MBANK_PHONE, PAY_ODENGI_PHONE, PAY_CARD_NUMBER, PAY_CARD_HOLDER, PAY_CARD_BANK.
 * Qaysi biri to'ldirilmagan bo'lsa, o'sha usul ilovada ko'rsatilmaydi (naqd va nasiya doim bor).
 */

const config = require('../config/default');

/** Ilovaga beriladigan rekvizitlar (faqat to'ldirilganlari) */
function paymentRequisites() {
  const p = config.payments;
  const out = {};
  if (p.mbankPhone) out.mbank = { phone: p.mbankPhone, holder: p.cardHolder || null };
  if (p.odengiPhone) out.odengi = { phone: p.odengiPhone, holder: p.cardHolder || null };
  if (p.cardNumber) out.card = { number: p.cardNumber, holder: p.cardHolder || null, bank: p.cardBank || null };
  return out;
}

/** Usul mavjudmi (naqd va nasiya — doim) */
function isMethodAvailable(method) {
  if (method === 'cash' || method === 'debt') return true;
  return Boolean(paymentRequisites()[method]);
}

/** Buyurtma uchun to'lov ma'lumoti: rekvizit + summa + izoh (o'tkazmada buyurtma raqamini yozish) */
function paymentInfoFor(order) {
  if (!order || ['cash', 'debt'].includes(order.payment_method)) return null;
  const req = paymentRequisites()[order.payment_method];
  if (!req) return null;
  return {
    method: order.payment_method,
    amount: order.total,
    currency: config.currency.code,
    reference: `#${order.id}`,
    ...req,
  };
}

module.exports = { paymentRequisites, paymentInfoFor, isMethodAvailable };
