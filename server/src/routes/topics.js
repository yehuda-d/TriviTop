const { Router } = require('express');
const pool = require('../db');
const { getConfig } = require('../config');
const { publicUser, requireUser } = require('../auth');
const { applyDiamonds, InsufficientDiamondsError } = require('../services/diamonds');
const { listSpecialTopics } = require('../services/topics');
const { withTransaction } = require('../services/tx');

const router = Router();

// General topics only: special topics have their own list (older app versions would offer them unlocked).
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, slug, name_he AS name, icon FROM topics WHERE is_active AND NOT is_special ORDER BY sort'
  );
  res.json(rows);
});

router.get('/special', requireUser, async (req, res) => {
  res.json({ cost: await getConfig('special_topic_cost'), topics: await listSpecialTopics(pool, req.user.id) });
});

// Unlocks a special topic for good, for special_topic_cost diamonds.
router.post('/:id/unlock', requireUser, async (req, res) => {
  const topicId = Number(req.params.id);
  if (!Number.isInteger(topicId) || topicId <= 0) return res.status(400).json({ error: 'invalid_request' });
  const cost = await getConfig('special_topic_cost');
  try {
    const out = await withTransaction(async (client) => {
      await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      const topic = (await listSpecialTopics(client, req.user.id)).find(t => t.id === topicId);
      if (!topic) return { status: 404, body: { error: 'not_found' } };
      if (topic.unlocked) return { status: 409, body: { error: 'already_unlocked' } };
      if (!topic.ready) return { status: 400, body: { error: 'topic_not_ready' } };
      await applyDiamonds(client, req.user.id, -cost, 'topic_unlock', topic.slug);
      await client.query('INSERT INTO user_topics (user_id, topic_id) VALUES ($1, $2)', [req.user.id, topicId]);
      const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
      return { status: 200, body: { topic: { ...topic, unlocked: true }, user: publicUser(u) } };
    });
    res.status(out.status).json(out.body);
  } catch (err) {
    if (err instanceof InsufficientDiamondsError) return res.status(402).json({ error: 'insufficient_diamonds' });
    throw err;
  }
});

module.exports = router;
