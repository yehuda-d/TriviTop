const { normalizeText } = require('./normalize');

const fail = (reason) => ({ ok: false, reason });
const inRange = (s, min, max) => typeof s === 'string' && s.trim().length >= min && s.trim().length <= max;

function validateRawQuestion(q) {
  if (!q || typeof q !== 'object') return fail('not_object');
  if (!inRange(q.text, 5, 200)) return fail('bad_text');
  if (![1, 2, 3].includes(Number(q.difficulty))) return fail('bad_difficulty');
  if (!Array.isArray(q.wrong_answers) || q.wrong_answers.length !== 3) return fail('bad_wrong_answers');
  const wrong = q.wrong_answers.map(w => ({
    text: typeof w === 'string' ? w : w && w.text,
    closeness: w && w.closeness !== undefined ? Number(w.closeness) : 2,
  }));
  const answers = [q.correct_answer, ...wrong.map(w => w.text)];
  if (!answers.every(a => inRange(a, 1, 60))) return fail('bad_answer_length');
  if (!wrong.every(w => [1, 2, 3].includes(w.closeness))) return fail('bad_closeness');
  if (new Set(answers.map(normalizeText)).size !== 4) return fail('duplicate_answers');
  return {
    ok: true,
    value: {
      text: q.text.trim(),
      correct_answer: q.correct_answer.trim(),
      wrong_answers: wrong.map(w => ({ text: w.text.trim(), closeness: w.closeness })),
      difficulty: Number(q.difficulty),
      explanation: typeof q.explanation === 'string' && q.explanation.trim() ? q.explanation.trim() : null,
      image_url: q.image_url || null,
    },
  };
}

module.exports = { validateRawQuestion };
