const pool = require('../db');
const { textHash } = require('./normalize');

const SIMILARITY_THRESHOLD = 0.7;
// Same topic + same correct answer + this much wording overlap = the same fact asked differently.
const SAME_ANSWER_SIMILARITY = 0.3;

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

// rows: validated questions plus { topic_slug, source }; needs_review rows are saved inactive until checked by hand.
async function insertQuestions(rows) {
  const topicCache = new Map();
  let inserted = 0;
  let skipped = 0;
  for (const q of rows) {
    const topicId = await topicIdFor(q.topic_slug, topicCache);
    // Deterministic generators dedupe by hash; fuzzy check is for free-text (llm/manual) questions.
    if (!q.image_url && q.source !== 'generated') {
      const near = await pool.query(
        `SELECT 1 FROM questions WHERE topic_id = $1 AND is_active
           AND (similarity(text, $2) > $3
                OR (lower(btrim(correct_answer)) = lower(btrim($4)) AND similarity(text, $2) >= $5))
         LIMIT 1`,
        [topicId, q.text, SIMILARITY_THRESHOLD, q.correct_answer, SAME_ANSWER_SIMILARITY]
      );
      if (near.rows.length) { skipped++; continue; }
    }
    const res = await pool.query(
      `INSERT INTO questions (topic_id, language, difficulty, text, correct_answer, wrong_answers, explanation, image_url, source, text_hash, is_active, needs_review, review_note)
       VALUES ($1, 'he', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (text_hash) DO NOTHING`,
      [topicId, q.difficulty, q.text, q.correct_answer, JSON.stringify(q.wrong_answers), q.explanation || null,
        q.image_url || null, q.source, hashFor(q), !q.needs_review, !!q.needs_review, q.review_note || null]
    );
    if (res.rowCount) inserted++; else skipped++;
  }
  return { inserted, skipped };
}

// Deactivates existing paraphrases (same topic and answer, similar wording), keeping the oldest.
// Generated (open-data) questions are excluded: they share template wording by design.
async function deactivateNearDuplicates(db) {
  const { rowCount } = await db.query(`
    UPDATE questions q SET is_active = false
    WHERE q.is_active AND q.source <> 'generated' AND EXISTS (
      SELECT 1 FROM questions o
      WHERE o.topic_id = q.topic_id AND o.id < q.id AND o.is_active AND o.source <> 'generated'
        AND lower(btrim(o.correct_answer)) = lower(btrim(q.correct_answer))
        AND similarity(o.text, q.text) >= $1)`, [SAME_ANSWER_SIMILARITY]);
  return rowCount;
}

module.exports = { insertQuestions, deactivateNearDuplicates, SIMILARITY_THRESHOLD, SAME_ANSWER_SIMILARITY };
