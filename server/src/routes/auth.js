const crypto = require('crypto');
const { Router } = require('express');
const pool = require('../db');
const { createToken, hashToken, publicUser } = require('../auth');
const { applyDiamonds } = require('../services/diamonds');
const { applyCoins } = require('../services/coins');
const { getConfig } = require('../config');

const router = Router();

router.post('/guest', async (req, res) => {
  const token = createToken();
  const nickname = `שחקן${crypto.randomInt(1000, 10000)}`;
  const startDiamonds = await getConfig('start_diamonds');
  const startCoins = await getConfig('start_coins');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'INSERT INTO users (token_hash, nickname) VALUES ($1, $2) RETURNING *',
      [hashToken(token), nickname]
    );
    const user = rows[0];
    user.diamonds = await applyDiamonds(client, user.id, startDiamonds, 'signup');
    user.coins = await applyCoins(client, user.id, startCoins, 'signup');
    await client.query('COMMIT');
    res.status(201).json({ token, user: publicUser(user) });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});



// --- Google sign-in: link the current guest, or let the player choose on conflict (spec 10) ---
const { requireUser: requireUserForGoogle } = require('../auth');
const googleAuth = require('../services/googleAuth');
const { withTransaction } = require('../services/tx');

async function googleSub(req, res) {
  const { idToken } = req.body || {};
  if (typeof idToken !== 'string' || !idToken) { res.status(400).json({ error: 'invalid_request' }); return null; }
  try {
    return (await googleAuth.verifyGoogleIdToken(idToken)).sub;
  } catch {
    res.status(401).json({ error: 'invalid_google_token' });
    return null;
  }
}

router.post('/google', requireUserForGoogle, async (req, res) => {
  const sub = await googleSub(req, res);
  if (!sub) return;
  const { rows: [owner] } = await pool.query('SELECT * FROM users WHERE google_id = $1', [sub]);
  if (owner && owner.id !== req.user.id) {
    const { nickname, avatar, diamonds, xp } = owner;
    return res.status(409).json({ error: 'google_conflict', other: { nickname, avatar, diamonds, xp } });
  }
  const { rows: [u] } = await pool.query('UPDATE users SET google_id = $2 WHERE id = $1 RETURNING *', [req.user.id, sub]);
  res.json({ linked: true, user: publicUser(u) });
});

router.post('/google/resolve', requireUserForGoogle, async (req, res) => {
  const { keep } = req.body || {};
  if (!['current', 'other'].includes(keep)) return res.status(400).json({ error: 'invalid_request' });
  const sub = await googleSub(req, res);
  if (!sub) return;
  const out = await withTransaction(async (client) => {
    const { rows: [owner] } = await client.query('SELECT * FROM users WHERE google_id = $1 FOR UPDATE', [sub]);
    if (keep === 'current' || !owner || owner.id === req.user.id) {
      await client.query('UPDATE users SET google_id = NULL WHERE google_id = $1 AND id <> $2', [sub, req.user.id]);
      const { rows: [u] } = await client.query('UPDATE users SET google_id = $2 WHERE id = $1 RETURNING *', [req.user.id, sub]);
      return { user: publicUser(u) };
    }
    // Switch to the saved profile: issue it a fresh token; the current guest is left orphaned.
    const token = createToken();
    const { rows: [u] } = await client.query('UPDATE users SET token_hash = $2 WHERE id = $1 RETURNING *', [owner.id, hashToken(token)]);
    return { token, user: publicUser(u) };
  });
  res.json(out);
});

module.exports = router;
