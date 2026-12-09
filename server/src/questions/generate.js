const pool = require('../db');
const { validateRawQuestion } = require('./validate');
const { insertQuestions } = require('./insert');
const { QuotaExhaustedError } = require('./retry');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Second pass: the provider re-checks each question (single correct answer, factual, natural Hebrew).
// If verification itself fails, nothing from the batch is inserted.
async function verifyBatch(provider, topicName, questions, log, label) {
  if (!provider.verify || !questions.length) return questions;
  try {
    const verdicts = await provider.verify({ topicName, questions });
    return questions.filter((_, i) => verdicts[i] === true);
  } catch (err) {
    if (err instanceof QuotaExhaustedError) throw err;
    log(`[${label}] verification failed: ${err.message}`);
    return [];
  }
}

async function runGeneration({ provider, topicSlug, difficulty, count, batchSize = 20, delayMs = 4000, log = console.log }) {
  const { rows: [topic] } = await pool.query('SELECT id, COALESCE(prompt_name, name_he) AS name_he FROM topics WHERE slug = $1', [topicSlug]);
  if (!topic) throw new Error(`Unknown topic: ${topicSlug}`);
  const totals = { inserted: 0, skipped: 0, invalid: 0, rejected: 0 };
  for (let done = 0; done < count; done += batchSize) {
    if (done > 0 && delayMs) await sleep(delayMs);
    const n = Math.min(batchSize, count - done);
    const { rows } = await pool.query(
      'SELECT text FROM questions WHERE topic_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50', [topic.id]);
    let raw;
    try {
      raw = await provider.generate({ topicName: topic.name_he, difficulty, count: n, avoid: rows.map(r => r.text) });
    } catch (err) {
      if (err instanceof QuotaExhaustedError) throw err;
      log(`[${topicSlug}/${difficulty}] batch failed: ${err.message}`);
      continue;
    }
    const valid = [];
    for (const q of raw) {
      const v = validateRawQuestion({ ...q, difficulty });
      if (v.ok) valid.push({ ...v.value, topic_slug: topicSlug, source: 'llm' });
      else totals.invalid++;
    }
    const verified = await verifyBatch(provider, topic.name_he, valid, log, `${topicSlug}/${difficulty}`);
    totals.rejected += valid.length - verified.length;
    const r = await insertQuestions(verified);
    totals.inserted += r.inserted;
    totals.skipped += r.skipped;
  }
  return totals;
}

module.exports = { runGeneration };
