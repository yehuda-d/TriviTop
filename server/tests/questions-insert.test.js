const { pool, resetDb, closeDb } = require('./helpers/db');
const { normalizeText } = require('../src/questions/normalize');
const { validateRawQuestion } = require('../src/questions/validate');
const { insertQuestions } = require('../src/questions/insert');

beforeEach(resetDb);
afterAll(closeDb);

const base = (overrides = {}) => ({
  text: 'מתי הוקמה ישראל?',
  correct_answer: '1948',
  wrong_answers: [{ text: '1950', closeness: 3 }, { text: '1936', closeness: 2 }, { text: '1967', closeness: 2 }],
  difficulty: 1,
  topic_slug: 'israel',
  source: 'manual',
  ...overrides,
});

test('normalizeText ignores niqqud, quotes and punctuation', () => {
  expect(normalizeText('מָתַי הוקמה "ישראל"?')).toBe(normalizeText('מתי הוקמה ישראל'));
});

test('validate rejects a correct answer duplicated among wrong answers', () => {
  const r = validateRawQuestion(base({ wrong_answers: [{ text: '1948' }, { text: '1936' }, { text: '1967' }] }));
  expect(r).toEqual({ ok: false, reason: 'duplicate_answers' });
});

test('validate defaults missing closeness to 2', () => {
  const r = validateRawQuestion(base({ wrong_answers: [{ text: 'א1' }, { text: 'א2' }, { text: 'א3' }] }));
  expect(r.ok).toBe(true);
  expect(r.value.wrong_answers.map(w => w.closeness)).toEqual([2, 2, 2]);
});

test('inserting the same question twice skips the second', async () => {
  const q = validateRawQuestion(base()).value;
  expect(await insertQuestions([{ ...q, topic_slug: 'israel', source: 'manual' }])).toEqual({ inserted: 1, skipped: 0 });
  expect(await insertQuestions([{ ...q, topic_slug: 'israel', source: 'manual' }])).toEqual({ inserted: 0, skipped: 1 });
});

test('near-duplicate text in the same topic is skipped', async () => {
  await insertQuestions([{ ...validateRawQuestion(base()).value, topic_slug: 'israel', source: 'manual' }]);
  const near = validateRawQuestion(base({ text: 'מתי הוקמה מדינת ישראל?' })).value;
  expect(await insertQuestions([{ ...near, topic_slug: 'israel', source: 'manual' }])).toEqual({ inserted: 0, skipped: 1 });
});

test('same text with different image_url is inserted twice', async () => {
  const flag = (cc) => ({ ...validateRawQuestion(base({ text: 'לאיזו מדינה שייך הדגל הזה?', image_url: `https://flagcdn.com/w320/${cc}.png` })).value, topic_slug: 'flags', source: 'generated' });
  expect(await insertQuestions([flag('fr'), flag('de')])).toEqual({ inserted: 2, skipped: 0 });
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM questions');
  expect(rows[0].n).toBe(2);
});

test('generated questions with the same text but different answers are both inserted', async () => {
  const mk = (answers) => ({
    ...validateRawQuestion(base({
      text: 'איזו מהמדינות הבאות הגדולה ביותר בשטח?',
      correct_answer: answers[0],
      wrong_answers: answers.slice(1).map(text => ({ text, closeness: 2 })),
    })).value,
    topic_slug: 'geography', source: 'generated',
  });
  expect(await insertQuestions([mk(['רוסיה', 'צרפת', 'ישראל', 'מצרים']), mk(['קנדה', 'יפן', 'קפריסין', 'פרו'])]))
    .toEqual({ inserted: 2, skipped: 0 });
  expect(await insertQuestions([mk(['רוסיה', 'מצרים', 'ישראל', 'צרפת'])])).toEqual({ inserted: 0, skipped: 1 });
});
