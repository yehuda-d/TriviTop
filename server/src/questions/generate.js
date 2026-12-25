const pool = require('../db');
const { validateRawQuestion } = require('./validate');
const { insertQuestions } = require('./insert');
const { QuotaExhaustedError } = require('./retry');
const { createWikiClient, isLyricQuestion } = require('./wiki');
const { createWikisourceClient, checkLyrics } = require('./lyrics');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Second pass: the provider re-checks each question (single correct answer, factual, natural Hebrew).
// If verification itself fails, nothing from the batch is inserted.
async function verifyBatch(provider, topicName, questions, log, label, contexts) {
  if (!provider.verify || !questions.length) return questions;
  try {
    const verdicts = await provider.verify({ topicName, questions, ...(contexts ? { contexts } : {}) });
    return questions.filter((_, i) => verdicts[i] === true);
  } catch (err) {
    if (err instanceof QuotaExhaustedError) throw err;
    log(`[${label}] verification failed: ${err.message}`);
    return [];
  }
}

// wiki: question → Wikipedia context; wikisource: lyric question → verdict (tests pass fakes).
const NOTE_REVIEW_ALL = 'עבר בדיקה אוטומטית, מחכה לבדיקה ידנית';

async function runGeneration({ provider, topicSlug, difficulty, count, batchSize = 20, delayMs = 4000, log = console.log, wiki, wikisource }) {
  const { rows: [topic] } = await pool.query('SELECT id, COALESCE(prompt_name, name_he) AS name_he, verify_source, review_all FROM topics WHERE slug = $1', [topicSlug]);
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
    const generatorModel = provider.lastModel;
    const valid = [];
    for (const q of raw) {
      const v = validateRawQuestion({ ...q, difficulty });
      if (v.ok) valid.push({ ...v.value, topic_slug: topicSlug, source: 'llm' });
      else totals.invalid++;
    }
    // Wikipedia-checked topics: each question must be backed by Wikipedia. Lyric questions (Wikipedia has no
    // lyrics) must pass the Wikisource or blind check instead, and are then saved inactive for manual review.
    let toVerify = valid;
    let pending = [];
    let contexts;
    if (topic.verify_source === 'wiki') {
      wiki = wiki || createWikiClient();
      wikisource = wikisource || createWikisourceClient();
      const lyric = await checkLyrics({
        provider, questions: valid.filter(isLyricQuestion), wikisource, generatorModel, log, label: `${topicSlug}/${difficulty}`,
      });
      pending = lyric.passed;
      totals.rejected += lyric.rejected;
      toVerify = valid.filter(q => !isLyricQuestion(q));
      contexts = [];
      for (const q of toVerify) contexts.push(await wiki(q));
    }
    let verified = await verifyBatch(provider, topic.name_he, toVerify, log, `${topicSlug}/${difficulty}`, contexts);
    totals.rejected += toVerify.length - verified.length;
    // review_all topics: checked questions still wait for manual review before they go live.
    if (topic.review_all) {
      pending = [...pending, ...verified.map(q => ({ ...q, needs_review: true, review_note: q.review_note || NOTE_REVIEW_ALL }))];
      verified = [];
    }
    if (pending.length) totals.pending = (totals.pending || 0) + pending.length;
    const r = await insertQuestions([...verified, ...pending]);
    totals.inserted += r.inserted;
    totals.skipped += r.skipped;
  }
  return totals;
}

module.exports = { runGeneration };
