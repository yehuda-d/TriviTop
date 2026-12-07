const { Router } = require('express');
const pool = require('../db');
const { publicUser, requireUser } = require('../auth');
const { BY_KEY, listAchievements, loadStats } = require('../achievements');
const { applyDiamonds } = require('../services/diamonds');
const { withTransaction } = require('../services/tx');

const router = Router();
router.use(requireUser);

router.get('/', async (req, res) => {
  const list = await listAchievements(pool, req.user.id);
  res.json({ achievements: list, unclaimed: list.filter(a => a.done && !a.claimed).length });
});

router.post('/:key/claim', async (req, res) => {
  const a = BY_KEY.get(req.params.key);
  if (!a) return res.status(404).json({ error: 'not_found' });
  const out = await withTransaction(async (client) => {
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
    const stats = await loadStats(client, req.user.id);
    if (stats[a.stat] < a.goal) return { status: 400, body: { error: 'achievement_not_done' } };
    const { rowCount } = await client.query(
      'INSERT INTO user_achievements (user_id, key) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, a.key]);
    if (!rowCount) return { status: 409, body: { error: 'already_claimed' } };
    await applyDiamonds(client, req.user.id, a.diamonds, 'achievement', a.key);
    const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    return { status: 200, body: { diamonds: a.diamonds, user: publicUser(u) } };
  });
  res.status(out.status).json(out.body);
});

module.exports = router;
