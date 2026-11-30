const { pool, resetDb, closeDb } = require('./helpers/db');
const { insertQuestions, deactivateNearDuplicates } = require('../src/questions/insert');
const { validateRawQuestion } = require('../src/questions/validate');

beforeEach(resetDb);
afterAll(closeDb);

const q = (text, correct, extra = {}) => ({
  ...validateRawQuestion({ text, correct_answer: correct, wrong_answers: [{ text: 'א1' }, { text: 'א2' }, { text: 'א3' }], difficulty: 1 }).value,
  topic_slug: 'history', source: 'llm', ...extra,
});

test('a paraphrase with the same answer is skipped on insert', async () => {
  await insertQuestions([q('באיזו שנה הוכרזה עצמאות מדינת ישראל?', '1948')]);
  expect(await insertQuestions([q('מתי הוקמה מדינת ישראל?', '1948')])).toEqual({ inserted: 0, skipped: 1 });
});

test('different facts that share an answer are both kept', async () => {
  await insertQuestions([q('באיזו שנה פרצה מלחמת ששת הימים?', '1967')]);
  expect(await insertQuestions([q('באיזו שנה אוחדה ירושלים?', '1967')])).toEqual({ inserted: 1, skipped: 0 });
});

test('deactivateNearDuplicates keeps the oldest of each paraphrase group', async () => {
  // insert directly (bypassing the insert-time check) to simulate existing data
  const topic = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
  const add = (text, ans, h) => pool.query(
    `INSERT INTO questions (topic_id, difficulty, text, correct_answer, wrong_answers, source, text_hash)
     VALUES ($1, 1, $2, $3, '[{"text":"x","closeness":2},{"text":"y","closeness":2},{"text":"z","closeness":2}]', 'llm', $4) RETURNING id`,
    [topic, text, ans, h]);
  const keep = (await add('באיזו שנה הוכרזה עצמאות מדינת ישראל?', '1948', 'h1')).rows[0].id;
  const dup = (await add('מתי הוקמה מדינת ישראל?', '1948', 'h2')).rows[0].id;
  const other = (await add('באיזו שנה אוחדה ירושלים?', '1967', 'h3')).rows[0].id;
  expect(await deactivateNearDuplicates(pool)).toBe(1);
  const { rows } = await pool.query('SELECT id, is_active FROM questions WHERE id = ANY($1) ORDER BY id', [[keep, dup, other]]);
  expect(rows).toEqual([{ id: keep, is_active: true }, { id: dup, is_active: false }, { id: other, is_active: true }]);
});

test('questions with characters from other scripts are rejected', () => {
  const base = { text: 'מי המציא את הרשת העולמית?', wrong_answers: [{ text: 'ביל גייטס' }, { text: 'סטיב ג׳ובס' }, { text: 'וינט סרף' }], difficulty: 1 };
  expect(validateRawQuestion({ ...base, correct_answer: 'טי姆 ברנרס-לי' })).toEqual({ ok: false, reason: 'foreign_script' });
  expect(validateRawQuestion({ ...base, correct_answer: 'טים ברנרס-לי (Tim Berners-Lee)' }).ok).toBe(true);
});
