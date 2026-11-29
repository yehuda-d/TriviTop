const { Router } = require('express');
const pool = require('../db');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { pickQuestions, publicQuestion, NotEnoughQuestionsError } = require('../services/questions');
const { applyDiamonds } = require('../services/diamonds');
const { starsForMistakes, pathReward, freeReward } = require('../services/rewards');
const { payForAction, PaymentError } = require('../services/payment');
const { withTransaction } = require('../services/tx');
const { loadPath } = require('./path');
const { shouldShowInterstitial } = require('../services/interstitial');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isPosInt = (v) => Number.isInteger(v) && v > 0;

const router = Router();
router.use(requireUser);

// Locks and returns the caller's session, or null.
async function lockSession(client, id, userId) {
  if (!UUID_RE.test(id)) return null;
  const { rows } = await client.query('SELECT * FROM quiz_sessions WHERE id = $1 AND user_id = $2 FOR UPDATE', [id, userId]);
  return rows[0] || null;
}

async function resolveStart(req) {
  const { mode, topicId, difficulty, levelId } = req.body || {};
  if (mode === 'free') {
    if (!isPosInt(topicId) || ![1, 2, 3].includes(difficulty)) return { error: [400, 'invalid_request'] };
    const { rows } = await pool.query('SELECT id FROM topics WHERE id = $1 AND is_active', [topicId]);
    if (!rows.length) return { error: [400, 'invalid_request'] };
    return {
      mode, pick: { topicId, difficultyMix: { [difficulty]: 100 } },
      fields: { level_id: null, topic_id: topicId, difficulty },
      count: await getConfig('quiz_length'), seconds: await getConfig('question_seconds'),
    };
  }
  if (mode === 'path' || mode === 'master') {
    if (!isPosInt(levelId)) return { error: [400, 'invalid_request'] };
    const levels = await loadPath(pool, req.user.id);
    const level = levels.find(l => l.id === levelId);
    if (!level) return { error: [404, 'not_found'] };
    const { rows: [row] } = await pool.query('SELECT topic_id, difficulty_mix FROM path_levels WHERE id = $1', [levelId]);
    const fields = { level_id: levelId, topic_id: row.topic_id, difficulty: null };
    if (mode === 'path') {
      if (!level.unlocked) return { error: [403, 'level_locked'] };
      return {
        mode, pick: { topicId: row.topic_id, difficultyMix: row.difficulty_mix }, fields,
        count: await getConfig('quiz_length'), seconds: await getConfig('question_seconds'),
      };
    }
    // Master level: unlocked once the level itself is passed.
    if (level.stars < 1) return { error: [403, 'master_locked'] };
    return {
      mode, pick: { topicId: row.topic_id, difficultyMix: await getConfig('master_difficulty_mix') }, fields,
      count: await getConfig('master_quiz_length'), seconds: await getConfig('master_question_seconds'),
    };
  }
  return { error: [400, 'invalid_request'] };
}

router.post('/start', async (req, res) => {
  const plan = await resolveStart(req);
  if (plan.error) return res.status(plan.error[0]).json({ error: plan.error[1] });

  const lives = await getConfig('lives');
  const helperCosts = { hint: await getConfig('hint_cost'), skip: await getConfig('skip_cost'), reveal: await getConfig('reveal_cost') };
  const limits = { hint: await getConfig('hint_limit'), skip: await getConfig('skip_limit'), reveal: await getConfig('reveal_limit') };
  const reviveCost = await getConfig('revive_cost');
  try {
    const out = await withTransaction(async (client) => {
      const picked = await pickQuestions(client, { userId: req.user.id, count: plan.count, ...plan.pick });
      const { rows } = await client.query('SELECT * FROM questions WHERE id = ANY($1)', [picked]);
      const byId = new Map(rows.map(r => [r.id, r]));
      // Easier questions first, so difficulty rises within the quiz too.
      const ids = [...picked].sort((a, b) => byId.get(a).difficulty - byId.get(b).difficulty);
      const { rows: [session] } = await client.query(
        `INSERT INTO quiz_sessions (user_id, mode, level_id, topic_id, difficulty, question_ids, lives)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [req.user.id, plan.mode, plan.fields.level_id, plan.fields.topic_id, plan.fields.difficulty, ids, lives]
      );
      return {
        sessionId: session.id, mode: plan.mode, levelId: plan.fields.level_id, questionSeconds: plan.seconds,
        lives, reviveCost, helperCosts, limits, questions: ids.map(id => publicQuestion(byId.get(id))),
      };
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
      return {
        status: 400,
        body: {
          error: 'already_answered', correct: previous.correct, correctAnswer: q.correct_answer, explanation: q.explanation,
          lives: session.lives, failed: session.failed,
        },
      };
    }
    if (session.failed) return { status: 400, body: { error: 'session_failed' } };
    const correct = answer !== null && answer === q.correct_answer;
    const lives = correct ? session.lives : Math.max(0, session.lives - 1);
    const failed = lives === 0;
    await client.query(
      'UPDATE quiz_sessions SET answers = answers || $2::jsonb, lives = $3, failed = $4 WHERE id = $1',
      [session.id, JSON.stringify({ [questionId]: { answer, correct } }), lives, failed]
    );
    return { status: 200, body: { correct, correctAnswer: q.correct_answer, explanation: q.explanation, lives, failed } };
  });
  res.status(out.status).json(out.body);
});

// One comeback per quiz after losing all lives: pay with diamonds or a verified rewarded ad.
router.post('/:id/revive', async (req, res) => {
  const { payWith, rewardId } = req.body || {};
  if (!['diamonds', 'ad'].includes(payWith)) return res.status(400).json({ error: 'invalid_request' });
  const cost = await getConfig('revive_cost');
  try {
    const out = await withTransaction(async (client) => {
      await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      const session = await lockSession(client, req.params.id, req.user.id);
      if (!session) return { status: 404, body: { error: 'not_found' } };
      if (session.result) return { status: 400, body: { error: 'session_finished' } };
      if (!session.failed) {
        // Retry after a lost response: already revived and playing.
        if (session.revived) return { status: 200, body: { lives: session.lives, failed: false, user: publicUser(req.user) } };
        return { status: 400, body: { error: 'not_failed' } };
      }
      if (session.revived) return { status: 409, body: { error: 'already_revived' } };
      const user = await payForAction(client, req.user, { cost, payWith, rewardId, purpose: 'revive', ref: session.id });
      await client.query('UPDATE quiz_sessions SET lives = 1, failed = false, revived = true WHERE id = $1', [session.id]);
      return { status: 200, body: { lives: 1, failed: false, user: publicUser(user) } };
    });
    res.status(out.status).json(out.body);
  } catch (err) {
    if (err instanceof PaymentError) return res.status(err.status).json({ error: err.code });
    throw err;
  }
});

router.post('/:id/finish', async (req, res) => {
  const cfg = {};
  for (const k of ['path_diamonds_by_stars', 'path_xp_per_correct', 'free_xp_per_correct', 'free_diamonds_per_correct',
    'master_xp_per_correct', 'master_first_pass_diamonds',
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
    const failed = session.failed;
    let stars = 0;
    let prevStars = 0;
    let masterPassed = false;
    let reward;
    if (session.mode === 'path') {
      const { rows } = await client.query(
        'SELECT stars FROM user_level_progress WHERE user_id = $1 AND level_id = $2 FOR UPDATE',
        [req.user.id, session.level_id]);
      prevStars = rows.length ? rows[0].stars : 0;
      if (failed) {
        reward = { diamonds: 0, xp: correct * cfg.path_xp_per_correct };
      } else {
        stars = starsForMistakes(total - correct);
        reward = pathReward({ prevStars, newStars: stars, correct }, cfg);
        await client.query(
          `INSERT INTO user_level_progress (user_id, level_id, stars, best_score) VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, level_id) DO UPDATE SET
             stars = GREATEST(user_level_progress.stars, EXCLUDED.stars),
             best_score = GREATEST(user_level_progress.best_score, EXCLUDED.best_score),
             updated_at = now()`,
          [req.user.id, session.level_id, stars, correct]);
      }
    } else if (session.mode === 'master') {
      reward = { diamonds: 0, xp: correct * cfg.master_xp_per_correct };
      if (!failed) {
        masterPassed = true;
        const { rows: [p] } = await client.query(
          'SELECT master_done FROM user_level_progress WHERE user_id = $1 AND level_id = $2 FOR UPDATE',
          [req.user.id, session.level_id]);
        if (p && !p.master_done) {
          reward.diamonds = cfg.master_first_pass_diamonds;
          await client.query('UPDATE user_level_progress SET master_done = true, updated_at = now() WHERE user_id = $1 AND level_id = $2',
            [req.user.id, session.level_id]);
        }
      }
    } else {
      if (!failed) stars = starsForMistakes(total - correct);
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
      mode: session.mode, levelId: session.level_id,
      correct, total, stars, prevStars, failed, masterPassed,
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
