const { Router } = require('express');
const pool = require('../db');
const { requireUser } = require('../auth');

const REPORT_REASONS = ['wrong_answer', 'unclear', 'answer_in_question'];
const DEACTIVATE_AT = 3;

const router = Router();
router.use(requireUser);

router.post('/:id/report', async (req, res) => {
  const id = Number(req.params.id);
  const { reason } = req.body || {};
  if (!Number.isInteger(id) || !REPORT_REASONS.includes(reason)) return res.status(400).json({ error: 'invalid_request' });
  // Only questions the player was actually served can be reported.
  const seen = await pool.query('SELECT 1 FROM user_seen_questions WHERE user_id = $1 AND question_id = $2', [req.user.id, id]);
  if (!seen.rows.length) return res.status(403).json({ error: 'not_seen' });
  const ins = await pool.query(
    'INSERT INTO question_reports (user_id, question_id, reason) VALUES ($1, $2, $3) ON CONFLICT (user_id, question_id) DO NOTHING',
    [req.user.id, id, reason]);
  if (ins.rowCount === 1) {
    await pool.query(
      'UPDATE questions SET reports_count = reports_count + 1, is_active = (reports_count + 1 < $2) AND is_active WHERE id = $1',
      [id, DEACTIVATE_AT]);
  }
  res.status(204).end();
});

module.exports = router;
