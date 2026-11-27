const { pool, resetDb, closeDb } = require('./helpers/db');
const { withRetry } = require('../src/questions/retry');
const { seedGeoIfEmpty } = require('../scripts/generate-geo');

beforeEach(resetDb);
afterAll(closeDb);

test('withRetry retries transient errors (503/429/timeout) and then succeeds', async () => {
  let calls = 0;
  const fn = async () => { calls++; if (calls < 3) throw Object.assign(new Error('busy'), { status: 503 }); return 'ok'; };
  expect(await withRetry(fn, { retries: 3, baseDelayMs: 1, timeoutMs: 1000 })).toBe('ok');
  expect(calls).toBe(3);
});

test('withRetry does not retry permanent errors', async () => {
  let calls = 0;
  const fn = async () => { calls++; throw Object.assign(new Error('gone'), { status: 404 }); };
  await expect(withRetry(fn, { retries: 3, baseDelayMs: 1, timeoutMs: 1000 })).rejects.toThrow('gone');
  expect(calls).toBe(1);
});

test('withRetry times out a hung call', async () => {
  const fn = () => new Promise(() => {});
  await expect(withRetry(fn, { retries: 0, baseDelayMs: 1, timeoutMs: 20 })).rejects.toThrow(/timeout/);
});

test('seedGeoIfEmpty fills flags/geography once', async () => {
  const first = await seedGeoIfEmpty(pool);
  expect(first.inserted).toBeGreaterThan(300);
  const second = await seedGeoIfEmpty(pool);
  expect(second).toEqual({ inserted: 0, skipped: 0, ran: false });
});
