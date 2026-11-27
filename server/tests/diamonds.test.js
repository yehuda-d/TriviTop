const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const { applyDiamonds, InsufficientDiamondsError } = require('../src/services/diamonds');

beforeEach(resetDb);
afterAll(closeDb);

test('applyDiamonds refuses to go below zero and leaves balance unchanged', async () => {
  const { user } = await createUser({ diamonds: 100 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await expect(applyDiamonds(client, user.id, -150, 'test')).rejects.toBeInstanceOf(InsufficientDiamondsError);
    await client.query('ROLLBACK');
  } finally {
    client.release();
  }
  const { rows } = await pool.query('SELECT diamonds FROM users WHERE id = $1', [user.id]);
  expect(rows[0].diamonds).toBe(100);
});

test('applyDiamonds returns new balance and logs a transaction', async () => {
  const { user } = await createUser({ diamonds: 10 });
  const client = await pool.connect();
  try {
    expect(await applyDiamonds(client, user.id, 5, 'quiz', 'abc')).toBe(15);
  } finally {
    client.release();
  }
  const tx = await pool.query("SELECT delta, ref FROM diamond_transactions WHERE user_id = $1 AND reason = 'quiz'", [user.id]);
  expect(tx.rows).toEqual([{ delta: 5, ref: 'abc' }]);
});
