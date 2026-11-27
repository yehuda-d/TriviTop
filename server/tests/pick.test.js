const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { pickQuestions, publicQuestion, NotEnoughQuestionsError } = require('../src/services/questions');

let user, topicId;
beforeEach(async () => {
  await resetDb();
  ({ user } = await createUser());
  topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
});
afterAll(closeDb);

const pick = (opts) => pickQuestions(pool, { userId: user.id, topicId, difficultyMix: { 1: 100 }, count: 10, ...opts });

test('two consecutive picks return disjoint sets when enough unseen remain', async () => {
  await seedQuestions('history', 1, 30);
  const a = await pick();
  const b = await pick();
  expect(a).toHaveLength(10);
  expect(b).toHaveLength(10);
  expect(a.filter(id => b.includes(id))).toEqual([]);
});

test('recycles the oldest-seen questions when unseen run out', async () => {
  const all = await seedQuestions('history', 1, 12);
  const first = await pick();
  const unseen = all.filter(id => !first.includes(id));
  await pool.query("UPDATE user_seen_questions SET seen_at = now() - interval '1 day' WHERE question_id = ANY($1)", [first.slice(0, 8)]);
  const second = await pick();
  expect(second).toHaveLength(10);
  expect(second).toEqual(expect.arrayContaining([...unseen, ...first.slice(0, 8)]));
});

test('splits count by difficulty mix', async () => {
  await seedQuestions('history', 1, 15);
  await seedQuestions('history', 2, 15);
  const ids = await pick({ difficultyMix: { 1: 70, 2: 30, 3: 0 } });
  const { rows } = await pool.query('SELECT difficulty, count(*)::int AS n FROM questions WHERE id = ANY($1) GROUP BY difficulty ORDER BY difficulty', [ids]);
  expect(rows).toEqual([{ difficulty: 1, n: 7 }, { difficulty: 2, n: 3 }]);
});

test('borrows from neighbouring difficulties', async () => {
  await seedQuestions('history', 1, 15);
  expect(await pick({ difficultyMix: { 2: 100 } })).toHaveLength(10);
});

test('mix mode (topicId null) picks across topics', async () => {
  await seedQuestions('history', 1, 5);
  await seedQuestions('sports', 1, 5);
  expect(await pick({ topicId: null })).toHaveLength(10);
});

test('throws NotEnoughQuestionsError when the topic has fewer than count', async () => {
  await seedQuestions('history', 1, 5);
  await expect(pick()).rejects.toBeInstanceOf(NotEnoughQuestionsError);
});

test('publicQuestion exposes no correctness information', async () => {
  const [id] = await seedQuestions('history', 1, 1);
  const { rows: [row] } = await pool.query('SELECT * FROM questions WHERE id = $1', [id]);
  const pub = publicQuestion(row);
  expect(Object.keys(pub).sort()).toEqual(['answers', 'id', 'imageUrl', 'text']);
  expect(pub.answers.sort()).toEqual(['לא1', 'לא2', 'לא3', 'נכון'].sort());
  expect(JSON.stringify(pub)).not.toMatch(/correct|wrong_answers|closeness/);
});
