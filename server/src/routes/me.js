const { Router } = require('express');
const pool = require('../db');
const { AVATARS, publicUser, requireUser } = require('../auth');
const { avatarUnlocked } = require('../avatars');
const { isPushToken, saveToken } = require('../services/push');

const router = Router();
router.use(requireUser);

router.get('/', (req, res) => {
  res.json(publicUser(req.user));
});

// The device's Expo push token (duel invites from past opponents).
router.post('/push-token', async (req, res) => {
  const { token, build } = req.body || {};
  if (!isPushToken(token)) return res.status(400).json({ error: 'invalid_token' });
  await saveToken(req.user.id, token, Number.isInteger(build) && build > 0 && build < 1e6 ? build : null);
  res.status(204).end();
});

// Notifications switched off on the device.
router.delete('/push-token', async (req, res) => {
  const { token } = req.body || {};
  if (!isPushToken(token)) return res.status(400).json({ error: 'invalid_token' });
  await pool.query('DELETE FROM push_tokens WHERE token = $1 AND user_id = $2', [token, req.user.id]);
  res.status(204).end();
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
    // Keeping the current avatar is always fine, even if it is now above the player's points.
    if (avatar !== req.user.avatar && !avatarUnlocked(avatar, req.user.xp)) return res.status(403).json({ error: 'avatar_locked' });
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
