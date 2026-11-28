const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const googleAuth = require('../src/services/googleAuth');

let a, b;
beforeEach(async () => {
  await resetDb();
  a = await createUser({ diamonds: 10, nickname: 'אורח' });
  b = await createUser({ diamonds: 500, nickname: 'ותיק' });
  jest.spyOn(googleAuth, 'verifyGoogleIdToken').mockImplementation(async (idToken) => ({ sub: `sub-${idToken}` }));
});
afterEach(() => jest.restoreAllMocks());
afterAll(closeDb);

const as = (u) => ({ Authorization: `Bearer ${u.token}` });

test('links an unlinked Google account, idempotently, and /api/me reports linked', async () => {
  expect((await request(app).get('/api/me').set(as(a))).body.linked).toBe(false);
  const res = await request(app).post('/api/auth/google').set(as(a)).send({ idToken: 'g1' });
  expect(res.status).toBe(200);
  expect(res.body.linked).toBe(true);
  expect((await request(app).post('/api/auth/google').set(as(a)).send({ idToken: 'g1' })).status).toBe(200);
  expect((await request(app).get('/api/me').set(as(a))).body.linked).toBe(true);
});

test('conflict returns the other profile and changes nothing', async () => {
  await pool.query("UPDATE users SET google_id = 'sub-g2' WHERE id = $1", [b.user.id]);
  const res = await request(app).post('/api/auth/google').set(as(a)).send({ idToken: 'g2' });
  expect(res.status).toBe(409);
  expect(res.body).toEqual({ error: 'google_conflict', other: { nickname: 'ותיק', avatar: '🦁', diamonds: 500, xp: 0 } });
  const { rows } = await pool.query('SELECT id, google_id FROM users ORDER BY id');
  expect(rows).toEqual([{ id: a.user.id, google_id: null }, { id: b.user.id, google_id: 'sub-g2' }]);
});

test('resolve keep=other returns a token for the saved profile', async () => {
  await pool.query("UPDATE users SET google_id = 'sub-g2' WHERE id = $1", [b.user.id]);
  const res = await request(app).post('/api/auth/google/resolve').set(as(a)).send({ idToken: 'g2', keep: 'other' });
  expect(res.status).toBe(200);
  expect(res.body.user.nickname).toBe('ותיק');
  const me = await request(app).get('/api/me').set('Authorization', `Bearer ${res.body.token}`);
  expect(me.body.id).toBe(b.user.id);
});

test('resolve keep=current moves the Google link', async () => {
  await pool.query("UPDATE users SET google_id = 'sub-g2' WHERE id = $1", [b.user.id]);
  const res = await request(app).post('/api/auth/google/resolve').set(as(a)).send({ idToken: 'g2', keep: 'current' });
  expect(res.status).toBe(200);
  const { rows } = await pool.query('SELECT id, google_id FROM users ORDER BY id');
  expect(rows).toEqual([{ id: a.user.id, google_id: 'sub-g2' }, { id: b.user.id, google_id: null }]);
});

test('an invalid id token is 401', async () => {
  googleAuth.verifyGoogleIdToken.mockRejectedValueOnce(new Error('bad token'));
  expect((await request(app).post('/api/auth/google').set(as(a)).send({ idToken: 'x' })).status).toBe(401);
});
