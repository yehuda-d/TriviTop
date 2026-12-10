const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const { dailyState } = require('../src/routes/daily');

const BONUS = [10, 15, 20, 25, 30, 40, 50];
let user, auth;
beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 0 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
});
afterAll(closeDb);

test('dailyState: streak rules', () => {
  const today = '2026-11-28';
  expect(dailyState({ daily_streak: 0, last_claim: null }, today, BONUS)).toEqual({ available: true, streakDay: 1, amount: 10 });
  expect(dailyState({ daily_streak: 3, last_claim: '2026-11-27' }, today, BONUS)).toEqual({ available: true, streakDay: 4, amount: 25 });
  expect(dailyState({ daily_streak: 3, last_claim: '2026-11-26' }, today, BONUS)).toEqual({ available: true, streakDay: 1, amount: 10 });
  // After day 7 the week starts over at day 1.
  expect(dailyState({ daily_streak: 7, last_claim: '2026-11-27' }, today, BONUS)).toEqual({ available: true, streakDay: 1, amount: 10 });
  expect(dailyState({ daily_streak: 6, last_claim: '2026-11-27' }, today, BONUS)).toEqual({ available: true, streakDay: 7, amount: 50 });
  expect(dailyState({ daily_streak: 2, last_claim: today }, today, BONUS)).toEqual({ available: false, streakDay: 2, amount: 15 });
  expect(dailyState({ daily_streak: 1, last_claim: '2026-02-28' }, '2026-03-01', BONUS).streakDay).toBe(2);
});

test('claim credits once per day', async () => {
  const first = await request(app).post('/api/daily/claim').set(auth);
  expect(first.status).toBe(200);
  expect(first.body).toMatchObject({ amount: 10, streakDay: 1 });
  expect(first.body.user.diamonds).toBe(10);
  const second = await request(app).post('/api/daily/claim').set(auth);
  expect(second.status).toBe(409);
  expect(second.body.error).toBe('already_claimed');
  expect((await request(app).get('/api/daily').set(auth)).body.available).toBe(false);
});

test('yesterday claim continues the streak', async () => {
  await pool.query(`UPDATE users SET daily_streak = 3, last_daily_claim = (now() AT TIME ZONE 'Asia/Jerusalem')::date - 1 WHERE id = $1`, [user.id]);
  const res = await request(app).post('/api/daily/claim').set(auth);
  expect(res.body).toMatchObject({ amount: 25, streakDay: 4 });
});

test('concurrent claims credit once', async () => {
  await Promise.all([1, 2, 3].map(() => request(app).post('/api/daily/claim').set(auth)));
  const tx = await pool.query("SELECT count(*)::int AS n FROM diamond_transactions WHERE user_id = $1 AND reason = 'daily'", [user.id]);
  expect(tx.rows[0].n).toBe(1);
});
