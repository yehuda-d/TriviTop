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
