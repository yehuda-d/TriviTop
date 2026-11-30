const { pool, resetDb, closeDb } = require('./helpers/db');
const { getConfig, clearConfigCache } = require('../src/config');

beforeEach(async () => { await resetDb(); await pool.query("DELETE FROM config WHERE key = 'start_diamonds'"); clearConfigCache(); });
afterAll(closeDb);

test('falls back to default when row is absent', async () => {
  expect(await getConfig('start_diamonds')).toBe(100);
});

test('reads value from the config table', async () => {
  await pool.query("INSERT INTO config (key, value) VALUES ('start_diamonds', '150')");
  clearConfigCache();
  expect(await getConfig('start_diamonds')).toBe(150);
});

test('rejects unknown keys', async () => {
  await expect(getConfig('nope')).rejects.toThrow();
});

test('economy config defaults', async () => {
  clearConfigCache();
  expect(await getConfig('skip_limit')).toBe(1);
  expect(await getConfig('interstitial_min_levels')).toBe(5);
  const prizes = await getConfig('wheel_prizes');
  expect(prizes).toHaveLength(9);
  expect(prizes.reduce((s, p) => s + p.weight, 0)).toBe(100);
});

test('economy columns exist', async () => {
  const { rows } = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'users'");
  const cols = rows.map(r => r.column_name);
  expect(cols).toEqual(expect.arrayContaining(['no_ads', 'free_hints', 'daily_streak', 'last_daily_claim', 'double_xp_until', 'quizzes_since_ad', 'last_interstitial_at']));
  const t = await pool.query("SELECT to_regclass('ad_rewards') AS a, to_regclass('wheel_spins') AS w, to_regclass('purchases') AS p");
  expect(t.rows[0]).toEqual({ a: 'ad_rewards', w: 'wheel_spins', p: 'purchases' });
});
