const crypto = require('crypto');
const { Router } = require('express');
const pool = require('../db');
const { createToken, hashToken, publicUser } = require('../auth');
const { applyDiamonds } = require('../services/diamonds');
const { getConfig } = require('../config');

const router = Router();

router.post('/guest', async (req, res) => {
  const token = createToken();
  const nickname = `שחקן${crypto.randomInt(1000, 10000)}`;
  const startDiamonds = await getConfig('start_diamonds');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'INSERT INTO users (token_hash, nickname) VALUES ($1, $2) RETURNING *',
      [hashToken(token), nickname]
    );
    const user = rows[0];
    user.diamonds = await applyDiamonds(client, user.id, startDiamonds, 'signup');
    await client.query('COMMIT');
    res.status(201).json({ token, user: publicUser(user) });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

module.exports = router;
