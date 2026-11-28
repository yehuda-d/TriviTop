const { getConfig } = require('../config');
const { TODAY_IL, dateIL } = require('./israelDate');

class DailyLimitError extends Error { constructor() { super('daily ad limit'); this.name = 'DailyLimitError'; } }
class AdNotVerifiedError extends Error { constructor() { super('ad not verified'); this.name = 'AdNotVerifiedError'; } }

const PURPOSES = ['hint', 'skip', 'reveal', 'wheel', 'diamonds', 'duel_entry'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// No-ads users skip the video: their reward is granted immediately (same daily limit applies).
async function createIntent(client, user, purpose, ref = null) {
  const limit = await getConfig('rewarded_daily_limit');
  const { rows: [{ n }] } = await client.query(
    `SELECT count(*)::int AS n FROM ad_rewards
     WHERE user_id = $1 AND status <> 'pending' AND ${dateIL('created_at')} = ${TODAY_IL}`, [user.id]);
  if (n >= limit) throw new DailyLimitError();
  const granted = user.no_ads === true;
  const { rows: [row] } = await client.query(
    `INSERT INTO ad_rewards (user_id, purpose, ref, status, granted_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'granted' THEN now() END) RETURNING id`,
    [user.id, purpose, ref, granted ? 'granted' : 'pending']);
  return { rewardId: row.id, granted };
}

// Idempotent per AdMob transaction id. Returns false if the reward cannot be granted.
async function grantReward(client, rewardId, transactionId) {
  if (!UUID_RE.test(rewardId || '') || !transactionId) return false;
  const upd = await client.query(
    `UPDATE ad_rewards SET status = 'granted', granted_at = now(), ssv_transaction_id = $2
     WHERE id = $1 AND status = 'pending' RETURNING id`, [rewardId, transactionId]);
  if (upd.rowCount) return true;
  const { rows } = await client.query('SELECT 1 FROM ad_rewards WHERE id = $1 AND ssv_transaction_id = $2', [rewardId, transactionId]);
  return rows.length > 0;
}

async function consumeReward(client, userId, rewardId, purpose) {
  if (!UUID_RE.test(rewardId || '')) throw new AdNotVerifiedError();
  const { rowCount } = await client.query(
    `UPDATE ad_rewards SET status = 'consumed', consumed_at = now()
     WHERE id = $1 AND user_id = $2 AND purpose = $3 AND status = 'granted'`, [rewardId, userId, purpose]);
  if (!rowCount) throw new AdNotVerifiedError();
}

module.exports = { PURPOSES, createIntent, grantReward, consumeReward, DailyLimitError, AdNotVerifiedError };
