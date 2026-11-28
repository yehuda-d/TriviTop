const crypto = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const ssv = require('../src/services/ssv');
const { createIntent, consumeReward, AdNotVerifiedError } = require('../src/services/adRewards');

const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const KEY_ID = 1234;
const keys = [{ keyId: KEY_ID, pem: publicKey.export({ type: 'spki', format: 'pem' }) }];

function signedQuery(params) {
  const content = new URLSearchParams(params).toString();
  const sig = crypto.sign('sha256', Buffer.from(content), privateKey).toString('base64url');
  return `${content}&signature=${sig}&key_id=${KEY_ID}`;
}

let user, token, auth;
beforeEach(async () => {
  await resetDb();
  ({ user, token } = await createUser({ diamonds: 0 }));
  auth = { Authorization: `Bearer ${token}` };
  jest.spyOn(ssv, 'getKeys').mockResolvedValue(keys);
  delete process.env.ADS_TRUST_CLIENT;
  process.env.ADMOB_REWARDED_AD_UNITS = 'ca-app-pub-1/42';
});
afterEach(() => jest.restoreAllMocks());
afterAll(closeDb);

const intent = async (purpose = 'hint', h = auth) => (await request(app).post('/api/ads/intent').set(h).send({ purpose, ref: 'x' }));

test('verifySsv accepts a valid signature and rejects a tampered query', async () => {
  const q = signedQuery({ ad_network: '1', custom_data: 'abc', transaction_id: 't1', user_id: '7' });
  await expect(ssv.verifySsv(q, async () => keys)).resolves.toMatchObject({ customData: 'abc', transactionId: 't1', userId: '7' });
  await expect(ssv.verifySsv(q.replace('custom_data=abc', 'custom_data=abd'), async () => keys)).rejects.toThrow();
});

test('SSV callback grants the reward once per transaction', async () => {
  const { body: { rewardId, granted } } = await intent();
  expect(granted).toBe(false);
  const q = signedQuery({ ad_unit: '42', custom_data: rewardId, transaction_id: 'tx-1', user_id: String(user.id) });
  expect((await request(app).get(`/api/ads/ssv?${q}`)).status).toBe(200);
  expect((await request(app).get(`/api/ads/ssv?${q}`)).status).toBe(200);
  const { rows } = await pool.query('SELECT status FROM ad_rewards WHERE id = $1', [rewardId]);
  expect(rows[0].status).toBe('granted');
  // different transaction id → signature no longer matches
  expect((await request(app).get(`/api/ads/ssv?${q.replace('tx-1', 'tx-2')}`)).status).toBe(400);
});

test('consumeReward works once, only for the right user and purpose', async () => {
  const { body: { rewardId } } = await intent('hint');
  await pool.query("UPDATE ad_rewards SET status = 'granted' WHERE id = $1", [rewardId]);
  const other = await createUser();
  await expect(consumeReward(pool, other.user.id, rewardId, 'hint')).rejects.toBeInstanceOf(AdNotVerifiedError);
  await expect(consumeReward(pool, user.id, rewardId, 'skip')).rejects.toBeInstanceOf(AdNotVerifiedError);
  await consumeReward(pool, user.id, rewardId, 'hint');
  await expect(consumeReward(pool, user.id, rewardId, 'hint')).rejects.toBeInstanceOf(AdNotVerifiedError);
});

test('pending (unverified) rewards cannot be consumed', async () => {
  const { body: { rewardId } } = await intent('hint');
  await expect(consumeReward(pool, user.id, rewardId, 'hint')).rejects.toBeInstanceOf(AdNotVerifiedError);
});

test('dev-grant only works with ADS_TRUST_CLIENT=true', async () => {
  const { body: { rewardId } } = await intent();
  expect((await request(app).post(`/api/ads/${rewardId}/dev-grant`).set(auth)).status).toBe(404);
  process.env.ADS_TRUST_CLIENT = 'true';
  expect((await request(app).post(`/api/ads/${rewardId}/dev-grant`).set(auth)).status).toBe(204);
});

test('daily limit: the 21st intent after 20 used rewards returns 429', async () => {
  await pool.query(`INSERT INTO ad_rewards (user_id, purpose, status) SELECT $1, 'hint', 'consumed' FROM generate_series(1, 20)`, [user.id]);
  const res = await intent();
  expect(res.status).toBe(429);
  expect(res.body.error).toBe('daily_limit');
});

test('no-ads users get rewards granted instantly', async () => {
  await pool.query('UPDATE users SET no_ads = true WHERE id = $1', [user.id]);
  const { body } = await intent('wheel');
  expect(body.granted).toBe(true);
  await consumeReward(pool, user.id, body.rewardId, 'wheel');
});

test('reward-diamonds credits 15 once with an ad transaction', async () => {
  process.env.ADS_TRUST_CLIENT = 'true';
  const { body: { rewardId } } = await intent('diamonds');
  await request(app).post(`/api/ads/${rewardId}/dev-grant`).set(auth);
  const res = await request(app).post('/api/ads/reward-diamonds').set(auth).send({ rewardId });
  expect(res.status).toBe(200);
  expect(res.body.user.diamonds).toBe(15);
  expect((await request(app).post('/api/ads/reward-diamonds').set(auth).send({ rewardId })).status).toBe(402);
  const tx = await pool.query("SELECT delta FROM diamond_transactions WHERE user_id = $1 AND reason = 'ad'", [user.id]);
  expect(tx.rows).toEqual([{ delta: 15 }]);
});
