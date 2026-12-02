const { TODAY_IL, dateIL } = require('./israelDate');

class DailyLimitError extends Error { constructor() { super('daily ad limit'); this.name = 'DailyLimitError'; } }
class AdNotVerifiedError extends Error { constructor() { super('ad not verified'); this.name = 'AdNotVerifiedError'; } }

const PURPOSES = ['hint', 'skip', 'reveal', 'wheel', 'diamonds', 'duel_entry', 'revive', 'free_game', 'coins'];
// Purposes outside the daily ad limit (extra free-play games: as many videos as the player wants).
const UNLIMITED = ['free_game'];
// Purposes with their own daily limit, outside the shared one (coin videos: a few a day).
const SEPARATE = ['coins'];

// limits: a number (the shared daily limit) or { daily, coins }.
function limitFor(limits, purpose) {
  if (typeof limits === 'number') return limits;
  return SEPARATE.includes(purpose) ? limits[purpose] : limits.daily;
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Abandoned ads leave pending intents; allow some slack before refusing new ones.
const PENDING_SLACK = 2;

async function todayCounts(client, userId, purpose) {
  const separate = SEPARATE.includes(purpose);
  const { rows: [r] } = await client.query(
    `SELECT count(*)::int AS total, count(*) FILTER (WHERE status <> 'pending')::int AS used
     FROM ad_rewards WHERE user_id = $1 AND ${separate ? 'purpose = $2' : 'purpose <> ALL($2)'}
       AND ${dateIL('created_at')} = ${TODAY_IL}`,
    [userId, separate ? purpose : [...UNLIMITED, ...SEPARATE]]);
  return r;
}

// Must run inside a transaction: the user row lock serialises concurrent intents (no limit races).
// No-ads users skip the video: their reward is granted immediately (same daily limit applies).
// `limit` is read by the caller before the transaction (config reads need their own pool connection).
async function createIntent(client, user, purpose, ref, limits) {
  const limit = limitFor(limits, purpose);
  const { rows: [locked] } = await client.query('SELECT no_ads FROM users WHERE id = $1 FOR UPDATE', [user.id]);
  if (!UNLIMITED.includes(purpose)) {
    const { total, used } = await todayCounts(client, user.id, purpose);
    if (used >= limit || total >= limit * PENDING_SLACK) throw new DailyLimitError();
  }
  const granted = locked.no_ads === true;
  const { rows: [row] } = await client.query(
    `INSERT INTO ad_rewards (user_id, purpose, ref, status, granted_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'granted' THEN now() END) RETURNING id`,
    [user.id, purpose, ref, granted ? 'granted' : 'pending']);
  return { rewardId: row.id, granted };
}

// Idempotent per AdMob transaction id; refuses once the owner reached today's limit.
// Must run inside a transaction (locks the owner row).
async function grantReward(client, rewardId, transactionId, limits) {
  if (!UUID_RE.test(rewardId || '') || !transactionId) return false;
  const { rows: [reward] } = await client.query('SELECT user_id, purpose, status, ssv_transaction_id FROM ad_rewards WHERE id = $1', [rewardId]);
  if (!reward) return false;
  if (reward.status !== 'pending') return reward.ssv_transaction_id === transactionId;
  await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [reward.user_id]);
  if (!UNLIMITED.includes(reward.purpose)) {
    const { used } = await todayCounts(client, reward.user_id, reward.purpose);
    if (used >= limitFor(limits, reward.purpose)) return false;
  }
  const upd = await client.query(
    `UPDATE ad_rewards SET status = 'granted', granted_at = now(), ssv_transaction_id = $2
     WHERE id = $1 AND status = 'pending' RETURNING id`, [rewardId, transactionId]);
  return upd.rowCount === 1;
}

async function consumeReward(client, userId, rewardId, purpose) {
  if (!UUID_RE.test(rewardId || '')) throw new AdNotVerifiedError();
  const { rowCount } = await client.query(
    `UPDATE ad_rewards SET status = 'consumed', consumed_at = now()
     WHERE id = $1 AND user_id = $2 AND purpose = $3 AND status = 'granted'`, [rewardId, userId, purpose]);
  if (!rowCount) throw new AdNotVerifiedError();
}

module.exports = { PURPOSES, todayCounts, createIntent, grantReward, consumeReward, DailyLimitError, AdNotVerifiedError };
