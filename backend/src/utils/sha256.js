'use strict';

const crypto = require('crypto');

/** Matn yoki baytlarning SHA-256 xeshi (hex) */
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

module.exports = { sha256 };
