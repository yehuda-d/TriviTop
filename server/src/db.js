require('dotenv').config({ quiet: true });
const { Pool } = require('pg');

function connectionConfig() {
  const url = process.env.NODE_ENV === 'test'
    ? process.env.DATABASE_URL_TEST
    : process.env.DATABASE_URL;
  if (url) {
    const ssl = url.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined;
    return { connectionString: url, ssl };
  }
  return {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
  };
}

const pool = new Pool(connectionConfig());

// Without a listener, an idle client error (e.g. Neon closing a connection) crashes the process.
pool.on('error', (err) => console.error('pg pool error:', err.message));

module.exports = pool;
