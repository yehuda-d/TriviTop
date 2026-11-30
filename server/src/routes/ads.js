const { Router } = require('express');
const pool = require('../db');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const ssv = require('../services/ssv');
const { applyDiamonds } = require('../services/diamonds');
const { PURPOSES, createIntent, grantReward, consumeReward, DailyLimitError, AdNotVerifiedError } = require('../services/adRewards');
const { withTransaction } = require('../services/tx');

const router = Router();

const adLimits = async () => ({ daily: await getConfig('rewarded_daily_limit'), coins: await getConfig('coin_ads_per_day') });

// Called by Google (AdMob server-side verification) — public, authenticated by signature.
// Any validly signed callback is acknowledged with 200 (Google retries / AdMob "Verify URL" expects it);
// a reward is granted only when the signed ad_unit is ours and the signed custom_data names a pending reward.
router.get('/ssv', async (req, res) => {
  const raw = req.originalUrl.split('?')[1] || '';
  let fields;
  try {
    fields = await ssv.verifySsv(raw);
  } catch {
    return res.status(400).end();
  }
  if (ssv.isOurAdUnit(fields.adUnit) && fields.customData) {
    const limits = await adLimits();
    await withTransaction(client => grantReward(client, fields.customData, fields.transactionId, limits));
  }
  res.status(200).end();
});

router.use(requireUser);

router.post('/intent', async (req, res) => {
  const { purpose, ref } = req.body || {};
  if (!PURPOSES.includes(purpose)) return res.status(400).json({ error: 'invalid_request' });
  try {
    const limits = await adLimits();
    res.status(201).json(await withTransaction(client => createIntent(client, req.user, purpose, ref == null ? null : String(ref), limits)));
  } catch (err) {
    if (err instanceof DailyLimitError) return res.status(429).json({ error: 'daily_limit' });
    throw err;
  }
});

// Development/testing with test ad units (which never trigger SSV). Must be off in production.
router.post('/:id/dev-grant', async (req, res) => {
  if (process.env.ADS_TRUST_CLIENT !== 'true') return res.status(404).end();
  const { rowCount } = await pool.query(
    "UPDATE ad_rewards SET status = 'granted', granted_at = now() WHERE id = $1 AND user_id = $2 AND status = 'pending'",
    [req.params.id, req.user.id]).catch(() => ({ rowCount: 0 }));
  res.status(rowCount ? 204 : 404).end();
});

router.post('/reward-diamonds', async (req, res) => {
  const amount = await getConfig('rewarded_diamonds');
  try {
    const user = await withTransaction(async (client) => {
      await consumeReward(client, req.user.id, req.body && req.body.rewardId, 'diamonds');
      await applyDiamonds(client, req.user.id, amount, 'ad', req.body.rewardId);
      const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
      return u;
    });
    res.json({ user: publicUser(user) });
  } catch (err) {
    if (err instanceof AdNotVerifiedError) return res.status(402).json({ error: 'ad_not_verified' });
    throw err;
  }
});

module.exports = router;
