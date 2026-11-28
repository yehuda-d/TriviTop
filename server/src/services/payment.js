const { applyDiamonds, InsufficientDiamondsError } = require('./diamonds');
const { consumeReward, AdNotVerifiedError } = require('./adRewards');

class PaymentError extends Error {
  constructor(status, code) { super(code); this.name = 'PaymentError'; this.status = status; this.code = code; }
}

// Charges the user for a paid action inside the caller's transaction. Returns the updated user row.
async function payForAction(client, user, { cost, payWith, rewardId, purpose, ref }) {
  if (payWith === 'diamonds') {
    try {
      await applyDiamonds(client, user.id, -cost, purpose, ref);
    } catch (err) {
      if (err instanceof InsufficientDiamondsError) throw new PaymentError(402, 'insufficient_diamonds');
      throw err;
    }
  } else if (payWith === 'token') {
    const { rowCount } = await client.query(
      'UPDATE users SET free_hints = free_hints - 1 WHERE id = $1 AND free_hints > 0', [user.id]);
    if (!rowCount) throw new PaymentError(402, 'no_tokens');
  } else if (payWith === 'ad') {
    try {
      await consumeReward(client, user.id, rewardId, purpose);
    } catch (err) {
      if (err instanceof AdNotVerifiedError) throw new PaymentError(402, 'ad_not_verified');
      throw err;
    }
  } else {
    throw new PaymentError(400, 'invalid_request');
  }
  const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [user.id]);
  return u;
}

module.exports = { payForAction, PaymentError };
