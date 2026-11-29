const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { publicQuestion } = require('../src/services/questions');
const images = require('../src/services/images');

let token, user, auth, levels;
beforeEach(async () => {
  await resetDb();
  ({ token, user } = await createUser({ diamonds: 0 }));
  auth = { Authorization: `Bearer ${token}` };
  await seedQuestions('history', 1, 40);
  levels = (await pool.query('SELECT id FROM path_levels ORDER BY world, idx')).rows.map(r => r.id);
});
afterAll(closeDb);

const correctAnswer = async (qid) => (await pool.query('SELECT correct_answer FROM questions WHERE id = $1', [qid])).rows[0].correct_answer;

test('re-answering returns 400 already_answered with the stored feedback', async () => {
  const { body: { sessionId, questions } } = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'path', levelId: levels[0] });
  const q = questions[0];
  await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: q.id, answer: null });
  const again = await request(app).post(`/api/quiz/${sessionId}/answer`).set(auth).send({ questionId: q.id, answer: await correctAnswer(q.id) });
  expect(again.status).toBe(400);
  expect(again.body).toMatchObject({ error: 'already_answered', correct: false, correctAnswer: await correctAnswer(q.id), explanation: null, lives: 2 });
});

test('concurrent first finishes of the same level pay the star reward once', async () => {
  const sessions = [];
  for (let s = 0; s < 2; s++) {
    const { body } = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'path', levelId: levels[0] });
    for (const q of body.questions) {
      await request(app).post(`/api/quiz/${body.sessionId}/answer`).set(auth).send({ questionId: q.id, answer: await correctAnswer(q.id) });
    }
    sessions.push(body.sessionId);
  }
  await Promise.all(sessions.map(id => request(app).post(`/api/quiz/${id}/finish`).set(auth)));
  const { rows: [u] } = await pool.query('SELECT diamonds FROM users WHERE id = $1', [user.id]);
  expect(u.diamonds).toBe(20);
});

test('flag image URL is opaque and served through the API', async () => {
  const { rows: [row] } = await pool.query(
    `INSERT INTO questions (topic_id, difficulty, text, correct_answer, wrong_answers, image_url, source, text_hash)
     VALUES ((SELECT id FROM topics WHERE slug='flags'), 1, 'לאיזו מדינה שייך הדגל הזה?', 'צרפת', '[{"text":"א","closeness":1},{"text":"ב","closeness":1},{"text":"ג","closeness":1}]',
     'https://flagcdn.com/w320/fr.png', 'generated', 'flag-fr') RETURNING *`);
  const pub = publicQuestion(row);
  expect(pub.imageUrl).toBe(`/api/images/questions/${row.id}`);
  expect(JSON.stringify(pub)).not.toMatch(/flagcdn|fr\.png/);

  const spy = jest.spyOn(images, 'fetchImage').mockResolvedValue({ contentType: 'image/png', body: Buffer.from('PNG') });
  const res = await request(app).get(`/api/images/questions/${row.id}`);
  expect(res.status).toBe(200);
  expect(res.headers['content-type']).toBe('image/png');
  expect(res.headers['cache-control']).toMatch(/max-age/);
  expect(spy).toHaveBeenCalledWith('https://flagcdn.com/w320/fr.png');
  expect((await request(app).get('/api/images/questions/999999')).status).toBe(404);
  spy.mockRestore();
});

test('reports require having seen the question, and concurrent duplicates count once', async () => {
  const qid = (await pool.query('SELECT id FROM questions LIMIT 1')).rows[0].id;
  const unseen = await request(app).post(`/api/questions/${qid}/report`).set(auth).send({ reason: 'unclear' });
  expect(unseen.status).toBe(403);
  await pool.query('INSERT INTO user_seen_questions (user_id, question_id) VALUES ($1, $2)', [user.id, qid]);
  await Promise.all([1, 2, 3].map(() => request(app).post(`/api/questions/${qid}/report`).set(auth).send({ reason: 'unclear' })));
  const { rows: [q] } = await pool.query('SELECT reports_count FROM questions WHERE id = $1', [qid]);
  expect(q.reports_count).toBe(1);
});

test('pool has an error listener so idle-connection errors do not crash the process', () => {
  expect(pool.listenerCount('error')).toBeGreaterThan(0);
});
