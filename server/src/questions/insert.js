const pool = require('../db');
const { textHash } = require('./normalize');

const SIMILARITY_THRESHOLD = 0.7;

async function topicIdFor(slug, cache) {
  if (!cache.has(slug)) {
    const { rows } = await pool.query('SELECT id FROM topics WHERE slug = $1', [slug]);
    if (!rows.length) throw new Error(`Unknown topic: ${slug}`);
    cache.set(slug, rows[0].id);
  }
  return cache.get(slug);
}

function hashFor(q) {
  const answers = q.source === 'generated' && !q.image_url
    ? [q.correct_answer, ...q.wrong_answers.map(w => w.text)]
    : null;
  return textHash(q.text, q.image_url, answers);
}

// rows: validated questions plus { topic_slug, source }
async function insertQuestions(rows) {
  const topicCache = new Map();
  let inserted = 0;
  let skipped = 0;
  for (const q of rows) {
    const topicId = await topicIdFor(q.topic_slug, topicCache);
    // Deterministic generators dedupe by hash; fuzzy check is for free-text (llm/manual) questions.
    if (!q.image_url && q.source !== 'generated') {
      const near = await pool.query(
        'SELECT 1 FROM questions WHERE topic_id = $1 AND is_active AND similarity(text, $2) > $3 LIMIT 1',
        [topicId, q.text, SIMILARITY_THRESHOLD]
      );
      if (near.rows.length) { skipped++; continue; }
    }
    const res = await pool.query(
      `INSERT INTO questions (topic_id, language, difficulty, text, correct_answer, wrong_answers, explanation, image_url, source, text_hash)
       VALUES ($1, 'he', $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (text_hash) DO NOTHING`,
      [topicId, q.difficulty, q.text, q.correct_answer, JSON.stringify(q.wrong_answers), q.explanation || null,
        q.image_url || null, q.source, hashFor(q)]
    );
    if (res.rowCount) inserted++; else skipped++;
  }
  return { inserted, skipped };
}

module.exports = { insertQuestions, SIMILARITY_THRESHOLD };
