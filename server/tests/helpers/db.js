const fs = require('fs');
const path = require('path');
const pool = require('../../src/db');

const SEEDS_DIR = path.join(__dirname, '..', '..', 'db', 'seeds');

async function resetDb() {
  const { rows } = await pool.query(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'"
  );
  if (rows.length) {
    await pool.query(`TRUNCATE ${rows.map(r => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  }
  if (fs.existsSync(SEEDS_DIR)) {
    for (const f of fs.readdirSync(SEEDS_DIR).filter(f => f.endsWith('.sql')).sort()) {
      await pool.query(fs.readFileSync(path.join(SEEDS_DIR, f), 'utf8'));
    }
  }
}

async function closeDb() {
  await pool.end();
}

module.exports = { pool, resetDb, closeDb };

async function createUser({ diamonds = 100, nickname = 'בודק' } = {}) {
  const { createToken, hashToken } = require('../../src/auth');
  const token = createToken();
  const { rows } = await pool.query(
    'INSERT INTO users (token_hash, nickname, diamonds) VALUES ($1, $2, $3) RETURNING *',
    [hashToken(token), nickname, diamonds]
  );
  return { user: rows[0], token };
}

module.exports.createUser = createUser;
