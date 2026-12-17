'use strict';

// Vercel serverless kirish nuqtasi: barcha so'rovlar shu yerga yo'naltiriladi (vercel.json → rewrites)
const { createApp } = require('../src/app');

module.exports = createApp();
