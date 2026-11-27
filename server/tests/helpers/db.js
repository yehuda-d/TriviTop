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
