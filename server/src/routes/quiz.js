const { Router } = require('express');
const pool = require('../db');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { pickQuestions, publicQuestion, NotEnoughQuestionsError } = require('../services/questions');
const { applyDiamonds } = require('../services/diamonds');
const { starsFor, pathReward, freeReward } = require('../services/rewards');
const { loadPath } = require('./path');
const { shouldShowInterstitial } = require('../services/interstitial');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isPosInt = (v) => Number.isInteger(v) && v > 0;

const router = Router();
router.use(requireUser);

async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Locks and returns the caller's session, or null.
async function lockSession(client, id, userId) {
  if (!UUID_RE.test(id)) return null;
  const { rows } = await client.query('SELECT * FROM quiz_sessions WHERE id = $1 AND user_id = $2 FOR UPDATE', [id, userId]);
  return rows[0] || null;
}

router.post('/start', async (req, res) => {
  const { mode, topicId, difficulty, levelId } = req.body || {};
  let pickOpts;
  let sessionFields;
  if (mode === 'free') {
    if (!isPosInt(topicId) || ![1, 2, 3].includes(difficulty)) return res.status(400).json({ error: 'invalid_request' });
    const { rows } = await pool.query('SELECT id FROM topics WHERE id = $1 AND is_active', [topicId]);
    if (!rows.length) return res.status(400).json({ error: 'invalid_request' });
    pickOpts = { topicId, difficultyMix: { [difficulty]: 100 } };
    sessionFields = { level_id: null, topic_id: topicId, difficulty };
  } else if (mode === 'path') {
    if (!isPosInt(levelId)) return res.status(400).json({ error: 'invalid_request' });
    const levels = await loadPath(pool, req.user.id);
    const level = levels.find(l => l.id === levelId);
    if (!level) return res.status(404).json({ error: 'not_found' });
    if (!level.unlocked) return res.status(403).json({ error: 'level_locked' });
    const { rows: [row] } = await pool.query('SELECT topic_id, difficulty_mix FROM path_levels WHERE id = $1', [levelId]);
    pickOpts = { topicId: row.topic_id, difficultyMix: row.difficulty_mix };
    sessionFields = { level_id: levelId, topic_id: row.topic_id, difficulty: null };
  } else {
    return res.status(400).json({ error: 'invalid_request' });
  }

  const count = await getConfig('quiz_length');
  const questionSeconds = await getConfig('question_seconds');
  const helperCosts = { hint: await getConfig('hint_cost'), skip: await getConfig('skip_cost'), reveal: await getConfig('reveal_cost') };
  const limits = { hint: await getConfig('hint_limit'), skip: await getConfig('skip_limit'), reveal: await getConfig('reveal_limit') };
  try {
    const out = await withTransaction(async (client) => {
      const ids = await pickQuestions(client, { userId: req.user.id, count, ...pickOpts });
      const { rows: [session] } = await client.query(
        `INSERT INTO quiz_sessions (user_id, mode, level_id, topic_id, difficulty, question_ids)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [req.user.id, mode, sessionFields.level_id, sessionFields.topic_id, sessionFields.difficulty, ids]
      );
      const { rows } = await client.query('SELECT * FROM questions WHERE id = ANY($1)', [ids]);
      const byId = new Map(rows.map(r => [r.id, r]));
      return { sessionId: session.id, questionSeconds, helperCosts, limits, questions: ids.map(id => publicQuestion(byId.get(id))) };
    });
    res.status(201).json(out);
  } catch (err) {
    if (err instanceof NotEnoughQuestionsError) {
      return res.status(409).json({ error: 'not_enough_questions', message: 'אין מספיק שאלות בנושא הזה כרגע' });
    }
    throw err;
  }
});

router.post('/:id/answer', async (req, res) => {
  const { questionId, answer } = req.body || {};
  if (answer !== null && typeof answer !== 'string') return res.status(400).json({ error: 'invalid_request' });
  const out = await withTransaction(async (client) => {
    const session = await lockSession(client, req.params.id, req.user.id);
    if (!session) return { status: 404, body: { error: 'not_found' } };
    if (session.result) return { status: 400, body: { error: 'session_finished' } };
    if (!session.question_ids.includes(questionId)) return { status: 400, body: { error: 'question_not_in_session' } };
    const { rows: [q] } = await client.query('SELECT correct_answer, explanation FROM questions WHERE id = $1', [questionId]);
    const previous = session.answers[questionId];
    if (previous) {
      // Lets a client whose first response was lost recover the stored feedback; the score is unchanged.
      return { status: 400, body: { error: 'already_answered', correct: previous.correct, correctAnswer: q.correct_answer, explanation: q.explanation } };
    }
    const correct = answer !== null && answer === q.correct_answer;
    await client.query(
      'UPDATE quiz_sessions SET answers = answers || $2::jsonb WHERE id = $1',
      [session.id, JSON.stringify({ [questionId]: { answer, correct } })]
    );
    return { status: 200, body: { correct, correctAnswer: q.correct_answer, explanation: q.explanation } };
  });
  res.status(out.status).json(out.body);
});

router.post('/:id/finish', async (req, res) => {
  const cfg = {};
  for (const k of ['stars_thresholds', 'path_diamonds_by_stars', 'path_xp_per_correct', 'free_xp_per_correct', 'free_diamonds_per_correct',
    'interstitial_min_levels', 'interstitial_every', 'interstitial_min_seconds']) {
    cfg[k] = await getConfig(k);
  }
  const out = await withTransaction(async (client) => {
    // Serialise all finishes of this user so two sessions of the same level cannot both pay first-clear rewards.
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
    const session = await lockSession(client, req.params.id, req.user.id);
    if (!session) return { status: 404, body: { error: 'not_found' } };
    if (session.result) return { status: 200, body: session.result };

    const total = session.question_ids.length;
    const correct = Object.values(session.answers).filter(a => a.correct).length;
    const stars = starsFor(correct, cfg.stars_thresholds);
    let prevStars = 0;
    let reward;
    if (session.mode === 'path') {
      const { rows } = await client.query(
        'SELECT stars FROM user_level_progress WHERE user_id = $1 AND level_id = $2 FOR UPDATE',
        [req.user.id, session.level_id]);
      prevStars = rows.length ? rows[0].stars : 0;
      reward = pathReward({ prevStars, newStars: stars, correct }, cfg);
      await client.query(
        `INSERT INTO user_level_progress (user_id, level_id, stars, best_score) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, level_id) DO UPDATE SET
           stars = GREATEST(user_level_progress.stars, EXCLUDED.stars),
           best_score = GREATEST(user_level_progress.best_score, EXCLUDED.best_score),
           updated_at = now()`,
        [req.user.id, session.level_id, stars, correct]);
    } else {
      reward = freeReward({ correct }, cfg);
    }
    if (reward.diamonds > 0) await applyDiamonds(client, req.user.id, reward.diamonds, 'quiz', session.id);
    const { rows: [before] } = await client.query(
      `SELECT u.no_ads, u.quizzes_since_ad, u.last_interstitial_at, u.double_xp_until > now() AS double_xp,
         (SELECT count(*)::int FROM user_level_progress p WHERE p.user_id = u.id AND p.stars > 0) AS completed_levels
       FROM users u WHERE u.id = $1`, [req.user.id]);
    const xpEarned = before.double_xp ? reward.xp * 2 : reward.xp;
    const interstitial = shouldShowInterstitial({
      noAds: before.no_ads, completedLevels: before.completed_levels,
      quizzesSinceAd: before.quizzes_since_ad, lastInterstitialAt: before.last_interstitial_at,
    }, cfg);
    const { rows: [user] } = await client.query(
      `UPDATE users SET xp = xp + $2,
         quizzes_since_ad = CASE WHEN $3 THEN 0 ELSE quizzes_since_ad + 1 END,
         last_interstitial_at = CASE WHEN $3 THEN now() ELSE last_interstitial_at END
       WHERE id = $1 RETURNING *`, [req.user.id, xpEarned, interstitial]);
    const result = {
      correct, total, stars, prevStars,
      diamondsEarned: reward.diamonds, xpEarned,
      interstitial,
      user: publicUser(user),
    };
    await client.query('UPDATE quiz_sessions SET result = $2, finished_at = now() WHERE id = $1', [session.id, JSON.stringify(result)]);
    return { status: 200, body: result };
  });
  res.status(out.status).json(out.body);
});

module.exports = router;
