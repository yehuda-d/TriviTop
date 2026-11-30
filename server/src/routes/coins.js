const { Router } = require('express');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { withTransaction } = require('../services/tx');
const { applyCoins } = require('../services/coins');
const { applyDiamonds, InsufficientDiamondsError } = require('../services/diamonds');
const { consumeReward, todayCounts, AdNotVerifiedError } = require('../services/adRewards');
const { TODAY_IL } = require('../services/israelDate');

const router = Router();
router.use(requireUser);

class CoinsError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

async function loadCfg() {
  const cfg = {};
  for (const k of ['coin_refill_to', 'coins_per_ad', 'coin_ads_per_day', 'diamonds_to_coins']) cfg[k] = await getConfig(k);
  return cfg;
}

// Where the player's coins can come from right now.
async function coinState(client, userId, cfg) {
  const { rows: [u] } = await client.query(
    `SELECT *, (last_coin_refill IS DISTINCT FROM ${TODAY_IL}) AS refill_today FROM users WHERE id = $1`, [userId]);
  const { used } = await todayCounts(client, userId, 'coins');
  return {
    user: publicUser(u),
    refill: { available: u.refill_today && u.coins < cfg.coin_refill_to, to: cfg.coin_refill_to },
    ads: { left: Math.max(0, cfg.coin_ads_per_day - used), coins: cfg.coins_per_ad },
    convert: cfg.diamonds_to_coins,
  };
}

async function run(req, res, action) {
  const cfg = await loadCfg();
  try {
    res.json(await withTransaction(async (client) => {
      await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      if (action) await action(client, cfg);
      return coinState(client, req.user.id, cfg);
    }));
  } catch (err) {
    if (err instanceof CoinsError) return res.status(err.status).json({ error: err.code });
    if (err instanceof InsufficientDiamondsError) return res.status(402).json({ error: 'insufficient_diamonds' });
    if (err instanceof AdNotVerifiedError) return res.status(402).json({ error: 'ad_not_verified' });
    throw err;
  }
}

router.get('/', (req, res) => run(req, res, null));

// Once a day (Israel date): top the balance up to coin_refill_to.
router.post('/refill', (req, res) => run(req, res, async (client, cfg) => {
  const { rows: [u] } = await client.query(
    `SELECT coins, last_coin_refill IS DISTINCT FROM ${TODAY_IL} AS ok FROM users WHERE id = $1`, [req.user.id]);
  if (!u.ok || u.coins >= cfg.coin_refill_to) throw new CoinsError(409, 'refill_unavailable');
  await applyCoins(client, req.user.id, cfg.coin_refill_to - u.coins, 'refill');
  await client.query(`UPDATE users SET last_coin_refill = ${TODAY_IL} WHERE id = $1`, [req.user.id]);
}));

router.post('/convert', (req, res) => run(req, res, async (client, cfg) => {
  await applyDiamonds(client, req.user.id, -cfg.diamonds_to_coins.diamonds, 'convert_to_coins');
  await applyCoins(client, req.user.id, cfg.diamonds_to_coins.coins, 'convert');
}));

router.post('/ad', (req, res) => run(req, res, async (client, cfg) => {
  const rewardId = req.body && req.body.rewardId;
  await consumeReward(client, req.user.id, rewardId, 'coins');
  await applyCoins(client, req.user.id, cfg.coins_per_ad, 'ad', rewardId);
}));

module.exports = router;
