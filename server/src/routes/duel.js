const { Router } = require('express');
const pool = require('../db');
const { requireUser } = require('../auth');

const router = Router();
router.use(requireUser);

// People the player has dueled (humans only), most recent first, with the head-to-head record.
// "reachable": they have a device that can get a push invite.
router.get('/recent', async (req, res) => {
  const { rows } = await pool.query(
    `WITH d AS (
       SELECT CASE WHEN player_a = $1 THEN player_b ELSE player_a END AS opp, winner, finished_at
       FROM duels
       WHERE (player_a = $1 OR player_b = $1) AND player_b IS NOT NULL AND status = 'finished'
     )
     SELECT u.id, u.nickname, u.avatar,
       count(*) FILTER (WHERE d.winner = $1)::int AS wins,
       count(*) FILTER (WHERE d.winner = u.id)::int AS losses,
       max(d.finished_at) AS last,
       EXISTS (SELECT 1 FROM push_tokens t WHERE t.user_id = u.id) AS reachable
     FROM d JOIN users u ON u.id = d.opp
     GROUP BY u.id
     ORDER BY last DESC
     LIMIT 10`, [req.user.id]);
  res.json({ opponents: rows.map(({ last, ...r }) => r) });
});

module.exports = router;
