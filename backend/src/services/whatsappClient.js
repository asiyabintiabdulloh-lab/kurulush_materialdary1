'use strict';

/**
 * WhatsApp xabar yuboruvchi universal modul.
 * Provayderlar: Green-API, Meta WhatsApp Cloud API, Twilio, log (sinov rejimi).
 * Node 18+ dagi global fetch ishlatiladi.
 */

const config = require('../config/default');

const TIMEOUT_MS = 15_000;

async function request(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    if (!res.ok) {
      const err = new Error(`WhatsApp API ${res.status}: ${text.slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

const providers = {
  /** https://green-api.com/docs/api/sending/SendMessage/ */
  async greenapi(phone, message) {
    const { apiUrl, instanceId, token } = config.whatsapp;
    if (!instanceId || !token) throw new Error('Green-API: WHATSAPP_INSTANCE_ID yoki WHATSAPP_TOKEN yo\'q');
    const base = apiUrl || 'https://api.green-api.com';
    return request(`${base}/waInstance${instanceId}/sendMessage/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId: `${phone}@c.us`, message }),
    });
  },

  /**
   * Meta WhatsApp Cloud API. Eslatma: 24 soatlik oynadan tashqarida faqat tasdiqlangan
   * shablon (template) xabarlar yetkaziladi — production uchun shablon yarating.
   */
  async meta(phone, message) {
    const { apiUrl, instanceId, token } = config.whatsapp;
    if (!instanceId || !token) throw new Error('Meta: WHATSAPP_INSTANCE_ID (phone_number_id) yoki WHATSAPP_TOKEN yo\'q');
    const base = apiUrl || 'https://graph.facebook.com/v20.0';
    return request(`${base}/${instanceId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone,
        type: 'text',
        text: { preview_url: false, body: message },
      }),
    });
  },

  /** https://www.twilio.com/docs/whatsapp/api */
  async twilio(phone, message) {
    const { apiUrl, instanceId: accountSid, token, from } = config.whatsapp;
    if (!accountSid || !token || !from) throw new Error('Twilio: SID, token yoki WHATSAPP_FROM yo\'q');
    const base = apiUrl || 'https://api.twilio.com/2010-04-01';
    const body = new URLSearchParams({
      From: `whatsapp:${from.startsWith('+') ? from : `+${from}`}`,
      To: `whatsapp:+${phone}`,
      Body: message,
    });
    return request(`${base}/Accounts/${accountSid}/Messages.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${accountSid}:${token}`).toString('base64')}`,
      },
      body,
    });
  },

  async log(phone, message) {
    console.log(`[whatsapp:log] -> +${phone}\n${message}\n`);
    return 'logged';
  },
};

/**
 * Xabar yuborish. Vaqtinchalik xatolarda (tarmoq, 429, 5xx) 2 marta qayta urinadi.
 * @returns {Promise<{ ok: boolean, response: string }>}
 */
async function sendWhatsApp(phone, message) {
  const digits = String(phone).replace(/\D/g, '');
  const send = providers[config.whatsapp.provider];
  if (!send) return { ok: false, response: `Noma'lum provayder: ${config.whatsapp.provider}` };

  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await send(digits, message);
      return { ok: true, response };
    } catch (err) {
      lastErr = err;
      const retryable = !err.status || err.status === 429 || err.status >= 500;
      if (!retryable || attempt === 3) break;
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
  return { ok: false, response: lastErr ? lastErr.message : 'unknown error' };
}

module.exports = { sendWhatsApp };
