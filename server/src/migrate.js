const fs = require('fs');
const path = require('path');
const { describeError } = require('./describeError');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'db', 'migrations');

async function migrate(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    filename text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const done = new Set((await pool.query('SELECT filename FROM schema_migrations')).rows.map(r => r.filename));
  const files = fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.sql')).sort();
  const applied = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
      await client.query('COMMIT');
      applied.push(file);
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`Migration ${file} failed: ${describeError(err)}`);
    } finally {
      client.release();
    }
  }
  return applied;
}

module.exports = { migrate };

if (require.main === module) {
  const pool = require('./db');
  migrate(pool)
    .then(applied => { console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'No new migrations'); })
    .catch(err => { console.error('migrate failed:', describeError(err)); process.exitCode = 1; })
    .finally(() => pool.end());
}
