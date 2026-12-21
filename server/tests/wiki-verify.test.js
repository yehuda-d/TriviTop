const { pool, resetDb, closeDb } = require('./helpers/db');
const { runGeneration } = require('../src/questions/generate');
const { createFakeProvider } = require('../src/questions/providers/fake');
const { createWikiClient, searchTerms, isLyricQuestion } = require('../src/questions/wiki');
const { buildVerifyPrompt } = require('../src/questions/providers/gemini');

beforeEach(resetDb);
afterAll(closeDb);

const q = (text, correct, wrong = ['ב', 'ג', 'ד']) => ({
  text, correct_answer: correct, wrong_answers: wrong.map(t => ({ text: t, closeness: 2 })), difficulty: 1, explanation: 'הסבר',
});

test('searchTerms: quoted titles first, then the answer; abbreviations are not titles', () => {
  expect(searchTerms(q('מי הלחין את "בלדה לחובש"?', 'אפי נצר'))).toEqual(['בלדה לחובש', 'אפי נצר']);
  expect(searchTerms(q('מי שר בלהקת שב"ק ס\'?', 'פיני'))).toEqual(['פיני', 'מי שר בלהקת שב ק ס']);
});

test('isLyricQuestion spots "complete the line" questions', () => {
  expect(isLyricQuestion(q('השלם: אין לי ארץ...', 'אחרת'))).toBe(true);
  expect(isLyricQuestion(q('מי שר את "חי"?', 'עפרה חזה'))).toBe(false);
});

const ok = (body) => ({ ok: true, json: async () => body });
const pagesFor = (term) => ({ query: { pages: { 1: { index: 1, title: term, extract: `על ${term}` } } } });

test('wiki client: one search+extract request per term, cached, joined page intros', async () => {
  const urls = [];
  const fetchFn = async (url) => { urls.push(url); return ok(pagesFor(new URL(url).searchParams.get('gsrsearch'))); };
  const wiki = createWikiClient({ fetchFn, minIntervalMs: 0 });
  const question = q('מי הלחין את "בלדה לחובש"?', 'אפי נצר');
  expect(await wiki(question)).toBe('[בלדה לחובש] על בלדה לחובש\n[אפי נצר] על אפי נצר');
  await wiki(question);
  expect(urls).toHaveLength(2);
});

test('wiki client backs off and retries on 429; a lasting failure gives no context', async () => {
  const waits = [];
  let calls = 0;
  const fetchFn = async () => (++calls === 1
    ? { ok: false, status: 429, headers: { get: () => '2' } }
    : ok(pagesFor('x')));
  const wiki = createWikiClient({ fetchFn, minIntervalMs: 0, wait: async (ms) => { waits.push(ms); } });
  expect(await wiki(q('מה "x"?', 'x'))).toBe('[x] על x');
  expect(waits).toContain(2000);
  const down = createWikiClient({ fetchFn: async () => ({ ok: false, status: 503 }), minIntervalMs: 0 });
  expect(await down(q('x?', 'y'))).toBe('');
});

test('verify prompt carries each question\'s source and the source-only rule', () => {
  const prompt = buildVerifyPrompt({ topicName: 'שירים', questions: [q('א?', 'ב1')], contexts: ['מקור כלשהו'] });
  expect(prompt).toContain('מקור:\nמקור כלשהו');
  expect(prompt).toContain('המקור שמצורף לשאלה מאשר במפורש');
  expect(buildVerifyPrompt({ topicName: 'שירים', questions: [q('א?', 'ב1')] })).not.toContain('מקור');
});

test('wiki topic: verifier gets Wikipedia context; checked lyric questions are saved inactive for review', async () => {
  await pool.query("UPDATE topics SET verify_source = 'wiki' WHERE slug = 'music'");
  const fact = q('מי הלחין את "בלדה לחובש"?', 'אפי נצר', ['יאיר רוזנבלום', 'משה וילנסקי', 'נחום היימן']);
  const lyric = q('השלם: אין לי ארץ...', 'אחרת', ['קטנה', 'טובה', 'שלי']);
  const seen = [];
  const provider = createFakeProvider([[fact, lyric]]);
  provider.verify = async ({ questions, contexts }) => { seen.push(contexts); return questions.map(() => true); };
  const wiki = async (question) => `הקשר ל-${question.correct_answer}`;
  const wikisource = async () => 'confirmed';
  const r = await runGeneration({ provider, topicSlug: 'music', difficulty: 1, count: 2, batchSize: 2, delayMs: 0, wiki, wikisource });
  expect(r).toMatchObject({ inserted: 2, rejected: 0, pending: 1 });
  expect(seen).toEqual([['הקשר ל-אפי נצר']]);
  const { rows } = await pool.query('SELECT correct_answer, is_active, needs_review FROM questions ORDER BY id');
  expect(rows).toEqual([
    { correct_answer: 'אפי נצר', is_active: true, needs_review: false },
    { correct_answer: 'אחרת', is_active: false, needs_review: true },
  ]);
});
