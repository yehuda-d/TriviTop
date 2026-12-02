const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { answerInQuestion, deactivateLeakyQuestions } = require('../src/questions/leak');
const { validateRawQuestion } = require('../src/questions/validate');
const { buildPathLevels } = require('../scripts/seed-path');

let user, auth, topicId;
beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 200 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
  topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
});
afterAll(closeDb);

const start = (body) => request(app).post('/api/quiz/start').set(auth).send(body);
const setLength = (ids, len) => pool.query("UPDATE questions SET text = rpad('ש', $2, 'א') || '?' WHERE id = ANY($1)", [ids, len]);

describe('answer written in the question', () => {
  test('detects the answer as a word in the question, with a Hebrew prefix too', () => {
    expect(answerInQuestion('מי היה אבא של בני קורח?', 'קורח')).toBe(true);
    expect(answerInQuestion('מי הייתה אמא של אדוניה בן חגית?', 'חגית')).toBe(true);
    expect(answerInQuestion('באיזו יבשת נמצאת דרום אפריקה?', 'אפריקה')).toBe(true);
    expect(answerInQuestion('איך קראו לאח של משה?', 'אהרון')).toBe(false);
    expect(answerInQuestion('מהי בירת צרפת?', 'פריז')).toBe(false);
    expect(answerInQuestion('כמה רגליים יש לעכביש?', 'עכ')).toBe(false); // part of a word is fine
  });

  test('new questions like that are rejected', () => {
    const q = { text: 'מי היה אבא של בני קורח?', correct_answer: 'קורח', wrong_answers: ['משה', 'אהרון', 'יצהר'], difficulty: 1 };
    expect(validateRawQuestion(q)).toEqual({ ok: false, reason: 'answer_in_question' });
  });

  test('existing ones are turned off', async () => {
    const [bad] = await seedQuestions('history', 1, 1, () => 'קורח');
    const [good] = await seedQuestions('history', 1, 1, () => 'אהרון');
    await pool.query("UPDATE questions SET text = 'מי היה אבא של בני קורח?' WHERE id = $1", [bad]);
    expect(await deactivateLeakyQuestions(pool)).toBe(1);
    const { rows } = await pool.query('SELECT id, is_active FROM questions WHERE id = ANY($1) ORDER BY id', [[bad, good]]);
    expect(rows.map(r => r.is_active)).toEqual([false, true]);
  });
});

describe('reverse mode: easy, short, 7 seconds', () => {
  test('free reverse: 7 seconds, easy questions only, short ones first', async () => {
    const easyLong = await seedQuestions('history', 1, 10);
    const easyShort = await seedQuestions('history', 1, 10);
    await seedQuestions('history', 3, 20);
    await setLength(easyLong, 80);
    await setLength(easyShort, 30);
    const { body: s } = await start({ mode: 'free', topicId, difficulty: 3, reverse: true });
    expect(s.questionSeconds).toBe(7);
    expect(s.questions.map(q => q.id).sort((a, b) => a - b)).toEqual(easyShort);
  });

  test('falls back to longer easy questions when short ones run out', async () => {
    const ids = await seedQuestions('history', 1, 12);
    await setLength(ids, 80);
    const { body: s } = await start({ mode: 'free', topicId, difficulty: 1, reverse: true });
    expect(s.questions).toHaveLength(10);
  });

  test('normal free play keeps 20 seconds', async () => {
    await seedQuestions('history', 1, 12);
    expect((await start({ mode: 'free', topicId, difficulty: 1 })).body.questionSeconds).toBe(20);
  });

  test('reverse path levels: 7 seconds and easy questions', async () => {
    await seedQuestions('history', 1, 20);
    await seedQuestions('history', 3, 20);
    const { rows: [lvl] } = await pool.query('SELECT id FROM path_levels WHERE world = 1 AND idx = 5');
    await pool.query('UPDATE path_levels SET topic_id = $1, difficulty_mix = $2 WHERE id = $3', [topicId, { 1: 0, 2: 0, 3: 100 }, lvl.id]);
    await pool.query('INSERT INTO user_level_progress (user_id, level_id, stars, best_score) SELECT $1, id, 3, 15 FROM path_levels WHERE world = 1 AND idx < 5', [user.id]);
    const { body: s } = await start({ mode: 'path', levelId: lvl.id });
    expect(s.questionSeconds).toBe(7);
    const { rows } = await pool.query('SELECT DISTINCT difficulty FROM questions WHERE id = ANY($1)', [s.questions.map(q => q.id)]);
    expect(rows).toEqual([{ difficulty: 1 }]);
  });
});

test('every path level has its own topic (no mixed levels)', () => {
  const topics = Array.from({ length: 20 }, (_, i) => ({ id: i + 1 }));
  const levels = buildPathLevels(topics);
  expect(levels.every(l => l.topic_id !== null)).toBe(true);
  for (let i = 1; i < levels.length; i++) expect(levels[i].topic_id).not.toBe(levels[i - 1].topic_id);
});
