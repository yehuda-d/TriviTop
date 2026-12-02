const { Router } = require('express');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { withTransaction } = require('../services/tx');
const { payForAction, PaymentError } = require('../services/payment');
const { pickQuestions, presentQuestions, shuffle, NotEnoughQuestionsError } = require('../services/questions');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class HelperError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

// Per-kind rules: which payment methods are allowed, counters, and what the action returns.
const KINDS = {
  hint: { pay: ['diamonds', 'token', 'ad'], costKey: 'hint_cost', limitKey: 'hint_limit', usedCol: 'hints_used' },
  skip: { pay: ['diamonds', 'ad'], costKey: 'skip_cost', limitKey: 'skip_limit', usedCol: 'skips_used' },
  reveal: { pay: ['diamonds', 'ad'], costKey: 'reveal_cost', limitKey: 'reveal_limit', usedCol: 'reveals_used' },
};

async function performHint(client, session, question) {
  // Already paid for this question (e.g. the first response was lost): return it again, free.
  if (session.hinted[question.id]) return { removed: session.hinted[question.id], alreadyPaid: true };
  const removed = shuffle(question.wrong_answers.map(w => w.text)).slice(0, 2);
  await client.query('UPDATE quiz_sessions SET hinted = hinted || $2::jsonb WHERE id = $1',
    [session.id, JSON.stringify({ [question.id]: removed })]);
  return { removed };
}

async function performSkip(client, session, question, userId, ctx) {
  let ids;
  try {
    ids = await pickQuestions(client, {
      userId, topicId: question.topic_id, difficultyMix: { [question.difficulty]: 100 }, count: 1, exclude: session.question_ids,
      ...(session.reverse ? { maxTextLength: ctx.reverseMax, strictDifficulty: true } : {}),
    });
  } catch (err) {
    if (err instanceof NotEnoughQuestionsError) throw new HelperError(409, 'no_replacement');
    throw err;
  }
  const index = session.question_ids.indexOf(question.id);
  const { rows } = await client.query('SELECT * FROM questions WHERE id = $1', [ids[0]]);
  const { questions: [replacement], wrongs } = presentQuestions(rows, ids, session.reverse);
  await client.query('UPDATE quiz_sessions SET question_ids[$2] = $3, reverse_wrong = reverse_wrong || $4::jsonb WHERE id = $1',
    [session.id, index + 1, ids[0], JSON.stringify(wrongs)]);
  return { replacement };
}

async function performReveal(client, session, question) {
  // Reverse mode: reveal the answer to pick, i.e. the wrong one shown.
  const correctAnswer = session.reverse ? session.reverse_wrong[question.id] : question.correct_answer;
  if (session.revealed.includes(question.id)) return { correctAnswer, alreadyPaid: true };
  await client.query('UPDATE quiz_sessions SET revealed = array_append(revealed, $2) WHERE id = $1', [session.id, question.id]);
  return { correctAnswer };
}

const PERFORM = { hint: performHint, skip: performSkip, reveal: performReveal };

const router = Router();
router.use(requireUser);

for (const kind of Object.keys(KINDS)) {
  router.post(`/:id/${kind}`, async (req, res) => {
    const rules = KINDS[kind];
    const { questionId, payWith, rewardId, requestId } = req.body || {};
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'not_found' });
    if (!Number.isInteger(questionId) || !rules.pay.includes(payWith)
      || typeof requestId !== 'string' || requestId.length < 8 || requestId.length > 64) {
      return res.status(400).json({ error: 'invalid_request' });
    }
    const cost = await getConfig(rules.costKey);
    const limit = await getConfig(rules.limitKey);
    const ctx = { reverseMax: await getConfig('reverse_max_text_length') };
    try {
      const body = await withTransaction(async (client) => {
        await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
        const { rows: [session] } = await client.query(
          'SELECT * FROM quiz_sessions WHERE id = $1 AND user_id = $2 FOR UPDATE', [req.params.id, req.user.id]);
        if (!session) throw new HelperError(404, 'not_found');
        if (session.helper_log[requestId]) return session.helper_log[requestId];
        if (session.result) throw new HelperError(400, 'session_finished');
        if (session.failed) throw new HelperError(400, 'session_failed');
        if (!session.question_ids.includes(questionId)) throw new HelperError(400, 'question_not_in_session');
        if (session.answers[questionId]) throw new HelperError(400, 'already_answered');
        if (kind === 'hint' && session.reverse) throw new HelperError(400, 'hint_unavailable'); // only 2 answers
        const { rows: [question] } = await client.query('SELECT * FROM questions WHERE id = $1', [questionId]);
        const alreadyHelped = (kind === 'hint' && session.hinted[questionId]) || (kind === 'reveal' && session.revealed.includes(questionId));
        if (!alreadyHelped && session[rules.usedCol] >= limit) throw new HelperError(409, 'limit_reached');

        const { alreadyPaid, ...result } = await PERFORM[kind](client, session, question, req.user.id, ctx);
        if (alreadyPaid) {
          const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
          return { ...result, user: publicUser(u) };
        }
        const user = await payForAction(client, req.user, { cost, payWith, rewardId, purpose: kind, ref: session.id });
        const out = { ...result, user: publicUser(user) };
        await client.query(
          `UPDATE quiz_sessions SET ${rules.usedCol} = ${rules.usedCol} + 1, helper_log = helper_log || $2::jsonb WHERE id = $1`,
          [session.id, JSON.stringify({ [requestId]: out })]);
        return out;
      });
      res.json(body);
    } catch (err) {
      if (err instanceof HelperError || err instanceof PaymentError) return res.status(err.status).json({ error: err.code });
      throw err;
    }
  });
}

module.exports = router;
