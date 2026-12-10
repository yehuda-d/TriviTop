const { Router } = require('express');
const pool = require('../db');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { withTransaction } = require('../services/tx');
const { applyDiamonds } = require('../services/diamonds');
const { TODAY_IL } = require('../services/israelDate');

function previousDay(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Pure: streak grows by one per consecutive Israel day; after the last day of the bonus table
// the week starts over at day 1. A missed day also resets to day 1.
function dailyState({ daily_streak, last_claim }, today, bonus) {
  const max = bonus.length;
  if (last_claim === today) {
    const day = Math.min(Math.max(daily_streak, 1), max);
    return { available: false, streakDay: day, amount: bonus[day - 1] };
  }
  const day = last_claim === previousDay(today) ? (daily_streak % max) + 1 : 1;
  return { available: true, streakDay: day, amount: bonus[day - 1] };
}

async function loadState(client, userId, bonus, lock = false) {
  const { rows: [r] } = await client.query(
    `SELECT daily_streak, to_char(last_daily_claim, 'YYYY-MM-DD') AS last_claim, to_char(${TODAY_IL}, 'YYYY-MM-DD') AS today
     FROM users WHERE id = $1 ${lock ? 'FOR UPDATE' : ''}`, [userId]);
  return { state: dailyState(r, r.today, bonus), today: r.today };
}

const router = Router();
router.use(requireUser);

router.get('/', async (req, res) => {
  res.json((await loadState(pool, req.user.id, await getConfig('daily_bonus'))).state);
});

router.post('/claim', async (req, res) => {
  const bonus = await getConfig('daily_bonus');
  const out = await withTransaction(async (client) => {
    const { state, today } = await loadState(client, req.user.id, bonus, true);
    if (!state.available) return null;
    await client.query('UPDATE users SET daily_streak = $2, last_daily_claim = $3 WHERE id = $1', [req.user.id, state.streakDay, today]);
    await applyDiamonds(client, req.user.id, state.amount, 'daily', today);
    const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    return { amount: state.amount, streakDay: state.streakDay, user: publicUser(u) };
  });
  if (!out) return res.status(409).json({ error: 'already_claimed' });
  res.json(out);
});

module.exports = router;
module.exports.dailyState = dailyState;
