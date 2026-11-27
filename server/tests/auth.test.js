const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');

beforeEach(resetDb);
afterAll(closeDb);

test('POST /api/auth/guest creates a guest with 100 diamonds and one signup transaction', async () => {
  const res = await request(app).post('/api/auth/guest');
  expect(res.status).toBe(201);
  expect(typeof res.body.token).toBe('string');
  expect(res.body.token.length).toBeGreaterThan(30);
  expect(res.body.user).toMatchObject({ diamonds: 100, xp: 0 });
  expect(res.body.user.nickname).toMatch(/^שחקן\d{4}$/);
  const tx = await pool.query('SELECT reason, delta FROM diamond_transactions WHERE user_id = $1', [res.body.user.id]);
  expect(tx.rows).toEqual([{ reason: 'signup', delta: 100 }]);
  const stored = await pool.query('SELECT token_hash FROM users WHERE id = $1', [res.body.user.id]);
  expect(stored.rows[0].token_hash).not.toBe(res.body.token);
});

test('GET /api/me requires a valid token', async () => {
  expect((await request(app).get('/api/me')).status).toBe(401);
  expect((await request(app).get('/api/me').set('Authorization', 'Bearer nope')).status).toBe(401);
  const { token, user } = await createUser();
  const res = await request(app).get('/api/me').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(200);
  expect(res.body.id).toBe(user.id);
});

test('PATCH /api/me validates nickname and avatar', async () => {
  const { token } = await createUser();
  const auth = { Authorization: `Bearer ${token}` };
  expect((await request(app).patch('/api/me').set(auth).send({ nickname: 'א' })).status).toBe(400);
  expect((await request(app).patch('/api/me').set(auth).send({ avatar: '🍕' })).status).toBe(400);
  const ok = await request(app).patch('/api/me').set(auth).send({ nickname: ' יהודה ', avatar: '🦊' });
  expect(ok.status).toBe(200);
  expect(ok.body).toMatchObject({ nickname: 'יהודה', avatar: '🦊' });
});
