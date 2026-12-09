const { Router } = require('express');
const pool = require('../db');
const { requireUser } = require('../auth');

const router = Router();
router.use(requireUser);

const PER_DAY = 5;

// Free-text feedback from the profile screen (bugs, ideas). Read it in the database.
router.post('/', async (req, res) => {
  const { message, appVersion, device } = req.body || {};
  const text = typeof message === 'string' ? message.trim() : '';
  if (text.length < 2 || text.length > 2000) return res.status(400).json({ error: 'invalid_feedback' });
  const { rows: [c] } = await pool.query(
    `SELECT count(*)::int AS n FROM feedback WHERE user_id = $1 AND created_at > now() - interval '1 day'`, [req.user.id]);
  if (c.n >= PER_DAY) return res.status(429).json({ error: 'feedback_limit' });
  const short = v => (typeof v === 'string' ? v.slice(0, 100) : null);
  await pool.query('INSERT INTO feedback (user_id, message, app_version, device) VALUES ($1, $2, $3, $4)',
    [req.user.id, text, short(appVersion), short(device)]);
  res.status(201).json({ ok: true });
});

module.exports = router;
