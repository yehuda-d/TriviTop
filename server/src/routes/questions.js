const { Router } = require('express');
const pool = require('../db');
const { requireUser } = require('../auth');

const REPORT_REASONS = ['wrong_answer', 'unclear'];
const DEACTIVATE_AT = 3;

const router = Router();
router.use(requireUser);

router.post('/:id/report', async (req, res) => {
  const id = Number(req.params.id);
  const { reason } = req.body || {};
  if (!Number.isInteger(id) || !REPORT_REASONS.includes(reason)) return res.status(400).json({ error: 'invalid_request' });
  const { rows } = await pool.query('SELECT 1 FROM questions WHERE id = $1', [id]);
  if (!rows.length) return res.status(404).json({ error: 'not_found' });
  const dup = await pool.query('SELECT 1 FROM question_reports WHERE user_id = $1 AND question_id = $2', [req.user.id, id]);
  if (dup.rows.length) return res.status(204).end();
  await pool.query('INSERT INTO question_reports (user_id, question_id, reason) VALUES ($1, $2, $3)', [req.user.id, id, reason]);
  await pool.query(
    'UPDATE questions SET reports_count = reports_count + 1, is_active = (reports_count + 1 < $2) AND is_active WHERE id = $1',
    [id, DEACTIVATE_AT]);
  res.status(204).end();
});

module.exports = router;
