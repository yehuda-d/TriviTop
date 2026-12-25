const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');

let user, auth;
beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 25 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
});
afterAll(closeDb);

const setCoins = (n) => pool.query('UPDATE users SET coins = $2 WHERE id = $1', [user.id, n]);
const post = (path, body) => request(app).post(`/api/coins${path}`).set(auth).send(body);

test('state: refill, ads left, conversion rate', async () => {
  await setCoins(5);
  const { body } = await request(app).get('/api/coins').set(auth);
  expect(body).toMatchObject({ user: { coins: 5 }, refill: { available: true, to: 40 }, ads: { left: 3, coins: 20 }, convert: { diamonds: 70, coins: 20 } });
});

test('daily refill tops up to 40 once a day, never when you already have 40+', async () => {
  await setCoins(5);
  const r = await post('/refill');
  expect(r.body.user.coins).toBe(40);
  expect(r.body.refill.available).toBe(false);
  await setCoins(0);
  expect((await post('/refill')).status).toBe(409);
  await pool.query('UPDATE users SET last_coin_refill = NULL, coins = 60 WHERE id = $1', [user.id]);
  expect((await post('/refill')).status).toBe(409);
});

test('convert 💎70 → 🪙20; not enough diamonds is 402', async () => {
  await setCoins(0);
  await pool.query('UPDATE users SET diamonds = 150 WHERE id = $1', [user.id]);
  expect((await post('/convert')).body.user).toMatchObject({ diamonds: 80, coins: 20 });
  await post('/convert');
  expect((await post('/convert')).status).toBe(402);
});

test('coin videos: +20 each, 3 a day, separate from the shared ad limit', async () => {
  await setCoins(0);
  await pool.query(`INSERT INTO ad_rewards (user_id, purpose, status) SELECT $1, 'hint', 'consumed' FROM generate_series(1, 20)`, [user.id]);
  for (let i = 0; i < 3; i++) {
    const intent = await request(app).post('/api/ads/intent').set(auth).send({ purpose: 'coins' });
    expect(intent.status).toBe(201);
    await pool.query("UPDATE ad_rewards SET status = 'granted' WHERE id = $1", [intent.body.rewardId]);
    expect((await post('/ad', { rewardId: intent.body.rewardId })).body.user.coins).toBe(20 * (i + 1));
  }
  expect((await request(app).post('/api/ads/intent').set(auth).send({ purpose: 'coins' })).status).toBe(429);
  expect((await request(app).get('/api/coins').set(auth)).body.ads.left).toBe(0);
});

test('a coin video reward cannot be used twice', async () => {
  const { rows: [r] } = await pool.query("INSERT INTO ad_rewards (user_id, purpose, status) VALUES ($1, 'coins', 'granted') RETURNING id", [user.id]);
  expect((await post('/ad', { rewardId: r.id })).status).toBe(200);
  expect((await post('/ad', { rewardId: r.id })).status).toBe(402);
});

test('invite landing page opens the app with the code; bad codes are 404', async () => {
  const page = await request(app).get('/invite/ab2cd3');
  expect(page.status).toBe(200);
  expect(page.text).toContain('intent://invite/AB2CD3#Intent;scheme=trivitop;package=com.trivitop.app;');
  expect((await request(app).get('/invite/AB2CD3?noapp=1')).text).not.toContain('<script>');
  expect((await request(app).get('/invite/<script>')).status).toBe(404);
});

test('invite landing page without the app links to Google Play', async () => {
  const store = 'https://play.google.com/store/apps/details?id=com.trivitop.app';
  const noApp = (await request(app).get('/invite/AB2CD3?noapp=1')).text;
  expect(noApp).toContain(`href="${store}"`);
  expect(noApp).toContain('הורד מ-Google Play');
  // With the app, the page only opens it.
  expect((await request(app).get('/invite/AB2CD3')).text).not.toContain(store);
});
