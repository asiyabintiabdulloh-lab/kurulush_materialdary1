'use strict';

const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');
const config = require('../config/default');

// NUMERIC (1700) va BIGINT (20) ni JS raqamiga aylantiramiz (so'm summalari xavfsiz diapazonda)
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
// DATE (1082) matn ko'rinishida qoladi — vaqt mintaqasi siljishining oldini oladi
types.setTypeParser(1082, (v) => v);

const pool = new Pool({
  connectionString: config.db.url,
  ssl: config.db.ssl ? { rejectUnauthorized: false } : false,
  max: process.env.VERCEL ? 3 : 10, // serverless'da har bir instans kam ulanish ochsin
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// Vaqt mintaqasi (kunlik hisobotlar to'g'ri chiqishi uchun) migrate() da baza va rol darajasida
// o'rnatiladi — shunda Neon pooler orqali ochilgan har bir yangi ulanish ham Asia/Tashkent da ishlaydi.
const SAFE_TZ = config.timezone.replace(/[^A-Za-z0-9_/+-]/g, '');

pool.on('error', (err) => {
  console.error('[db] kutilmagan xato:', err.message);
});

/** Oddiy so'rov */
function query(text, params) {
  return pool.query(text, params);
}

/** Bitta qatorni qaytaradi (yoki null) */
async function one(text, params) {
  const { rows } = await pool.query(text, params);
  return rows[0] || null;
}

/** Barcha qatorlar */
async function many(text, params) {
  const { rows } = await pool.query(text, params);
  return rows;
}

/**
 * Tranzaksiya ichida ishlash. fn(client) ichida client.query(...) ishlating.
 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function setDefaultTimezone(client) {
  for (const target of [`DATABASE "${(await client.query('SELECT current_database() AS d')).rows[0].d}"`, 'ROLE CURRENT_USER']) {
    try {
      await client.query(`ALTER ${target} SET timezone = '${SAFE_TZ}'`);
    } catch (err) {
      console.warn(`[db] ALTER ${target} timezone o'rnatilmadi: ${err.message}`);
    }
  }
  // ALTER faqat yangi ulanishlarga ta'sir qiladi — joriy (pool'ga qaytadigan) ulanishni ham sozlaymiz.
  // migrate() serverdagi birinchi DB chaqiruvi, shuning uchun boshqa ochiq ulanish bo'lmaydi.
  await client.query(`SET TIME ZONE '${SAFE_TZ}'`);
}

/** schema.sql ni ishga tushirib, jadvallar va boshlang'ich ma'lumotlarni yaratadi (idempotent) */
async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const client = await pool.connect();
  try {
    // Bir vaqtda ikki instans migratsiya qilmasligi uchun advisory lock
    await client.query('SELECT pg_advisory_lock(727001)');
    await client.query(sql);
    await setDefaultTimezone(client);
  } finally {
    await client.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
    client.release();
  }
  console.log('[db] migratsiya bajarildi');
}

module.exports = { pool, query, one, many, withTransaction, migrate };
