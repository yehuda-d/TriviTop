const crypto = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const ssv = require('../src/services/ssv');
const play = require('../src/services/playVerifier');
const { grantReward } = require('../src/services/adRewards');

const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const keys = [{ keyId: 1, pem: publicKey.export({ type: 'spki', format: 'pem' }) }];
const sign = (params) => {
  const content = new URLSearchParams(params).toString();
  return `${content}&signature=${crypto.sign('sha256', Buffer.from(content), privateKey).toString('base64url')}&key_id=1`;
};

let u, auth;
beforeEach(async () => {
  await resetDb();
  u = await createUser({ diamonds: 200 });
  auth = { Authorization: `Bearer ${u.token}` };
  jest.spyOn(ssv, 'getKeys').mockResolvedValue(keys);
  process.env.ADMOB_REWARDED_AD_UNITS = 'ca-app-pub-111/2222';
});
afterEach(() => { jest.restoreAllMocks(); delete process.env.ADMOB_REWARDED_AD_UNITS; delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT; });
afterAll(closeDb);

test('concurrent no-ads intents cannot exceed the daily limit', async () => {
  await pool.query('UPDATE users SET no_ads = true WHERE id = $1', [u.user.id]);
  await Promise.all(Array.from({ length: 30 }, () => request(app).post('/api/ads/intent').set(auth).send({ purpose: 'diamonds' })));
  const { rows: [r] } = await pool.query("SELECT count(*)::int AS n FROM ad_rewards WHERE user_id = $1 AND status = 'granted'", [u.user.id]);
  expect(r.n).toBe(20);
});

test('SSV grants stop at the daily limit even with many pending intents', async () => {
  const ids = [];
  for (let i = 0; i < 25; i++) ids.push((await request(app).post('/api/ads/intent').set(auth).send({ purpose: 'hint' })).body.rewardId);
  const results = [];
  for (const [i, id] of ids.entries()) results.push(await grantReward(pool, id, `tx-${i}`, 20));
  expect(results.filter(Boolean)).toHaveLength(20);
});

test('SSV acknowledges signed callbacks but grants only for our ad unit and signed fields', async () => {
  const { body: { rewardId } } = await request(app).post('/api/ads/intent').set(auth).send({ purpose: 'hint' });
  const status = async () => (await pool.query('SELECT status FROM ad_rewards WHERE id = $1', [rewardId])).rows[0].status;
  // Validly signed callbacks are acknowledged (200, as Google expects) but only ours grant a reward.
  const noData = sign({ ad_unit: '2222', transaction_id: 't1' });
  expect((await request(app).get(`/api/ads/ssv?${noData}&custom_data=${rewardId}`)).status).toBe(200);
  const foreign = sign({ ad_unit: '9999', custom_data: rewardId, transaction_id: 't2' });
  expect((await request(app).get(`/api/ads/ssv?${foreign}`)).status).toBe(200);
  expect(await status()).toBe('pending');
  const ok = sign({ ad_unit: '2222', custom_data: rewardId, transaction_id: 't3' });
  expect((await request(app).get(`/api/ads/ssv?${ok}`)).status).toBe(200);
  expect(await status()).toBe('granted');
  expect((await request(app).get(`/api/ads/ssv?${ok.replace('t3', 't4')}`)).status).toBe(400);
});

describe('helper retries with a new requestId', () => {
  let sessionId, questions;
  beforeEach(async () => {
    await seedQuestions('history', 1, 30);
    const topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
    ({ sessionId, questions } = (await request(app).post('/api/quiz/start').set(auth).send({ mode: 'free', topicId, difficulty: 1 })).body);
  });
  const post = (kind, requestId) => request(app).post(`/api/quiz/${sessionId}/${kind}`).set(auth)
    .send({ questionId: questions[0].id, payWith: 'diamonds', requestId });

  test('a repeated hint on the same question returns the stored hint without charging', async () => {
    const a = await post('hint', 'request-aaaa');
    const b = await post('hint', 'request-bbbb');
    expect(b.status).toBe(200);
    expect(b.body.removed).toEqual(a.body.removed);
    expect((await pool.query('SELECT diamonds FROM users WHERE id = $1', [u.user.id])).rows[0].diamonds).toBe(170);
  });

  test('a repeated reveal returns the answer without charging', async () => {
    await post('reveal', 'request-cccc');
    const again = await post('reveal', 'request-dddd');
    expect(again.status).toBe(200);
    expect(again.body.correctAnswer).toBe('נכון');
    expect((await pool.query('SELECT diamonds FROM users WHERE id = $1', [u.user.id])).rows[0].diamonds).toBe(120);
  });
});

test('a no_ads token restores onto at most 3 accounts', async () => {
  process.env.GOOGLE_PLAY_SERVICE_ACCOUNT = '{}';
  jest.spyOn(play, 'verifyProductPurchase').mockResolvedValue({ valid: true, orderId: 'o1' });
  const users = [u, ...(await Promise.all([1, 2, 3].map(() => createUser())))];
  const statuses = [];
  for (const x of users) {
    statuses.push((await request(app).post('/api/store/verify').set('Authorization', `Bearer ${x.token}`).send({ productId: 'no_ads', purchaseToken: 'shared' })).status);
  }
  expect(statuses).toEqual([200, 200, 200, 403]);
  // an account that already has it can re-verify
  expect((await request(app).post('/api/store/verify').set(auth).send({ productId: 'no_ads', purchaseToken: 'shared' })).status).toBe(200);
});
