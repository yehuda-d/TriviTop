class InsufficientCoinsError extends Error {
  constructor() {
    super('Insufficient coins');
    this.name = 'InsufficientCoinsError';
  }
}

// Same contract as applyDiamonds: call with a pg client (inside the caller's transaction when it matters).
async function applyCoins(client, userId, delta, reason, ref = null) {
  let rows;
  try {
    ({ rows } = await client.query('UPDATE users SET coins = coins + $2 WHERE id = $1 RETURNING coins', [userId, delta]));
  } catch (err) {
    if (err.code === '23514') throw new InsufficientCoinsError();
    throw err;
  }
  if (!rows.length) throw new Error(`User ${userId} not found`);
  await client.query('INSERT INTO coin_transactions (user_id, delta, reason, ref) VALUES ($1, $2, $3, $4)', [userId, delta, reason, ref]);
  return rows[0].coins;
}

module.exports = { applyCoins, InsufficientCoinsError };
