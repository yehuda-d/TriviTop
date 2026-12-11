const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');

let user, auth, sessionId, questions, rid = 0;
const reqId = () => `req-${++rid}-${Date.now()}`;

beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 200 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
  await seedQuestions('history', 1, 30);
  const topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
  const start = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'free', topicId, difficulty: 1 });
  ({ sessionId, questions } = start.body);
});
afterAll(closeDb);

const post = (kind, body) => request(app).post(`/api/quiz/${sessionId}/${kind}`).set(auth).send(body);
const diamonds = async () => (await pool.query('SELECT diamonds FROM users WHERE id = $1', [user.id])).rows[0].diamonds;

test('hint with diamonds charges 30 and removes two wrong answers', async () => {
  const q = questions[0];
  const res = await post('hint', { questionId: q.id, payWith: 'diamonds', requestId: reqId() });
  expect(res.status).toBe(200);
  expect(res.body.removed).toHaveLength(2);
  res.body.removed.forEach(a => expect(a).not.toBe('נכון'));
  expect(res.body.user.diamonds).toBe(170);
});

test('same requestId is charged once and returns the same body', async () => {
  const body = { questionId: questions[0].id, payWith: 'diamonds', requestId: reqId() };
  const a = await post('hint', body);
  const b = await post('hint', body);
  expect(b.body).toEqual(a.body);
  expect(await diamonds()).toBe(170);
});

test('hint limit is 3 per quiz and one per question', async () => {
  for (let i = 0; i < 3; i++) expect((await post('hint', { questionId: questions[i].id, payWith: 'diamonds', requestId: reqId() })).status).toBe(200);
  const fourth = await post('hint', { questionId: questions[3].id, payWith: 'diamonds', requestId: reqId() });
  expect(fourth.status).toBe(409);
  expect(fourth.body.error).toBe('limit_reached');
});

test('a second hint on the same question returns the first one, free', async () => {
  const first = await post('hint', { questionId: questions[0].id, payWith: 'diamonds', requestId: reqId() });
  const again = await post('hint', { questionId: questions[0].id, payWith: 'diamonds', requestId: reqId() });
  expect(again.status).toBe(200);
  expect(again.body.removed).toEqual(first.body.removed);
  expect(await diamonds()).toBe(170);
});

test('insufficient diamonds returns 402 and charges nothing', async () => {
  await pool.query('UPDATE users SET diamonds = 10 WHERE id = $1', [user.id]);
  const res = await post('hint', { questionId: questions[0].id, payWith: 'diamonds', requestId: reqId() });
  expect(res.status).toBe(402);
  expect(res.body.error).toBe('insufficient_diamonds');
  expect(await diamonds()).toBe(10);
});

test('hint paid with a free-hint token', async () => {
  await pool.query('UPDATE users SET free_hints = 1 WHERE id = $1', [user.id]);
  expect((await post('hint', { questionId: questions[0].id, payWith: 'token', requestId: reqId() })).status).toBe(200);
  expect((await pool.query('SELECT free_hints FROM users WHERE id = $1', [user.id])).rows[0].free_hints).toBe(0);
  expect(await diamonds()).toBe(200);
  const none = await post('hint', { questionId: questions[1].id, payWith: 'token', requestId: reqId() });
  expect(none.status).toBe(402);
  expect(none.body.error).toBe('no_tokens');
});

test('hint paid with a verified ad; the reward cannot be reused', async () => {
  const { rows: [r] } = await pool.query("INSERT INTO ad_rewards (user_id, purpose, status) VALUES ($1, 'hint', 'granted') RETURNING id", [user.id]);
  expect((await post('hint', { questionId: questions[0].id, payWith: 'ad', rewardId: r.id, requestId: reqId() })).status).toBe(200);
  const reuse = await post('hint', { questionId: questions[1].id, payWith: 'ad', rewardId: r.id, requestId: reqId() });
  expect(reuse.status).toBe(402);
  expect(reuse.body.error).toBe('ad_not_verified');
  expect(await diamonds()).toBe(200);
});

test('skip replaces the question in place with a new one from the same topic, once per quiz', async () => {
  const res = await post('skip', { questionId: questions[2].id, payWith: 'diamonds', requestId: reqId() });
  expect(res.status).toBe(200);
  const rep = res.body.replacement;
  expect(questions.map(q => q.id)).not.toContain(rep.id);
  expect(rep.answers).toHaveLength(4);
  expect(JSON.stringify(rep)).not.toMatch(/correct|wrong_answers/);
  const { rows: [s] } = await pool.query('SELECT question_ids FROM quiz_sessions WHERE id = $1', [sessionId]);
  expect(s.question_ids).toHaveLength(10);
  expect(s.question_ids[2]).toBe(rep.id);
  expect(await diamonds()).toBe(150);
  expect((await post('skip', { questionId: questions[3].id, payWith: 'diamonds', requestId: reqId() })).status).toBe(409);
});

test('reveal returns the correct answer, charges 80, once per quiz', async () => {
  const res = await post('reveal', { questionId: questions[0].id, payWith: 'diamonds', requestId: reqId() });
  expect(res.body.correctAnswer).toBe('נכון');
  expect(await diamonds()).toBe(120);
  expect((await post('reveal', { questionId: questions[1].id, payWith: 'diamonds', requestId: reqId() })).status).toBe(409);
  expect(await diamonds()).toBe(120);
});

test('helpers are refused on an answered question', async () => {
  await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: questions[0].id, answer: 'נכון' });
  expect((await post('hint', { questionId: questions[0].id, payWith: 'diamonds', requestId: reqId() })).status).toBe(400);
});

test('invalid payWith or missing requestId is a 400', async () => {
  expect((await post('hint', { questionId: questions[0].id, payWith: 'gold', requestId: reqId() })).status).toBe(400);
  expect((await post('hint', { questionId: questions[0].id, payWith: 'diamonds' })).status).toBe(400);
  expect((await post('skip', { questionId: questions[0].id, payWith: 'token', requestId: reqId() })).status).toBe(400);
});
