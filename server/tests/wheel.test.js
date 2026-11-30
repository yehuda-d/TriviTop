const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const { pickPrize } = require('../src/services/wheel');
const { DEFAULTS } = require('../src/config');
const { makeRng } = require('../src/questions/geo');

let user, auth;
beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 0 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
});
afterAll(closeDb);

const grantedReward = async () => (await pool.query(
  "INSERT INTO ad_rewards (user_id, purpose, status) VALUES ($1, 'wheel', 'granted') RETURNING id", [user.id])).rows[0].id;

test('pickPrize respects weights at the edges and in distribution', () => {
  const prizes = DEFAULTS.wheel_prizes;
  expect(pickPrize(prizes, () => 0).index).toBe(0);
  expect(pickPrize(prizes, () => 0.9999).index).toBe(prizes.length - 1);
  const rng = makeRng(7);
  let fives = 0;
  for (let i = 0; i < 10000; i++) if (pickPrize(prizes, rng).index === 0) fives++;
  expect(fives / 10000).toBeGreaterThan(0.23);
  expect(fives / 10000).toBeLessThan(0.27);
});

test('GET /api/wheel hides weights and shows availability', async () => {
  const res = await request(app).get('/api/wheel').set(auth);
  expect(res.body.freeAvailable).toBe(true);
  expect(res.body.extraSpinsLeft).toBe(3);
  expect(res.body.prizes).toHaveLength(9);
  expect(JSON.stringify(res.body.prizes)).not.toMatch(/weight/);
});

test('one free spin per day', async () => {
  const first = await request(app).post('/api/wheel/spin').set(auth).send({ payWith: 'free' });
  expect(first.status).toBe(200);
  expect(first.body).toHaveProperty('index');
  expect((await request(app).post('/api/wheel/spin').set(auth).send({ payWith: 'free' })).status).toBe(409);
});

test('three ad spins per day, each needs a verified reward', async () => {
  for (let i = 0; i < 3; i++) {
    expect((await request(app).post('/api/wheel/spin').set(auth).send({ payWith: 'ad', rewardId: await grantedReward() })).status).toBe(200);
  }
  const fourth = await request(app).post('/api/wheel/spin').set(auth).send({ payWith: 'ad', rewardId: await grantedReward() });
  expect(fourth.status).toBe(409);
  const unverified = await request(app).post('/api/wheel/spin').set(auth).send({ payWith: 'ad', rewardId: '00000000-0000-0000-0000-000000000000' });
  expect([402, 409]).toContain(unverified.status);
});

test('prize effects: diamonds, hint token, double xp', async () => {
  const spy = jest.spyOn(Math, 'random');
  spy.mockReturnValue(0); // 5 diamonds
  await request(app).post('/api/wheel/spin').set(auth).send({ payWith: 'free' });
  spy.mockReturnValue(0.65); // cumulative 25+15+20=60 → hint (60..72)
  await request(app).post('/api/wheel/spin').set(auth).send({ payWith: 'ad', rewardId: await grantedReward() });
  spy.mockReturnValue(0.93); // 89..97 → double xp
  await request(app).post('/api/wheel/spin').set(auth).send({ payWith: 'ad', rewardId: await grantedReward() });
  spy.mockRestore();
  const { rows: [u] } = await pool.query(
    "SELECT diamonds, free_hints, extract(epoch FROM double_xp_until - now())::int AS secs FROM users WHERE id = $1", [user.id]);
  expect(u.diamonds).toBe(5);
  expect(u.free_hints).toBe(1);
  expect(u.secs).toBeGreaterThan(3500);
  expect(u.secs).toBeLessThanOrEqual(3600);
});
