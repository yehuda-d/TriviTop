const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');

let token, user, auth, levels;
beforeEach(async () => {
  await resetDb();
  ({ token, user } = await createUser({ diamonds: 0 }));
  auth = { Authorization: `Bearer ${token}` };
  await seedQuestions('history', 1, 40);
  await seedQuestions('history', 2, 20);
  levels = (await pool.query('SELECT id FROM path_levels ORDER BY world, idx')).rows.map(r => r.id);
});
afterAll(closeDb);

async function correctAnswer(qid) {
  return (await pool.query('SELECT correct_answer FROM questions WHERE id = $1', [qid])).rows[0].correct_answer;
}

async function playLevel(levelId, nCorrect) {
  const start = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'path', levelId });
  expect(start.status).toBe(201);
  const { sessionId, questions } = start.body;
  for (let i = 0; i < questions.length; i++) {
    const answer = i < nCorrect ? await correctAnswer(questions[i].id) : null;
    const res = await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: questions[i].id, answer });
    expect(res.status).toBe(200);
  }
  return request(app).post(`/api/quiz/${sessionId}/finish`).set(auth);
}

test('start returns 15 questions with 4 answers and no correctness info', async () => {
  const res = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'path', levelId: levels[0] });
  expect(res.status).toBe(201);
  expect(res.body.questionSeconds).toBe(20);
  expect(res.body.helperCosts).toEqual({ hint: 30, skip: 50, reveal: 80 });
  expect(res.body.limits).toEqual({ hint: 3, skip: 1, reveal: 1 });
  expect(res.body.questions).toHaveLength(15);
  res.body.questions.forEach(q => expect(q.answers).toHaveLength(4));
  expect(JSON.stringify(res.body)).not.toMatch(/correct|wrong_answers/);
});

test('answering: correct, duplicate and foreign question', async () => {
  const { body: { sessionId, questions } } = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'path', levelId: levels[0] });
  const q = questions[0];
  const ok = await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: q.id, answer: await correctAnswer(q.id) });
  expect(ok.status).toBe(200);
  expect(ok.body).toMatchObject({ correct: true, correctAnswer: await correctAnswer(q.id) });
  expect((await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: q.id, answer: 'x' })).status).toBe(400);
  expect((await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: 999999, answer: 'x' })).status).toBe(400);
});

test('finish gives stars and diamonds once, and is idempotent', async () => {
  const first = await playLevel(levels[0], 14);
  expect(first.status).toBe(200);
  expect(first.body).toMatchObject({ correct: 14, total: 15, stars: 2, prevStars: 0, diamondsEarned: 30, xpEarned: 140 });
  expect(first.body.user.diamonds).toBe(30);
  const sessionId = (await pool.query('SELECT id FROM quiz_sessions ORDER BY started_at DESC LIMIT 1')).rows[0].id;
  const again = await request(app).post(`/api/quiz/${sessionId}/finish`).set(auth);
  expect(again.body).toEqual(first.body);
  expect((await pool.query('SELECT diamonds FROM users WHERE id = $1', [user.id])).rows[0].diamonds).toBe(30);
  expect((await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: 1, answer: 'x' })).status).toBe(400);
});

test('replaying a level pays only the star improvement', async () => {
  await playLevel(levels[0], 14);
  expect((await playLevel(levels[0], 15)).body).toMatchObject({ stars: 3, prevStars: 2, diamondsEarned: 10 });
  expect((await playLevel(levels[0], 15)).body).toMatchObject({ stars: 3, prevStars: 3, diamondsEarned: 0 });
});

test('locked level returns 403', async () => {
  const res = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'path', levelId: levels[1] });
  expect(res.status).toBe(403);
  expect(res.body.error).toBe('level_locked');
});

test("another user's session returns 404", async () => {
  const { body: { sessionId, questions } } = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'path', levelId: levels[0] });
  const other = await createUser();
  const res = await request(app).post(`/api/quiz/${sessionId}/answer`).set('Authorization', `Bearer ${other.token}`).send({ questionId: questions[0].id, answer: 'x' });
  expect(res.status).toBe(404);
  expect((await request(app).post('/api/quiz/not-a-uuid/finish').set(auth)).status).toBe(404);
});

test('free play: streak rewards and no progress row; 409 when not enough questions', async () => {
  const topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
  const start = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'free', topicId, difficulty: 1 });
  expect(start.status).toBe(201);
  const { sessionId, questions } = start.body;
  for (const q of questions.slice(0, 7)) {
    await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: q.id, answer: await correctAnswer(q.id) });
  }
  const fin = await request(app).post(`/api/quiz/${sessionId}/finish`).set(auth);
  expect(fin.body).toMatchObject({ correct: 7, total: 7, stars: 0, diamondsEarned: 5, xpEarned: 25, bestStreak: 7 });
  expect((await pool.query('SELECT count(*)::int AS n FROM user_level_progress')).rows[0].n).toBe(0);

  const sportsId = (await pool.query("SELECT id FROM topics WHERE slug = 'sports'")).rows[0].id;
  const none = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'free', topicId: sportsId, difficulty: 1 });
  expect(none.status).toBe(409);
  expect(none.body).toEqual({ error: 'not_enough_questions', message: 'אין מספיק שאלות בנושא הזה כרגע' });
});

test('invalid start body returns 400', async () => {
  expect((await request(app).post('/api/quiz/start').set(auth).send({ mode: 'free', topicId: 1, difficulty: 7 })).status).toBe(400);
  expect((await request(app).post('/api/quiz/start').set(auth).send({ mode: 'nope' })).status).toBe(400);
});

test('three reports deactivate a question', async () => {
  const qid = (await pool.query('SELECT id FROM questions LIMIT 1')).rows[0].id;
  for (let i = 0; i < 3; i++) {
    const u = await createUser();
    await pool.query('INSERT INTO user_seen_questions (user_id, question_id) VALUES ($1, $2)', [u.user.id, qid]);
    const res = await request(app).post(`/api/questions/${qid}/report`).set('Authorization', `Bearer ${u.token}`).send({ reason: 'wrong_answer' });
    expect(res.status).toBe(204);
  }
  const { rows: [q] } = await pool.query('SELECT reports_count, is_active FROM questions WHERE id = $1', [qid]);
  expect(q).toEqual({ reports_count: 3, is_active: false });
});

test('repeated reports from the same user count once', async () => {
  const qid = (await pool.query('SELECT id FROM questions LIMIT 1')).rows[0].id;
  await pool.query('INSERT INTO user_seen_questions (user_id, question_id) VALUES ($1, $2)', [user.id, qid]);
  for (let i = 0; i < 3; i++) {
    expect((await request(app).post(`/api/questions/${qid}/report`).set(auth).send({ reason: 'unclear' })).status).toBe(204);
  }
  const { rows: [q] } = await pool.query('SELECT reports_count, is_active FROM questions WHERE id = $1', [qid]);
  expect(q).toEqual({ reports_count: 1, is_active: true });
});

test('a question can be reported for giving its answer away', async () => {
  const { rows: [{ id: qid }] } = await pool.query('SELECT id FROM questions ORDER BY id DESC LIMIT 1');
  const u = await createUser();
  await pool.query('INSERT INTO user_seen_questions (user_id, question_id) VALUES ($1, $2)', [u.user.id, qid]);
  const res = await request(app).post(`/api/questions/${qid}/report`).set('Authorization', `Bearer ${u.token}`).send({ reason: 'answer_in_question' });
  expect(res.status).toBe(204);
  const { rows: [r] } = await pool.query('SELECT reason FROM question_reports WHERE user_id = $1', [u.user.id]);
  expect(r.reason).toBe('answer_in_question');
});
