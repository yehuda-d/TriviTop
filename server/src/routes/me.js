const { Router } = require('express');
const pool = require('../db');
const { AVATARS, publicUser, requireUser } = require('../auth');

const router = Router();
router.use(requireUser);

router.get('/', (req, res) => {
  res.json({ ...publicUser(req.user), linked: Boolean(req.user.google_id) });
});

router.patch('/', async (req, res) => {
  const { nickname, avatar } = req.body || {};
  const updates = {};
  if (nickname !== undefined) {
    const trimmed = typeof nickname === 'string' ? nickname.trim() : '';
    if (trimmed.length < 2 || trimmed.length > 16) return res.status(400).json({ error: 'invalid_nickname' });
    updates.nickname = trimmed;
  }
  if (avatar !== undefined) {
    if (!AVATARS.includes(avatar)) return res.status(400).json({ error: 'invalid_avatar' });
    updates.avatar = avatar;
  }
  const { rows } = await pool.query(
    'UPDATE users SET nickname = COALESCE($2, nickname), avatar = COALESCE($3, avatar) WHERE id = $1 RETURNING *',
    [req.user.id, updates.nickname ?? null, updates.avatar ?? null]
  );
  res.json(publicUser(rows[0]));
});

// Deletes the account and, through ON DELETE CASCADE, every row that belongs to it.
router.delete('/', async (req, res) => {
  await pool.query('DELETE FROM users WHERE id = $1', [req.user.id]);
  res.status(204).end();
});

module.exports = router;
