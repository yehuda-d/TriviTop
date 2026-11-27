const pool = require('../db');
const { validateRawQuestion } = require('./validate');
const { insertQuestions } = require('./insert');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function runGeneration({ provider, topicSlug, difficulty, count, batchSize = 10, delayMs = 4000, log = console.log }) {
  const { rows: [topic] } = await pool.query('SELECT id, name_he FROM topics WHERE slug = $1', [topicSlug]);
  if (!topic) throw new Error(`Unknown topic: ${topicSlug}`);
  const totals = { inserted: 0, skipped: 0, invalid: 0 };
  for (let done = 0; done < count; done += batchSize) {
    if (done > 0 && delayMs) await sleep(delayMs);
    const n = Math.min(batchSize, count - done);
    const { rows } = await pool.query(
      'SELECT text FROM questions WHERE topic_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50', [topic.id]);
    let raw;
    try {
      raw = await provider.generate({ topicName: topic.name_he, difficulty, count: n, avoid: rows.map(r => r.text) });
    } catch (err) {
      log(`[${topicSlug}/${difficulty}] batch failed: ${err.message}`);
      continue;
    }
    const valid = [];
    for (const q of raw) {
      const v = validateRawQuestion({ ...q, difficulty });
      if (v.ok) valid.push({ ...v.value, topic_slug: topicSlug, source: 'llm' });
      else totals.invalid++;
    }
    const r = await insertQuestions(valid);
    totals.inserted += r.inserted;
    totals.skipped += r.skipped;
  }
  return totals;
}

module.exports = { runGeneration };
