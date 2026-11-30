class NotEnoughQuestionsError extends Error {
  constructor() {
    super('Not enough questions');
    this.name = 'NotEnoughQuestionsError';
  }
}

const NEIGHBOURS = { 1: [2, 3], 2: [1, 3], 3: [2, 1] };

function splitCount(count, mix) {
  const entries = [1, 2, 3].map(d => [d, Number(mix[d] || 0)]);
  const split = Object.fromEntries(entries.map(([d, pct]) => [d, Math.floor((count * pct) / 100)]));
  const assigned = Object.values(split).reduce((a, b) => a + b, 0);
  const top = entries.reduce((best, e) => (e[1] > best[1] ? e : best))[0];
  split[top] += count - assigned;
  return split;
}

// Normalised correct answer: two questions with the same answer are usually the same fact
// asked in different words, so a quiz should not contain both.
const ANSWER_KEY = "lower(btrim(q.correct_answer))";

// Unseen questions first (random), then the user's oldest-seen ones.
// With distinctAnswers, at most one question per answer and none whose answer is in excludeAnswers.
async function takeFrom(client, { userId, topicId, difficulty, limit, exclude, excludeAnswers, distinctAnswers }) {
  if (limit <= 0) return [];
  const where = `q.is_active AND q.difficulty = $3 AND ($2::int IS NULL OR q.topic_id = $2) AND q.id <> ALL($4::int[])`
    + (distinctAnswers ? ` AND ${ANSWER_KEY} <> ALL($6::text[])` : '');
  const params = (lim, extraAnswers = []) => {
    const p = [userId, topicId, difficulty, exclude, lim];
    if (distinctAnswers) p.push([...excludeAnswers, ...extraAnswers]);
    return p;
  };
  const unseenSql = `SELECT q.id, ${ANSWER_KEY} AS answer FROM questions q
     WHERE ${where} AND NOT EXISTS (SELECT 1 FROM user_seen_questions s WHERE s.user_id = $1 AND s.question_id = q.id)`;
  const unseen = await client.query(distinctAnswers
    ? `SELECT id, answer FROM (SELECT DISTINCT ON (answer) * FROM (${unseenSql}) u ORDER BY answer, random()) t ORDER BY random() LIMIT $5`
    : `${unseenSql} ORDER BY random() LIMIT $5`, params(limit));
  const rows = unseen.rows;
  if (rows.length < limit) {
    const seenSql = `SELECT q.id, ${ANSWER_KEY} AS answer, s.seen_at FROM questions q
       JOIN user_seen_questions s ON s.question_id = q.id AND s.user_id = $1 WHERE ${where}`;
    const seen = await client.query(distinctAnswers
      ? `SELECT id, answer FROM (SELECT DISTINCT ON (answer) * FROM (${seenSql}) u ORDER BY answer, seen_at) t ORDER BY seen_at LIMIT $5`
      : `${seenSql} ORDER BY s.seen_at, random() LIMIT $5`,
      params(limit - rows.length, rows.map(r => r.answer)));
    rows.push(...seen.rows);
  }
  return rows;
}

// exclude: ids that must not be picked (e.g. the rest of a quiz when skipping); their answers are avoided too.
async function pickQuestions(client, { userId, topicId = null, difficultyMix, count, exclude = [] }) {
  const split = splitCount(count, difficultyMix);
  const chosen = [];
  const answers = exclude.length
    ? (await client.query(`SELECT ${ANSWER_KEY} AS answer FROM questions q WHERE q.id = ANY($1)`, [exclude])).rows.map(r => r.answer)
    : [];
  const take = async (difficulty, limit, distinctAnswers) => {
    const got = await takeFrom(client, {
      userId, topicId, difficulty, limit, exclude: [...exclude, ...chosen], excludeAnswers: answers, distinctAnswers,
    });
    chosen.push(...got.map(r => r.id));
    answers.push(...got.map(r => r.answer));
    return got.length;
  };

  // Fill each difficulty (then its neighbours) up to its target; returns what is still missing per difficulty.
  const pass = async (target, distinct) => {
    const shortfall = {};
    for (const d of [1, 2, 3]) shortfall[d] = target[d] - await take(d, target[d], distinct);
    for (const d of [1, 2, 3]) {
      for (const n of NEIGHBOURS[d]) {
        if (shortfall[d] <= 0) break;
        shortfall[d] -= await take(n, shortfall[d], distinct);
      }
    }
    return shortfall;
  };
  // Distinct answers first; only if the pool is too small, allow a repeated answer rather than failing the quiz.
  const missing = await pass(split, true);
  if (chosen.length < count) await pass(missing, false);
  if (chosen.length < count) throw new NotEnoughQuestionsError();
  await client.query(
    `INSERT INTO user_seen_questions (user_id, question_id) SELECT $1, unnest($2::int[])
     ON CONFLICT (user_id, question_id) DO UPDATE SET seen_at = now()`,
    [userId, chosen]
  );
  return chosen;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function publicQuestion(row) {
  return {
    id: row.id,
    text: row.text,
    answers: shuffle([row.correct_answer, ...row.wrong_answers.map(w => w.text)]),
    // Opaque URL: the real image URL (e.g. flagcdn .../fr.png) would reveal the answer.
    imageUrl: row.image_url ? `/api/images/questions/${row.id}` : null,
  };
}

module.exports = { pickQuestions, publicQuestion, shuffle, splitCount, NotEnoughQuestionsError };
