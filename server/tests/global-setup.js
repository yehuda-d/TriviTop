module.exports = async () => {
  process.env.NODE_ENV = 'test';
  require('dotenv').config({ quiet: true });
  const { Pool } = require('pg');
  const { migrate } = require('../src/migrate');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL_TEST });
  try {
    await migrate(pool);
  } finally {
    await pool.end();
  }
};
