const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const { applyCoins, InsufficientCoinsError } = require('../src/services/coins');
const { DEFAULTS } = require('../src/config');

beforeEach(resetDb);
afterAll(closeDb);

test('new guests start with 100 coins and see them on their profile', async () => {
  const res = await request(app).post('/api/auth/guest');
  expect(res.body.user.coins).toBe(100);
  const tx = await pool.query("SELECT delta FROM coin_transactions WHERE user_id = $1 AND reason = 'signup'", [res.body.user.id]);
  expect(tx.rows).toEqual([{ delta: 100 }]);
});

test('applyCoins refuses to go below zero', async () => {
  const { user } = await createUser();
  await expect(applyCoins(pool, user.id, -1, 'test')).rejects.toBeInstanceOf(InsufficientCoinsError);
  expect(await applyCoins(pool, user.id, 20, 'test')).toBe(20);
});

test('the wheel includes coin prizes that credit coins', async () => {
  expect(DEFAULTS.wheel_prizes.filter(p => p.type === 'coins').length).toBeGreaterThan(0);
  expect(DEFAULTS.wheel_prizes.reduce((s, p) => s + p.weight, 0)).toBe(100);
  const { user, token } = await createUser();
  const coinIndex = DEFAULTS.wheel_prizes.findIndex(p => p.type === 'coins');
  const before = DEFAULTS.wheel_prizes.slice(0, coinIndex).reduce((s, p) => s + p.weight, 0);
  const spy = jest.spyOn(Math, 'random').mockReturnValue((before + 0.5) / 100);
  const res = await request(app).post('/api/wheel/spin').set('Authorization', `Bearer ${token}`).send({ payWith: 'free' });
  spy.mockRestore();
  expect(res.body.prize.type).toBe('coins');
  expect(res.body.user.coins).toBe(DEFAULTS.wheel_prizes[coinIndex].amount);
  const { rows: [u] } = await pool.query('SELECT coins FROM users WHERE id = $1', [user.id]);
  expect(u.coins).toBe(DEFAULTS.wheel_prizes[coinIndex].amount);
});
