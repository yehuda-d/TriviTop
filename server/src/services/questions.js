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

// Unseen questions first (random), then the user's oldest-seen ones.
async function takeFrom(client, { userId, topicId, difficulty, limit, exclude }) {
  if (limit <= 0) return [];
  const params = [userId, topicId, difficulty, exclude, limit];
  const where = `q.is_active AND q.difficulty = $3 AND ($2::int IS NULL OR q.topic_id = $2) AND q.id <> ALL($4::int[])`;
  const unseen = await client.query(
    `SELECT q.id FROM questions q
     WHERE ${where} AND NOT EXISTS (SELECT 1 FROM user_seen_questions s WHERE s.user_id = $1 AND s.question_id = q.id)
     ORDER BY random() LIMIT $5`, params);
  const ids = unseen.rows.map(r => r.id);
  if (ids.length < limit) {
    const seen = await client.query(
      `SELECT q.id FROM questions q JOIN user_seen_questions s ON s.question_id = q.id AND s.user_id = $1
       WHERE ${where} ORDER BY s.seen_at, random() LIMIT $5`,
      [userId, topicId, difficulty, exclude, limit - ids.length]);
    ids.push(...seen.rows.map(r => r.id));
  }
  return ids;
}

// exclude: ids that must not be picked (e.g. the rest of a quiz when skipping).
async function pickQuestions(client, { userId, topicId = null, difficultyMix, count, exclude = [] }) {
  const split = splitCount(count, difficultyMix);
  const chosen = [];
  const excluded = () => [...exclude, ...chosen];
  const shortfall = {};
  for (const d of [1, 2, 3]) {
    const got = await takeFrom(client, { userId, topicId, difficulty: d, limit: split[d], exclude: excluded() });
    chosen.push(...got);
    shortfall[d] = split[d] - got.length;
  }
  for (const d of [1, 2, 3]) {
    for (const n of NEIGHBOURS[d]) {
      if (shortfall[d] <= 0) break;
      const got = await takeFrom(client, { userId, topicId, difficulty: n, limit: shortfall[d], exclude: excluded() });
      chosen.push(...got);
      shortfall[d] -= got.length;
    }
  }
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
