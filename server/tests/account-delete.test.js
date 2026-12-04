const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');

beforeEach(resetDb);
afterAll(closeDb);

test('DELETE /api/me removes the user and everything that belongs to it', async () => {
  const { token, user } = await createUser();
  const other = await createUser();
  await request(app).post('/api/quiz/start').set('Authorization', `Bearer ${token}`).send({ mode: 'free', topicId: 1, difficulty: 1 });
  const res = await request(app).delete('/api/me').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(204);
  expect((await pool.query('SELECT 1 FROM users WHERE id = $1', [user.id])).rowCount).toBe(0);
  expect((await pool.query('SELECT 1 FROM quiz_sessions WHERE user_id = $1', [user.id])).rowCount).toBe(0);
  expect((await pool.query('SELECT 1 FROM diamond_transactions WHERE user_id = $1', [user.id])).rowCount).toBe(0);
  expect((await pool.query('SELECT 1 FROM users WHERE id = $1', [other.user.id])).rowCount).toBe(1);
  expect((await request(app).get('/api/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);
});

test('DELETE /api/me requires a token', async () => {
  expect((await request(app).delete('/api/me')).status).toBe(401);
});

test('privacy and delete-account pages are public Hebrew pages with a contact address', async () => {
  for (const path of ['/privacy', '/delete-account']) {
    const res = await request(app).get(path);
    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain('dir="rtl"');
    expect(res.text).toContain('yehuda130@gmail.com');
  }
});
