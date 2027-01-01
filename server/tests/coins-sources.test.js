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

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

test('invite landing page opens the app with the code; bad codes are 404', async () => {
  const page = await request(app).get('/invite/ab2cd3').set('User-Agent', ANDROID_UA);
  expect(page.status).toBe(200);
  expect(page.text).toContain('intent://invite/AB2CD3#Intent;scheme=trivitop;package=com.trivitop.app;');
  expect((await request(app).get('/invite/AB2CD3?noapp=1')).text).not.toContain('<script>');
  expect((await request(app).get('/invite/<script>')).status).toBe(404);
});

test('invite landing page without the app links to Google Play', async () => {
  const store = 'https://play.google.com/store/apps/details?id=com.trivitop.app';
  const noApp = (await request(app).get('/invite/AB2CD3?noapp=1').set('User-Agent', ANDROID_UA)).text;
  expect(noApp).toContain(`href="${store}"`);
  expect(noApp).toContain('הורד מ-Google Play');
  // With the app, the page only opens it.
  expect((await request(app).get('/invite/AB2CD3').set('User-Agent', ANDROID_UA)).text).not.toContain(store);
});

test('invite page without the app also offers to play in the browser', async () => {
  const noApp = (await request(app).get('/invite/ABC234?noapp=1').set('User-Agent', ANDROID_UA)).text;
  expect(noApp).toContain('https://trivitop.com/play/invite/ABC234');
  expect(noApp).toContain('שחק בדפדפן');
  expect(noApp).toContain('הורד מ-Google Play');
});

test('invite page on iPhone shows the no-app page instead of an intent:// link', async () => {
  const page = (await request(app).get('/invite/ABC234').set('User-Agent', IPHONE_UA)).text;
  expect(page).not.toContain('intent://');
  expect(page).toContain('https://trivitop.com/play/invite/ABC234');
});

test('invite page on iPhone leads with the browser game, without Google Play or install hints', async () => {
  const page = (await request(app).get('/invite/ABC234').set('User-Agent', IPHONE_UA)).text;
  expect(page).toContain('<a class="btn" href="https://trivitop.com/play/invite/ABC234">שחק בדפדפן</a>');
  expect(page).not.toContain('הורד מ-Google Play');
  expect(page).not.toContain('אחרי ההתקנה');
});

test('invite page on Android Chrome still opens the app', async () => {
  const page = (await request(app).get('/invite/ABC234').set('User-Agent', ANDROID_UA)).text;
  expect(page).toContain('intent://invite/ABC234');
});
