const { pool, resetDb, closeDb, seedQuestions } = require('./helpers/db');
const { runGeneration } = require('../src/questions/generate');
const { planFill, getCounts } = require('../src/questions/fill');

beforeEach(resetDb);
afterAll(closeDb);

const q = (text) => ({ text, correct_answer: 'א', wrong_answers: [{ text: 'ב' }, { text: 'ג' }, { text: 'ד' }], explanation: 'x' });

test('questions rejected by the verification pass are not inserted', async () => {
  const batch = [q('שאלה ראשונה לבדיקה?'), q('שאלה שנייה שונה לגמרי?'), q('עוד משהו אחר לגמרי כאן?')];
  const provider = {
    generate: async () => batch,
    verify: async ({ questions }) => questions.map(x => x.text !== 'שאלה שנייה שונה לגמרי?'),
  };
  const r = await runGeneration({ provider, topicSlug: 'history', difficulty: 1, count: 3, batchSize: 3, delayMs: 0 });
  expect(r).toEqual({ inserted: 2, skipped: 0, invalid: 0, rejected: 1 });
  const { rows } = await pool.query('SELECT text FROM questions ORDER BY id');
  expect(rows.map(x => x.text)).not.toContain('שאלה שנייה שונה לגמרי?');
});

test('a failing verification call inserts nothing from that batch', async () => {
  const provider = { generate: async () => [q('שאלה כלשהי לבדיקה?')], verify: async () => { throw new Error('busy'); } };
  const r = await runGeneration({ provider, topicSlug: 'history', difficulty: 1, count: 1, batchSize: 1, delayMs: 0, log: () => {} });
  expect(r).toEqual({ inserted: 0, skipped: 0, invalid: 0, rejected: 1 });
});

test('planFill tops each topic/difficulty up to the target, capped per job', () => {
  const counts = [
    { slug: 'history', difficulty: 1, n: 195 },
    { slug: 'history', difficulty: 2, n: 0 },
    { slug: 'cars', difficulty: 1, n: 250 },
  ];
  // thinnest first, so a run that stops early (quota) still grows the emptiest topics
  expect(planFill(counts, { target: 200, maxPerJob: 40 })).toEqual([
    { topicSlug: 'history', difficulty: 2, count: 40 },
    { topicSlug: 'history', difficulty: 1, count: 5 },
  ]);
});

test('getCounts covers every active non-flags topic and difficulty, counting active questions only', async () => {
  await seedQuestions('history', 2, 3);
  await pool.query("UPDATE questions SET is_active = false WHERE id = (SELECT min(id) FROM questions)");
  const counts = await getCounts(pool);
  // 19 general topics (flags excluded) + 12 special topics, each needs its own question bank
  expect(counts).toHaveLength((19 + 12) * 3);
  expect(counts.some(c => c.slug === 'friends')).toBe(true);
  expect(counts.find(c => c.slug === 'history' && c.difficulty === 2).n).toBe(2);
  expect(counts.some(c => c.slug === 'flags')).toBe(false);
});

test('getStats counts active questions per difficulty and disabled ones', async () => {
  const { getStats } = require('../scripts/stats');
  await seedQuestions('history', 1, 2);
  await seedQuestions('history', 3, 1);
  await pool.query('UPDATE questions SET is_active = false WHERE id = (SELECT min(id) FROM questions)');
  const history = (await getStats(pool)).find(r => r.slug === 'history');
  expect(history).toEqual({ slug: 'history', d1: 1, d2: 0, d3: 1, disabled: 1 });
});
