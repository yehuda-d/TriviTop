const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const play = require('../src/services/playVerifier');

let a, b;
beforeEach(async () => {
  await resetDb();
  a = await createUser({ diamonds: 0 });
  b = await createUser({ diamonds: 0 });
  process.env.GOOGLE_PLAY_SERVICE_ACCOUNT = '{"test":true}';
  jest.spyOn(play, 'verifyProductPurchase').mockImplementation(async (productId, token) =>
    token.startsWith('bad') ? { valid: false } : { valid: true, orderId: `GPA.${token}` });
});
afterEach(() => { jest.restoreAllMocks(); delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT; });
afterAll(closeDb);

const verify = (u, productId, purchaseToken) =>
  request(app).post('/api/store/verify').set('Authorization', `Bearer ${u.token}`).send({ productId, purchaseToken });

test('products list comes from config', async () => {
  const res = await request(app).get('/api/store/products').set('Authorization', `Bearer ${a.token}`);
  expect(res.body).toEqual(expect.arrayContaining([{ productId: 'diamonds_medium', diamonds: 350 }, { productId: 'no_ads', noAds: true }]));
});

test('a consumable token credits once', async () => {
  const first = await verify(a, 'diamonds_medium', 'tok-1');
  expect(first.status).toBe(200);
  expect(first.body).toMatchObject({ granted: true, user: { diamonds: 350 } });
  const again = await verify(a, 'diamonds_medium', 'tok-1');
  expect(again.body.granted).toBe(false);
  const byOther = await verify(b, 'diamonds_medium', 'tok-1');
  expect(byOther.body.granted).toBe(false);
  expect((await pool.query('SELECT diamonds FROM users WHERE id = $1', [a.user.id])).rows[0].diamonds).toBe(350);
  expect((await pool.query('SELECT diamonds FROM users WHERE id = $1', [b.user.id])).rows[0].diamonds).toBe(0);
});

test('invalid purchases are refused', async () => {
  const res = await verify(a, 'diamonds_small', 'bad-1');
  expect(res.status).toBe(402);
  expect(res.body.error).toBe('invalid_purchase');
});

test('no_ads restores onto a second account', async () => {
  await verify(a, 'no_ads', 'na-1');
  await verify(b, 'no_ads', 'na-1');
  const { rows } = await pool.query('SELECT no_ads FROM users WHERE id = ANY($1) ORDER BY id', [[a.user.id, b.user.id]]);
  expect(rows.map(r => r.no_ads)).toEqual([true, true]);
  expect((await verify(b, 'no_ads', 'na-1')).body.user).toMatchObject({ noAds: true, freeHints: 0 });
});

test('unknown product 400, missing service account 503', async () => {
  expect((await verify(a, 'gold_bars', 'x')).status).toBe(400);
  delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT;
  const res = await verify(a, 'diamonds_small', 'tok-9');
  expect(res.status).toBe(503);
  expect(res.body.error).toBe('store_unavailable');
});
