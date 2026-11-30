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
  await seedBaseline();
}

// path levels are part of the baseline content
async function seedBaseline() {
  await require('../../scripts/seed-path').seedPath(pool);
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

let seedCounter = 0;
// answerFor(i) lets a test control correct answers (default: every question answers 'נכון').
async function seedQuestions(topicSlug, difficulty, n, answerFor = () => 'נכון') {
  const { rows: [topic] } = await pool.query('SELECT id FROM topics WHERE slug = $1', [topicSlug]);
  const ids = [];
  for (let i = 0; i < n; i++) {
    seedCounter++;
    const { rows } = await pool.query(
      `INSERT INTO questions (topic_id, difficulty, text, correct_answer, wrong_answers, source, text_hash)
       VALUES ($1, $2, $3, $6, $4, 'manual', $5) RETURNING id`,
      [topic.id, difficulty, `שאלת בדיקה ${seedCounter}`,
        JSON.stringify([{ text: 'לא1', closeness: 2 }, { text: 'לא2', closeness: 2 }, { text: 'לא3', closeness: 2 }]),
        `seed-${seedCounter}-${Date.now()}`, answerFor(i)]
    );
    ids.push(rows[0].id);
  }
  return ids;
}

module.exports.seedQuestions = seedQuestions;
