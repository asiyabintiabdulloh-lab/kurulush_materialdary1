'use strict';

const { badRequest } = require('./http');

const empty = (v) => v === undefined || v === null || v === '';

function str(v, field, { min = 1, max = 500, optional = false } = {}) {
  if (empty(v)) {
    if (optional) return null;
    throw badRequest('v_required', { field });
  }
  const s = String(v).trim();
  if (s.length < min) throw badRequest('v_too_short', { field });
  if (s.length > max) throw badRequest('v_too_long', { field, max });
  return s;
}

function num(v, field, { min = -Infinity, max = Infinity, optional = false, integer = false } = {}) {
  if (empty(v)) {
    if (optional) return null;
    throw badRequest('v_required', { field });
  }
  const n = Number(v);
  if (!Number.isFinite(n)) throw badRequest('v_number', { field });
  if (integer && !Number.isInteger(n)) throw badRequest('v_integer', { field });
  if (n < min) throw badRequest('v_min', { field, min });
  if (n > max) throw badRequest('v_max', { field, max });
  return n;
}

function oneOf(v, field, allowed, { optional = false } = {}) {
  if (empty(v)) {
    if (optional) return null;
    throw badRequest('v_required', { field });
  }
  if (!allowed.includes(v)) throw badRequest('v_one_of', { field });
  return v;
}

function date(v, field, { optional = false } = {}) {
  if (empty(v)) {
    if (optional) return null;
    throw badRequest('v_required', { field });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v)) || Number.isNaN(Date.parse(v))) {
    throw badRequest('v_date', { field });
  }
  return String(v);
}

/**
 * Telefon raqamini faqat raqamlarga keltiradi (Qirg'iziston, +996):
 *   "+996 (555) 12-34-56" -> "996555123456"
 *   "0555 123 456"        -> "996555123456"  (mahalliy format)
 *   "555 123 456"         -> "996555123456"
 */
function phone(v, field = 'phone', { optional = false } = {}) {
  if (empty(v)) {
    if (optional) return null;
    throw badRequest('v_required', { field });
  }
  let digits = String(v).replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) digits = `996${digits.slice(1)}`;
  if (digits.length === 9) digits = `996${digits}`;
  if (digits.length < 10 || digits.length > 15) throw badRequest('v_phone');
  return digits;
}

/**
 * Istalgan davlat raqami. Davlat kodi majburiy ("+" yoki "00" bilan), chunki taxmin qilinsa
 * havola begona odamga ketishi mumkin: "+998 90 123-45-67" -> "998901234567"
 */
function intlPhone(v, field = 'phone', { optional = false } = {}) {
  if (empty(v) || String(v).trim() === '+') {
    if (optional) return null;
    throw badRequest('v_required', { field });
  }
  const s = String(v).trim();
  if (!/^(\+|00)[\d\s().-]+$/.test(s)) throw badRequest('v_phone_intl', { field });
  const digits = s.replace(/\D/g, '').replace(/^00/, '');
  if (!/^[1-9]\d{7,14}$/.test(digits)) throw badRequest('v_phone_intl', { field });
  return digits;
}

function bool(v, def = false) {
  if (v === undefined || v === null) return def;
  return v === true || v === 'true' || v === 1 || v === '1';
}

function id(v, field = 'id') {
  return num(v, field, { min: 1, integer: true });
}

module.exports = { str, num, oneOf, date, phone, intlPhone, bool, id };
