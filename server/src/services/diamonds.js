class InsufficientDiamondsError extends Error {
  constructor() {
    super('Insufficient diamonds');
    this.name = 'InsufficientDiamondsError';
  }
}

// Must be called with a pg client (inside the caller's transaction when atomicity matters).
async function applyDiamonds(client, userId, delta, reason, ref = null) {
  let rows;
  try {
    ({ rows } = await client.query(
      'UPDATE users SET diamonds = diamonds + $2 WHERE id = $1 RETURNING diamonds',
      [userId, delta]
    ));
  } catch (err) {
    if (err.code === '23514') throw new InsufficientDiamondsError();
    throw err;
  }
  if (!rows.length) throw new Error(`User ${userId} not found`);
  await client.query(
    'INSERT INTO diamond_transactions (user_id, delta, reason, ref) VALUES ($1, $2, $3, $4)',
    [userId, delta, reason, ref]
  );
  return rows[0].diamonds;
}

module.exports = { applyDiamonds, InsufficientDiamondsError };
