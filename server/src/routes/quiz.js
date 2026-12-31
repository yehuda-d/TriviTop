const { Router } = require('express');
const pool = require('../db');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { topicFor } = require('../services/topics');
const { pickQuestions, presentQuestions, NotEnoughQuestionsError } = require('../services/questions');
const { addPoints } = require('../services/points');
const { applyDiamonds } = require('../services/diamonds');
const { applyCoins } = require('../services/coins');
const { starsForMistakes, pathReward, streakReward } = require('../services/rewards');
const { consumeReward, AdNotVerifiedError } = require('../services/adRewards');
const { TODAY_IL, dateIL } = require('../services/israelDate');
const { payForAction, PaymentError } = require('../services/payment');
const { withTransaction } = require('../services/tx');
const { loadPath } = require('./path');
const { shouldShowInterstitial } = require('../services/interstitial');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isPosInt = (v) => Number.isInteger(v) && v > 0;

const router = Router();
router.use(requireUser);

const STREAK_KEYS = ['free_streak_every', 'free_streak_diamonds', 'free_streak_xp', 'free_daily_diamond_cap'];

async function freeGamesToday(db, userId) {
  const { rows: [r] } = await db.query(
    `SELECT count(*)::int AS n FROM quiz_sessions WHERE user_id = $1 AND mode = 'free' AND ${dateIL('started_at')} = ${TODAY_IL}`,
    [userId]);
  return r.n;
}

router.get('/free-status', async (req, res) => {
  const gamesLimit = await getConfig('free_games_per_day');
  const { rows } = await pool.query('SELECT topic_id, best_streak, reverse FROM free_bests WHERE user_id = $1', [req.user.id]);
  res.json({
    gamesToday: await freeGamesToday(pool, req.user.id), gamesLimit,
    bests: Object.fromEntries(rows.filter(r => !r.reverse).map(r => [r.topic_id, r.best_streak])),
    reverseBests: Object.fromEntries(rows.filter(r => r.reverse).map(r => [r.topic_id, r.best_streak])),
  });
});

async function dailyToday(db, userId) {
  const { rows } = await db.query(
    `SELECT id, result FROM quiz_sessions WHERE user_id = $1 AND mode = 'daily' AND ${dateIL('started_at')} = ${TODAY_IL}
     ORDER BY started_at DESC LIMIT 1`, [userId]);
  return rows[0] || null;
}

// The streak still counts if the last passed challenge was today or yesterday; otherwise it is broken.
async function currentChallengeStreak(db, userId) {
  const { rows: [r] } = await db.query(
    `SELECT challenge_streak AS streak, last_challenge_pass >= ${TODAY_IL} - 1 AS alive FROM users WHERE id = $1`, [userId]);
  return r.alive ? r.streak : 0;
}

router.get('/daily-status', async (req, res) => {
  const today = await dailyToday(pool, req.user.id);
  res.json({
    played: Boolean(today), result: today ? today.result : null,
    streak: await currentChallengeStreak(pool, req.user.id),
    questions: await getConfig('daily_questions'), pass: await getConfig('daily_pass'),
    rewards: await getConfig('daily_rewards'), streakBonus: await getConfig('daily_streak_bonus'),
  });
});

// Locks and returns the caller's session, or null.
async function lockSession(client, id, userId) {
  if (!UUID_RE.test(id)) return null;
  const { rows } = await client.query('SELECT * FROM quiz_sessions WHERE id = $1 AND user_id = $2 FOR UPDATE', [id, userId]);
  return rows[0] || null;
}

// Reverse mode is always easy, short questions first, with less time per question.
async function reversePick(topicId) {
  return { topicId, difficultyMix: { 1: 100 }, maxTextLength: await getConfig('reverse_max_text_length'), strictDifficulty: true };
}

async function resolveStart(req) {
  const { mode, topicId, levelId } = req.body || {};
  const reverse = req.body && req.body.reverse === true;
  if (mode === 'free') {
    const difficulty = reverse ? 1 : req.body.difficulty;
    if (!isPosInt(topicId) || ![1, 2, 3].includes(difficulty)) return { error: [400, 'invalid_request'] };
    const access = await topicFor(pool, req.user.id, topicId);
    if (access.error === 'topic_locked') return { error: [403, 'topic_locked'] };
    if (access.error) return { error: [400, access.error] };
    return {
      mode, pick: reverse ? await reversePick(topicId) : { topicId, difficultyMix: { [difficulty]: 100 } },
      fields: { level_id: null, topic_id: topicId, difficulty }, reverse,
      count: await getConfig('free_batch'), seconds: await getConfig(reverse ? 'reverse_question_seconds' : 'question_seconds'),
      gamesLimit: await getConfig('free_games_per_day'),
    };
  }
  if (mode === 'daily') {
    return {
      mode, fields: { level_id: null, topic_id: null, difficulty: null }, reverse: false,
      // No topic: questions come from all topics.
      pick: { topicId: null, difficultyMix: await getConfig('daily_difficulty_mix') },
      count: await getConfig('daily_questions'), seconds: await getConfig('daily_question_seconds'),
    };
  }
  if (mode === 'path' || mode === 'master') {
    if (!isPosInt(levelId)) return { error: [400, 'invalid_request'] };
    const levels = await loadPath(pool, req.user.id);
    const level = levels.find(l => l.id === levelId);
    if (!level) return { error: [404, 'not_found'] };
    const { rows: [row] } = await pool.query('SELECT topic_id, difficulty_mix, is_reverse FROM path_levels WHERE id = $1', [levelId]);
    const fields = { level_id: levelId, topic_id: row.topic_id, difficulty: null };
    if (mode === 'path') {
      if (!level.unlocked) return { error: [403, 'level_locked'] };
      return {
        mode, fields, reverse: row.is_reverse,
        pick: row.is_reverse ? await reversePick(row.topic_id) : { topicId: row.topic_id, difficultyMix: row.difficulty_mix },
        count: await getConfig('quiz_length'), seconds: await getConfig(row.is_reverse ? 'reverse_question_seconds' : 'question_seconds'),
      };
    }
    // Master level: unlocked once the level itself is passed.
    if (level.stars < 1) return { error: [403, 'master_locked'] };
    return {
      mode, pick: { topicId: row.topic_id, difficultyMix: await getConfig('master_difficulty_mix') }, fields, reverse: false,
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
  const endless = plan.mode === 'free';
  const daily = plan.mode === 'daily';
  const { payWith, rewardId } = req.body || {};
  try {
    const out = await withTransaction(async (client) => {
      let prevBest = 0;
      if (endless) {
        // Serialise starts so two parallel requests cannot both use the last free game.
        await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
        if (await freeGamesToday(client, req.user.id) >= plan.gamesLimit) {
          if (payWith !== 'ad') return { status: 403, body: { error: 'free_limit' } };
          await consumeReward(client, req.user.id, rewardId, 'free_game');
        }
        const { rows: [b] } = await client.query(
          'SELECT best_streak FROM free_bests WHERE user_id = $1 AND topic_id = $2 AND reverse = $3',
          [req.user.id, plan.fields.topic_id, plan.reverse]);
        prevBest = b ? b.best_streak : 0;
      }
      if (daily) {
        // One daily challenge per Israel day.
        await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
        if (await dailyToday(client, req.user.id)) return { status: 409, body: { error: 'daily_done' } };
      }
      const picked = await pickQuestions(client, { userId: req.user.id, count: plan.count, ...plan.pick });
      const { rows } = await client.query('SELECT * FROM questions WHERE id = ANY($1)', [picked]);
      const byId = new Map(rows.map(r => [r.id, r]));
      // Easier questions first, so difficulty rises within the quiz too.
      const ids = [...picked].sort((a, b) => byId.get(a).difficulty - byId.get(b).difficulty);
      const { questions, wrongs } = presentQuestions(rows, ids, plan.reverse);
      const { rows: [session] } = await client.query(
        `INSERT INTO quiz_sessions (user_id, mode, level_id, topic_id, difficulty, question_ids, lives, prev_best, reverse, reverse_wrong)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        // The daily challenge has no lives: every question is played and the score decides the prize.
        [req.user.id, plan.mode, plan.fields.level_id, plan.fields.topic_id, plan.fields.difficulty, ids, daily ? 999 : lives, prevBest,
          plan.reverse, JSON.stringify(wrongs)]
      );
      return {
        status: 201,
        body: {
          sessionId: session.id, mode: plan.mode, levelId: plan.fields.level_id, questionSeconds: plan.seconds,
          lives: endless || daily ? null : lives, endless, reverse: plan.reverse, topicBest: endless ? prevBest : null,
          reviveCost, helperCosts, limits, questions,
        },
      };
    });
    res.status(out.status).json(out.body);
  } catch (err) {
    if (err instanceof AdNotVerifiedError) return res.status(402).json({ error: 'ad_not_verified' });
    if (err instanceof NotEnoughQuestionsError) {
      return res.status(409).json({ error: 'not_enough_questions', message: 'אין מספיק שאלות בנושא הזה כרגע' });
    }
    throw err;
  }
});

router.post('/:id/answer', async (req, res) => {
  const { questionId, answer } = req.body || {};
  if (answer !== null && typeof answer !== 'string') return res.status(400).json({ error: 'invalid_request' });
  const cfg = {};
  for (const k of STREAK_KEYS) cfg[k] = await getConfig(k);
  const out = await withTransaction(async (client) => {
    // Same lock order as finish/revive (user, then session); streak rewards change the balance.
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
    const session = await lockSession(client, req.params.id, req.user.id);
    if (!session) return { status: 404, body: { error: 'not_found' } };
    if (session.result) return { status: 400, body: { error: 'session_finished' } };
    if (!session.question_ids.includes(questionId)) return { status: 400, body: { error: 'question_not_in_session' } };
    const { rows: [q] } = await client.query('SELECT correct_answer, explanation FROM questions WHERE id = $1', [questionId]);
    // Reverse mode: the answer to pick is the wrong one this session showed.
    if (session.reverse) q.correct_answer = session.reverse_wrong[questionId];
    const previous = session.answers[questionId];
    if (previous) {
      // Lets a client whose first response was lost recover the stored feedback; the score is unchanged.
      return {
        status: 400,
        body: {
          error: 'already_answered', correct: previous.correct, correctAnswer: q.correct_answer, explanation: q.explanation,
          ...(session.mode === 'free'
            ? { lives: null, failed: false, streak: session.streak, bestStreak: session.best_streak }
            : { lives: session.lives, failed: session.failed }),
        },
      };
    }
    if (session.failed) return { status: 400, body: { error: 'session_failed' } };
    const correct = answer !== null && answer === q.correct_answer;
    if (correct) await client.query('UPDATE users SET correct_answers = correct_answers + 1 WHERE id = $1', [req.user.id]);
    if (session.mode === 'free') return answerEndless(client, session, questionId, answer, correct, q, cfg);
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

// Endless free play: no lives; a streak of correct answers pays every N in a row (diamonds capped per day).
async function answerEndless(client, session, questionId, answer, correct, q, cfg) {
  const streak = correct ? session.streak + 1 : 0;
  const bestStreak = Math.max(session.best_streak, streak);
  let reward = null;
  if (streak > 0 && streak % cfg.free_streak_every === 0) {
    const { rows: [t] } = await client.query(
      `SELECT COALESCE(sum(delta), 0)::int AS n FROM diamond_transactions
       WHERE user_id = $1 AND reason = 'free_streak' AND ${dateIL('created_at')} = ${TODAY_IL}`, [session.user_id]);
    reward = streakReward(streak, t.n, cfg);
    const { rows: [u] } = await client.query('SELECT double_xp_until > now() AS double_xp FROM users WHERE id = $1', [session.user_id]);
    if (u.double_xp) reward.xp *= 2;
    if (reward.diamonds > 0) await applyDiamonds(client, session.user_id, reward.diamonds, 'free_streak', session.id);
    await addPoints(client, session.user_id, reward.xp);
  }
  await client.query(
    `UPDATE quiz_sessions SET answers = answers || $2::jsonb, streak = $3, best_streak = $4,
       earned_diamonds = earned_diamonds + $5, earned_xp = earned_xp + $6 WHERE id = $1`,
    [session.id, JSON.stringify({ [questionId]: { answer, correct } }), streak, bestStreak,
      reward ? reward.diamonds : 0, reward ? reward.xp : 0]);
  if (bestStreak > session.best_streak) {
    await client.query(
      `INSERT INTO free_bests (user_id, topic_id, reverse, best_streak) VALUES ($1, $2, $4, $3)
       ON CONFLICT (user_id, topic_id, reverse) DO UPDATE SET best_streak = GREATEST(free_bests.best_streak, EXCLUDED.best_streak), updated_at = now()`,
      [session.user_id, session.topic_id, bestStreak, session.reverse]);
  }
  return {
    status: 200,
    body: { correct, correctAnswer: q.correct_answer, explanation: q.explanation, lives: null, failed: false, streak, bestStreak, reward },
  };
}

// Endless free play: the next batch of questions, once the player is close to the end of the current one.
router.post('/:id/more', async (req, res) => {
  const batch = await getConfig('free_batch');
  const whenLeft = await getConfig('free_more_when_left');
  const reverseMax = await getConfig('reverse_max_text_length');
  const out = await withTransaction(async (client) => {
    const session = await lockSession(client, req.params.id, req.user.id);
    if (!session) return { status: 404, body: { error: 'not_found' } };
    if (session.mode !== 'free') return { status: 400, body: { error: 'invalid_request' } };
    if (session.result) return { status: 400, body: { error: 'session_finished' } };
    const left = session.question_ids.length - Object.keys(session.answers).length;
    if (left > whenLeft) return { status: 400, body: { error: 'too_early' } };
    let picked = [];
    for (const count of [batch, 5, 1]) {
      try {
        picked = await pickQuestions(client, {
          userId: req.user.id, topicId: session.topic_id, difficultyMix: { [session.difficulty]: 100 }, count, exclude: session.question_ids,
          ...(session.reverse ? { maxTextLength: reverseMax, strictDifficulty: true } : {}),
        });
        break;
      } catch (err) {
        if (!(err instanceof NotEnoughQuestionsError)) throw err;
      }
    }
    if (!picked.length) return { status: 200, body: { questions: [], exhausted: true } };
    const { rows } = await client.query('SELECT * FROM questions WHERE id = ANY($1)', [picked]);
    const { questions, wrongs } = presentQuestions(rows, picked, session.reverse);
    await client.query(
      'UPDATE quiz_sessions SET question_ids = question_ids || $2::int[], reverse_wrong = reverse_wrong || $3::jsonb WHERE id = $1',
      [session.id, picked, JSON.stringify(wrongs)]);
    return { status: 200, body: { questions, exhausted: false } };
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
  for (const k of ['path_diamonds_by_stars', 'path_xp_per_correct',
    'master_xp_per_correct', 'master_first_pass_diamonds',
    'interstitial_min_levels', 'interstitial_every', 'interstitial_min_seconds',
    'daily_pass', 'daily_rewards', 'daily_streak_bonus']) {
    cfg[k] = await getConfig(k);
  }
  const out = await withTransaction(async (client) => {
    // Serialise all finishes of this user so two sessions of the same level cannot both pay first-clear rewards.
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
    const session = await lockSession(client, req.params.id, req.user.id);
    if (!session) return { status: 404, body: { error: 'not_found' } };
    if (session.result) return { status: 200, body: session.result };
    // Path and master pay stars/diamonds: the app finishes them only after the last answer or after
    // losing all lives (give up), so an early finish is a direct API call trying to skip the questions.
    if ((session.mode === 'path' || session.mode === 'master') && !session.failed
      && session.question_ids.some(id => !session.answers[id])) {
      return { status: 400, body: { error: 'not_finished' } };
    }

    const endless = session.mode === 'free';
    const total = endless ? Object.keys(session.answers).length : session.question_ids.length;
    const correct = Object.values(session.answers).filter(a => a.correct).length;
    const failed = session.failed;
    let stars = 0;
    let prevStars = 0;
    let masterPassed = false;
    let reward;
    let daily = null;
    if (session.mode === 'daily') {
      ({ reward, daily } = await finishDaily(client, req.user.id, session, correct, total, cfg));
    } else if (session.mode === 'path') {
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
      // Streak rewards were paid as they happened; only report them.
      reward = { diamonds: session.earned_diamonds, xp: session.earned_xp };
    }
    // "Next level" button: once this level is passed (a master run implies it), the following one is unlocked.
    let nextLevelId = null;
    if ((session.mode === 'path' && !failed) || session.mode === 'master') {
      const { rows: [next] } = await client.query(
        `SELECT n.id FROM path_levels c JOIN path_levels n ON (n.world, n.idx) > (c.world, c.idx)
         WHERE c.id = $1 ORDER BY n.world, n.idx LIMIT 1`, [session.level_id]);
      nextLevelId = next ? next.id : null;
    }
    if (!endless && reward.diamonds > 0) await applyDiamonds(client, req.user.id, reward.diamonds, 'quiz', session.id);
    const { rows: [before] } = await client.query(
      `SELECT u.no_ads, u.quizzes_since_ad, u.last_interstitial_at, u.double_xp_until > now() AS double_xp,
         (SELECT count(*)::int FROM user_level_progress p WHERE p.user_id = u.id AND p.stars > 0) AS completed_levels
       FROM users u WHERE u.id = $1`, [req.user.id]);
    const xpEarned = endless ? reward.xp : (before.double_xp ? reward.xp * 2 : reward.xp);
    const interstitial = shouldShowInterstitial({
      noAds: before.no_ads, completedLevels: before.completed_levels,
      quizzesSinceAd: before.quizzes_since_ad, lastInterstitialAt: before.last_interstitial_at,
    }, cfg);
    if (!endless) await addPoints(client, req.user.id, xpEarned);
    const { rows: [user] } = await client.query(
      `UPDATE users SET
         quizzes_since_ad = CASE WHEN $2 THEN 0 ELSE quizzes_since_ad + 1 END,
         last_interstitial_at = CASE WHEN $2 THEN now() ELSE last_interstitial_at END
       WHERE id = $1 RETURNING *`, [req.user.id, interstitial]);
    const result = {
      mode: session.mode, levelId: session.level_id,
      correct, total, stars, prevStars, failed, masterPassed,
      diamondsEarned: reward.diamonds, xpEarned,
      interstitial,
      user: publicUser(user),
      ...(daily ? { daily } : {}),
      ...(session.mode === 'path' || session.mode === 'master' ? { nextLevelId } : {}),
    };
    if (endless) {
      const { rows: [b] } = await client.query(
        'SELECT best_streak FROM free_bests WHERE user_id = $1 AND topic_id = $2 AND reverse = $3',
        [req.user.id, session.topic_id, session.reverse]);
      Object.assign(result, {
        reverse: session.reverse, bestStreak: session.best_streak, topicBest: b ? b.best_streak : 0, newRecord: session.best_streak > session.prev_best,
      });
    }
    await client.query('UPDATE quiz_sessions SET result = $2, finished_at = now() WHERE id = $1', [session.id, JSON.stringify(result)]);
    return { status: 200, body: result };
  });
  res.status(out.status).json(out.body);
});

// Daily challenge prize by score, plus a bonus on every 3rd / 7th day of a streak of passed challenges.
async function finishDaily(client, userId, session, correct, total, cfg) {
  const tier = correct === total ? 'perfect' : correct >= cfg.daily_pass ? 'pass' : 'fail';
  const prize = cfg.daily_rewards[tier];
  let streak = 0;
  let bonus = null;
  if (tier !== 'fail') {
    streak = await currentChallengeStreak(client, userId) + 1;
    bonus = streak % 7 === 0 ? cfg.daily_streak_bonus[7] : streak % 3 === 0 ? cfg.daily_streak_bonus[3] : null;
    await client.query(
      `UPDATE users SET challenge_streak = $2, best_challenge_streak = GREATEST(best_challenge_streak, $2), last_challenge_pass = ${TODAY_IL}
       WHERE id = $1`, [userId, streak]);
  } else {
    await client.query('UPDATE users SET challenge_streak = 0 WHERE id = $1', [userId]);
  }
  const diamonds = prize.diamonds + (bonus ? bonus.diamonds : 0);
  const coins = prize.coins + (bonus ? bonus.coins : 0);
  if (coins > 0) await applyCoins(client, userId, coins, 'daily_challenge', session.id);
  return {
    reward: { diamonds, xp: prize.points },
    daily: { tier, streak, bonus, coinsEarned: coins, pass: cfg.daily_pass },
  };
}

module.exports = router;
