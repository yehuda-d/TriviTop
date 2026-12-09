const { getConfig } = require('../config');

// General topics are open to everyone; a special topic only to players who unlocked it.
// Returns { topic } or { error: 'invalid_request' | 'topic_locked', topic? }.
async function topicFor(db, userId, topicId) {
  const { rows: [topic] } = await db.query(
    `SELECT t.id, t.slug, t.name_he, t.icon, t.is_special,
            EXISTS (SELECT 1 FROM user_topics u WHERE u.user_id = $2 AND u.topic_id = t.id) AS unlocked
     FROM topics t WHERE t.id = $1 AND t.is_active`, [topicId, userId]);
  if (!topic) return { error: 'invalid_request' };
  if (topic.is_special && !topic.unlocked) return { error: 'topic_locked', topic };
  return { topic };
}

async function hasTopic(db, userId, topicId) {
  const { rows } = await db.query('SELECT 1 FROM user_topics WHERE user_id = $1 AND topic_id = $2', [userId, topicId]);
  return rows.length > 0;
}

// Every special topic with the player's unlock state. A topic is ready once its question bank
// is big enough to play; until then the app shows it as "coming soon".
async function listSpecialTopics(db, userId) {
  const min = await getConfig('special_topic_min_questions');
  const { rows } = await db.query(
    `SELECT t.id, t.slug, t.name_he AS name, t.icon,
            (SELECT count(*) FROM questions q WHERE q.topic_id = t.id AND q.is_active)::int AS questions,
            EXISTS (SELECT 1 FROM user_topics u WHERE u.user_id = $1 AND u.topic_id = t.id) AS unlocked
     FROM topics t WHERE t.is_active AND t.is_special ORDER BY t.sort`, [userId]);
  return rows.map(({ questions, ...t }) => ({ ...t, ready: questions >= min }));
}

module.exports = { topicFor, hasTopic, listSpecialTopics };
