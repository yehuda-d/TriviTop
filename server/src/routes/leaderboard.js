const { Router } = require('express');
const pool = require('../db');
const { requireUser } = require('../auth');
const { WEEK_START_IL } = require('../services/points');

const TOP = 100;
const router = Router();
router.use(requireUser);

// period=week (default; resets Sunday 00:00 Israel time) or all. Top 100 plus the caller's own rank.
router.get('/', async (req, res) => {
  const period = req.query.period === 'all' ? 'all' : 'week';
  const base = period === 'all'
    ? 'SELECT id AS user_id, nickname, avatar, xp AS points FROM users WHERE xp > 0'
    : `SELECT u.id AS user_id, u.nickname, u.avatar, w.points FROM weekly_points w JOIN users u ON u.id = w.user_id
       WHERE w.week_start = ${WEEK_START_IL} AND w.points > 0`;
  const ranked = `SELECT b.*, RANK() OVER (ORDER BY points DESC)::int AS rank FROM (${base}) b`;
  const { rows: top } = await pool.query(`${ranked} ORDER BY points DESC, user_id LIMIT ${TOP}`);
  const { rows: [me] } = await pool.query(`SELECT rank, points FROM (${ranked}) r WHERE user_id = $1`, [req.user.id]);
  res.json({
    period,
    top: top.map(r => ({ rank: r.rank, nickname: r.nickname, avatar: r.avatar, points: r.points, isMe: r.user_id === req.user.id })),
    me: me ? { rank: me.rank, points: me.points } : { rank: null, points: 0 },
  });
});

module.exports = router;
