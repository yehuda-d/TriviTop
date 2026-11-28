const { pool, resetDb, closeDb } = require('./helpers/db');
const { runGeneration } = require('../src/questions/generate');
const { createFakeProvider } = require('../src/questions/providers/fake');

beforeEach(resetDb);
afterAll(closeDb);

const q = (text, correct = 'א', wrong = ['ב', 'ג', 'ד']) => ({
  text, correct_answer: correct, wrong_answers: wrong.map(t => ({ text: t, closeness: 2 })), difficulty: 1, explanation: 'הסבר',
});
const DISTINCT = ['מי כתב את התקווה?', 'באיזו שנה נחתם הסכם השלום עם מצרים?', 'מה שמו של ראש הממשלה הראשון?',
  'איזו עיר הייתה בירת ממלכת יהודה?', 'מתי הוכרזה העצמאות?', 'מי היה הנשיא השני?', 'איזה ים נמצא בדרום הארץ?', 'מהו ההר הגבוה בישראל?'];

test('runGeneration counts inserted, skipped and invalid', async () => {
  const batch = [...DISTINCT.map(t => q(t)), q('שאלה עם תשובות כפולות', 'א', ['א', 'ב', 'ג']), q(DISTINCT[0])];
  const provider = createFakeProvider([batch]);
  const result = await runGeneration({ provider, topicSlug: 'israel', difficulty: 1, count: 10, batchSize: 10, delayMs: 0 });
  expect(result).toEqual({ inserted: 8, skipped: 1, invalid: 1, rejected: 0 });
  const { rows } = await pool.query("SELECT DISTINCT source FROM questions");
  expect(rows).toEqual([{ source: 'llm' }]);
});

test('a provider failure on one batch does not stop the run', async () => {
  const provider = createFakeProvider([new Error('quota'), DISTINCT.slice(0, 5).map(t => q(t))]);
  const result = await runGeneration({ provider, topicSlug: 'israel', difficulty: 1, count: 10, batchSize: 5, delayMs: 0, log: () => {} });
  expect(result).toEqual({ inserted: 5, skipped: 0, invalid: 0, rejected: 0 });
});

test('passes recent topic texts as avoid list', async () => {
  const provider = createFakeProvider([[q(DISTINCT[0])], []]);
  await runGeneration({ provider, topicSlug: 'israel', difficulty: 1, count: 2, batchSize: 1, delayMs: 0 });
  expect(provider.calls[1].avoid).toContain(DISTINCT[0]);
  expect(provider.calls[0]).toMatchObject({ topicName: 'ידיעת ישראל', difficulty: 1, count: 1 });
});
