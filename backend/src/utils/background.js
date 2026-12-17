'use strict';

/**
 * Javob qaytgandan keyin ham tugashi kerak bo'lgan ishlar (Telegram bildirishnomalari va h.k.).
 * Vercel'da funksiya javobdan so'ng muzlatiladi — waitUntil uni promise tugaguncha tirik ushlaydi.
 * Oddiy serverda shunchaki promise'ni qaytaradi.
 */
let waitUntil = null;
if (process.env.VERCEL) {
  try {
    ({ waitUntil } = require('@vercel/functions'));
  } catch {
    waitUntil = null;
  }
}

module.exports = function background(promise) {
  if (waitUntil) {
    try {
      waitUntil(Promise.resolve(promise).catch(() => {}));
    } catch {
      /* so'rov kontekstidan tashqarida */
    }
  }
  return promise;
};
