'use strict';
const { Pool, types } = require('pg');

types.setTypeParser(1082, (v) => v); // DATE -> 'YYYY-MM-DD' (sin desfases de zona horaria)

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
});

module.exports = { query: (text, params) => pool.query(text, params), pool };
