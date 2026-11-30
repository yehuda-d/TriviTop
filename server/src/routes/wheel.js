const { Router } = require('express');
const pool = require('../db');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { withTransaction } = require('../services/tx');
const { applyDiamonds } = require('../services/diamonds');
const { applyCoins } = require('../services/coins');
const { payForAction, PaymentError } = require('../services/payment');
const { pickPrize, publicPrize } = require('../services/wheel');
const { TODAY_IL, dateIL } = require('../services/israelDate');

async function availability(client, userId, extra) {
  const { rows: [r] } = await client.query(
    `SELECT count(*) FILTER (WHERE kind = 'free')::int AS free, count(*) FILTER (WHERE kind = 'ad')::int AS ad
     FROM wheel_spins WHERE user_id = $1 AND ${dateIL('created_at')} = ${TODAY_IL}`, [userId]);
  return { freeAvailable: r.free === 0, extraSpinsLeft: Math.max(0, extra - r.ad) };
}

async function applyPrize(client, userId, prize) {
  if (prize.type === 'diamonds') await applyDiamonds(client, userId, prize.amount, 'wheel');
  else if (prize.type === 'coins') await applyCoins(client, userId, prize.amount, 'wheel');
  else if (prize.type === 'hint') await client.query('UPDATE users SET free_hints = free_hints + $2 WHERE id = $1', [userId, prize.amount]);
  else if (prize.type === 'double_xp') {
    await client.query(
      "UPDATE users SET double_xp_until = greatest(now(), coalesce(double_xp_until, now())) + make_interval(mins => $2) WHERE id = $1",
      [userId, prize.minutes]);
  }
}

const router = Router();
router.use(requireUser);

router.get('/', async (req, res) => {
  const prizes = (await getConfig('wheel_prizes')).map(publicPrize);
  res.json({ ...(await availability(pool, req.user.id, await getConfig('wheel_extra_spins'))), prizes });
});

router.post('/spin', async (req, res) => {
  const { payWith, rewardId } = req.body || {};
  if (!['free', 'ad'].includes(payWith)) return res.status(400).json({ error: 'invalid_request' });
  const prizes = await getConfig('wheel_prizes');
  const extra = await getConfig('wheel_extra_spins');
  try {
    const out = await withTransaction(async (client) => {
      await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      const avail = await availability(client, req.user.id, extra);
      if (payWith === 'free' && !avail.freeAvailable) return { status: 409, body: { error: 'no_free_spin' } };
      if (payWith === 'ad' && avail.extraSpinsLeft === 0) return { status: 409, body: { error: 'no_spins_left' } };
      if (payWith === 'ad') await payForAction(client, req.user, { payWith: 'ad', rewardId, purpose: 'wheel' });
      const { index, prize } = pickPrize(prizes);
      await applyPrize(client, req.user.id, prize);
      await client.query('INSERT INTO wheel_spins (user_id, kind, prize) VALUES ($1, $2, $3)', [req.user.id, payWith, JSON.stringify(prize)]);
      const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
      return { status: 200, body: { index, prize: publicPrize(prize), user: publicUser(u) } };
    });
    res.status(out.status).json(out.body);
  } catch (err) {
    if (err instanceof PaymentError) return res.status(err.status).json({ error: err.code });
    throw err;
  }
});

module.exports = router;
