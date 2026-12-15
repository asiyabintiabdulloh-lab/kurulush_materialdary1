'use strict';

const { migrate, pool } = require('./connection');

migrate()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[db] migratsiya xatosi:', err);
    process.exit(1);
  });
