const crypto = require('crypto');
const pool = require('./db');

const { AVATARS } = require('./avatars');

function createToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function publicUser(row) {
  return {
    id: row.id, nickname: row.nickname, avatar: row.avatar, diamonds: row.diamonds, xp: row.xp,
    noAds: row.no_ads === true, freeHints: row.free_hints || 0, coins: row.coins || 0,
    // Every response that returns the player says whether Google is linked, so the app never forgets it.
    linked: Boolean(row.google_id),
  };
}

async function requireUser(req, res, next) {
  const match = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
  if (!match) return res.status(401).json({ error: 'unauthorized' });
  const { rows } = await pool.query('SELECT * FROM users WHERE token_hash = $1', [hashToken(match[1])]);
  if (!rows.length) return res.status(401).json({ error: 'unauthorized' });
  req.user = rows[0];
  next();
}

module.exports = { AVATARS, createToken, hashToken, publicUser, requireUser };
