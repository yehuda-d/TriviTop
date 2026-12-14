class NotEnoughQuestionsError extends Error {
  constructor() {
    super('Not enough questions');
    this.name = 'NotEnoughQuestionsError';
  }
}

// When a difficulty runs out, borrow from these (in order). Medium borrows harder first:
// a player who chose medium should not see the game turn easy (small pools, e.g. flags).
const NEIGHBOURS = { 1: [2, 3], 2: [3, 1], 3: [2, 1] };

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
async function takeFrom(client, { userId, topicId, difficulty, limit, exclude, excludeAnswers, distinctAnswers, maxTextLength }) {
  if (limit <= 0) return [];
  const where = `q.is_active AND q.difficulty = $3 AND (q.topic_id = $2 OR ($2::int IS NULL AND q.topic_id IN (SELECT id FROM topics WHERE NOT is_special))) AND q.id <> ALL($4::int[])`
    + (maxTextLength ? ` AND char_length(q.text) <= ${Number(maxTextLength)}` : '')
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
// Reverse mode passes maxTextLength + strictDifficulty: short questions of exactly the asked difficulty first,
// then any length, and only as a last resort neighbouring difficulties (so a game never fails for a small pool).
async function pickQuestions(client, { maxTextLength = null, strictDifficulty = false, ...opts }) {
  const tiers = maxTextLength || strictDifficulty
    ? [{ maxTextLength, strict: strictDifficulty }, { maxTextLength: null, strict: strictDifficulty }, { maxTextLength: null, strict: false }]
    : [{ maxTextLength: null, strict: false }];
  for (const [i, tier] of tiers.entries()) {
    try {
      return await pickFrom(client, { ...opts, ...tier });
    } catch (err) {
      if (!(err instanceof NotEnoughQuestionsError) || i === tiers.length - 1) throw err;
    }
  }
}

async function pickFrom(client, { userId, topicId = null, difficultyMix, count, exclude = [], maxTextLength, strict }) {
  const split = splitCount(count, difficultyMix);
  const chosen = [];
  const answers = exclude.length
    ? (await client.query(`SELECT ${ANSWER_KEY} AS answer FROM questions q WHERE q.id = ANY($1)`, [exclude])).rows.map(r => r.answer)
    : [];
  const take = async (difficulty, limit, distinctAnswers) => {
    const got = await takeFrom(client, {
      userId, topicId, difficulty, limit, exclude: [...exclude, ...chosen], excludeAnswers: answers, distinctAnswers, maxTextLength,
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
      for (const n of strict ? [] : NEIGHBOURS[d]) {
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

// Reverse mode shows the correct answer and one wrong answer: far-fetched for easy questions, close for hard ones.
function pickReverseWrong(row) {
  const want = { 1: 1, 2: 2, 3: 3 }[row.difficulty] || 2;
  const dist = (w) => Math.abs((w.closeness ?? 2) - want);
  const best = Math.min(...row.wrong_answers.map(dist));
  const pool = row.wrong_answers.filter(w => dist(w) === best);
  return pool[Math.floor(Math.random() * pool.length)].text;
}

// reverseWrong: in reverse mode, the wrong answer shown next to the correct one (and the one to pick).
function publicQuestion(row, reverseWrong = null) {
  return {
    id: row.id,
    text: row.text,
    answers: reverseWrong
      ? shuffle([row.correct_answer, reverseWrong])
      : shuffle([row.correct_answer, ...row.wrong_answers.map(w => w.text)]),
    // Opaque URL: the real image URL (e.g. flagcdn .../fr.png) would reveal the answer.
    imageUrl: row.image_url ? `/api/images/questions/${row.id}` : null,
  };
}

// Public questions for a session, in the given order; in reverse mode also the wrong answer chosen per question.
function presentQuestions(rows, ids, reverse) {
  const byId = new Map(rows.map(r => [r.id, r]));
  const wrongs = {};
  const questions = ids.map((id) => {
    const row = byId.get(id);
    if (!reverse) return publicQuestion(row);
    wrongs[id] = pickReverseWrong(row);
    return publicQuestion(row, wrongs[id]);
  });
  return { questions, wrongs };
}

module.exports = { pickQuestions, publicQuestion, presentQuestions, pickReverseWrong, shuffle, splitCount, NotEnoughQuestionsError };
