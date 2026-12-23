const { pool, resetDb, closeDb } = require('./helpers/db');
const { runGeneration } = require('../src/questions/generate');
const { createFakeProvider } = require('../src/questions/providers/fake');
const {
  stripNiqqud, lyricParts, completionMatches, sourceVerdict, createWikisourceClient, checkLyrics,
} = require('../src/questions/lyrics');
const { buildCompletePrompt } = require('../src/questions/providers/gemini');
const { QuotaExhaustedError } = require('../src/questions/retry');

beforeEach(resetDb);
afterAll(closeDb);

const q = (text, correct, wrong = ['ב ב', 'ג ג', 'ד ד']) => ({
  text, correct_answer: correct, wrong_answers: wrong.map(t => ({ text: t, closeness: 2 })), difficulty: 2, explanation: null,
});

test('stripNiqqud removes vowel marks only', () => {
  expect(stripNiqqud('מַה, מַה לַּיְלָה מִלֵּיל')).toBe('מה, מה לילה מליל');
});

test('lyricParts: the quoted start of the line and the optional song title', () => {
  expect(lyricParts(q('השלם את השורה מתוך "שיר העמק": \'מה, מה לילה מליל...\'', 'דממה ביזרעאל')))
    .toEqual({ stem: 'מה, מה לילה מליל', title: 'שיר העמק' });
  expect(lyricParts(q("השלם: 'אתמול היה טוב...',", 'ויהיה גם מחר'))).toEqual({ stem: 'אתמול היה טוב', title: null });
  expect(lyricParts(q('השלם: "ים של דמעות..."', 'בשתי עיני'))).toEqual({ stem: 'ים של דמעות', title: null });
  expect(lyricParts(q('השלם את השורה בלי נקודתיים', 'x'))).toBeNull();
  expect(lyricParts(q("השלם: 'אחת...'", 'x'))).toBeNull();
});

test('completionMatches: same words ignoring niqqud, punctuation, a leading ו and a repeated start', () => {
  expect(completionMatches('אתמול היה טוב', 'ויהיה גם מחר', 'יהיה גם מחר.')).toBe(true);
  expect(completionMatches('אתמול היה טוב', 'ויהיה גם מחר', 'אתמול היה טוב, ויהיה גם מחר')).toBe(true);
  expect(completionMatches('מה מה לילה מליל', 'דממה ביזרעאל', 'דְּמָמָה בְּיִזְרְעֶאל, שקט')).toBe(true);
  expect(completionMatches('פתאום קם אדם בבוקר', 'ומרגיש כי הוא עם ומתחיל ללכת', 'ומרגיש כי הוא עם')).toBe(true);
  expect(completionMatches('הנה הם באים ימים של', 'שקט', 'אור')).toBe(false);
  expect(completionMatches('הנה הם באים ימים של', 'שקט', '')).toBe(false);
  expect(completionMatches('פתאום קם אדם בבוקר', 'ומרגיש כי הוא עם ומתחיל ללכת', 'ומרגיש')).toBe(false);
  // Spelling variants with a doubled ו or י.
  expect(completionMatches('קום והתהלך בארץ', 'וודאי תפגוש בדרך', 'ודאי תפגוש בדרך שוב')).toBe(true);
  // The answer repeats the last word of the start of the line.
  expect(completionMatches('רואים רחוק, רואים', 'רואים שקוף', 'שקוף')).toBe(true);
  expect(completionMatches('רואים רחוק, רואים', 'שקוף', 'רואים שקוף')).toBe(true);
  expect(completionMatches('רואים רחוק, רואים', 'רואים שקוף', 'רחוק')).toBe(false);
});

test('sourceVerdict: confirmed, contradicted or unknown against a source text', () => {
  const poem = 'וְאוּלַי לֹא הָיוּ הַדְּבָרִים מֵעוֹלָם,\nאוּלַי\nמֵעוֹלָם לֹא הִשְׁכַּמְתִּי עִם שַׁחַר לַגָּן';
  expect(sourceVerdict(poem, 'ואולי לא היו הדברים מעולם', 'ואולי, מעולם לא השכמתי')).toBe('confirmed');
  expect(sourceVerdict(poem, 'ואולי לא היו הדברים מעולם', 'בכרמים')).toBe('contradicted');
  expect(sourceVerdict(poem, 'קום והתהלך בארץ', 'וודאי תפגוש בדרך')).toBe('unknown');
});

const ok = (body) => ({ ok: true, json: async () => body });

test('wikisource client: searches the line as a phrase, then reads the found page', async () => {
  const urls = [];
  const fetchFn = async (url) => {
    urls.push(new URL(url).searchParams);
    const p = urls[urls.length - 1];
    if (p.get('list') === 'search') return ok({ query: { search: [{ title: 'ואולי' }] } });
    return ok({ query: { pages: { 1: { extract: 'וְאוּלַי לֹא הָיוּ הַדְּבָרִים מֵעוֹלָם, אוּלַי מֵעוֹלָם לֹא הִשְׁכַּמְתִּי' } } } });
  };
  const ws = createWikisourceClient({ fetchFn, minIntervalMs: 0 });
  expect(await ws(q("השלם: 'ואולי לא היו הדברים מעולם...'", 'ואולי, מעולם לא השכמתי'))).toBe('confirmed');
  expect(urls[0].get('srsearch')).toBe('"ואולי לא היו הדברים מעולם"');
  expect(urls[1].get('titles')).toBe('ואולי');
  const down = createWikisourceClient({ fetchFn: async () => ({ ok: false, status: 503 }), minIntervalMs: 0 });
  expect(await down(q("השלם: 'ואולי לא היו הדברים...'", 'x'))).toBe('unknown');
});

test('blind prompt never shows the marked answer', () => {
  const prompt = buildCompletePrompt({ items: [{ stem: 'אתמול היה טוב', title: 'שיר' }] });
  expect(prompt).toContain('#0: (מתוך "שיר") אתמול היה טוב...');
  expect(prompt).not.toContain('מחר');
});

// Fake blind checker: answers by model, records which models were skipped.
function blindProvider(byModel, order = ['m1', 'm2', 'm3']) {
  const calls = [];
  return {
    calls,
    async complete({ items, skipModels }) {
      calls.push([...skipModels]);
      const model = order.find(m => !skipModels.includes(m));
      if (!model) throw new Error('no other model available');
      return { completions: items.map(it => byModel[model][it.stem] || ''), model };
    },
  };
}

test('checkLyrics: Wikisource decides when it knows the line; otherwise two other models must agree', async () => {
  const known = q("השלם: 'ואולי לא היו הדברים מעולם...'", 'ואולי, מעולם לא השכמתי');
  const wrongInSource = q("השלם: 'ואולי לא היו הדברים מעולם...'", 'בכרמים');
  const agreed = q("השלם: 'אתמול היה טוב...'", 'ויהיה גם מחר');
  const invented = q("השלם: 'הופה היי אנחנו...'", 'בדרך אל הים');
  const wikisource = async (x) => (x === known ? 'confirmed' : x === wrongInSource ? 'contradicted' : 'unknown');
  const provider = blindProvider({
    m1: { 'אתמול היה טוב': 'ויהיה גם מחר', 'הופה היי אנחנו': 'בדרך אל הים' },
    m2: { 'אתמול היה טוב': 'יהיה גם מחר' },
    m3: {},
  });
  const r = await checkLyrics({ provider, questions: [known, wrongInSource, agreed, invented], wikisource, generatorModel: 'm3' });
  expect(r.rejected).toBe(2);
  expect(r.passed.map(p => [p.correct_answer, p.needs_review, p.review_note])).toEqual([
    ['ואולי, מעולם לא השכמתי', true, 'אושר מול ויקיטקסט'],
    ['ויהיה גם מחר', true, 'שני מודלים השלימו את השורה בדיוק כך'],
  ]);
  // The generator model is never asked, and the second check uses a different model from the first.
  // m2 was unsure about the invented line, so a third model was looked for (none left).
  expect(provider.calls).toEqual([['m3'], ['m3', 'm1'], ['m3', 'm1', 'm2']]);
});

test('checkLyrics: an unsure model is replaced by the next one; a different completion rejects at once', async () => {
  const unsure = q("השלם: 'פתאום קם אדם בבוקר...'", 'ומרגיש כי הוא עם ומתחיל ללכת');
  const differs = q("השלם: 'פרח נתתי לנורית...'", 'פרח קטן וכחול');
  const unknown = async () => 'unknown';
  const provider = blindProvider({
    m1: { 'פתאום קם אדם בבוקר': '', 'פרח נתתי לנורית': 'תפוח נתנה לי נורית' },
    m2: { 'פתאום קם אדם בבוקר': 'ומרגיש כי הוא עם ומתחיל ללכת', 'פרח נתתי לנורית': 'פרח קטן וכחול' },
    m3: { 'פתאום קם אדם בבוקר': 'ומרגיש כי הוא עם' },
  });
  const asked = [];
  const orig = provider.complete;
  provider.complete = async (a) => { asked.push(a.items.map(i => i.stem)); return orig(a); };
  const r = await checkLyrics({ provider, questions: [unsure, differs], wikisource: unknown });
  expect(r.passed.map(p => p.correct_answer)).toEqual(['ומרגיש כי הוא עם ומתחיל ללכת']);
  expect(r.rejected).toBe(1);
  expect(asked).toEqual([['פתאום קם אדם בבוקר', 'פרח נתתי לנורית'], ['פתאום קם אדם בבוקר'], ['פתאום קם אדם בבוקר']]);
});

test('checkLyrics: two unsure models leave no way to reach two matches, so the third is not asked', async () => {
  const x = q("השלם: 'אתמול היה טוב...'", 'ויהיה גם מחר');
  const provider = blindProvider({ m1: {}, m2: {}, m3: { 'אתמול היה טוב': 'ויהיה גם מחר' } });
  const r = await checkLyrics({ provider, questions: [x], wikisource: async () => 'unknown' });
  expect(r).toEqual({ passed: [], rejected: 1 });
  expect(provider.calls).toEqual([[], ['m1']]);
});

test('checkLyrics: no second model available → rejected; quota exhaustion stops the run', async () => {
  const x = q("השלם: 'אתמול היה טוב...'", 'ויהיה גם מחר');
  const unknown = async () => 'unknown';
  const one = blindProvider({ m1: { 'אתמול היה טוב': 'ויהיה גם מחר' } }, ['m1']);
  expect(await checkLyrics({ provider: one, questions: [x], wikisource: unknown })).toEqual({ passed: [], rejected: 1 });
  const quota = { complete: async () => { throw new QuotaExhaustedError(); } };
  await expect(checkLyrics({ provider: quota, questions: [x], wikisource: unknown })).rejects.toBeInstanceOf(QuotaExhaustedError);
});

test('wiki topic generation: lyric questions that pass are saved inactive with a review note', async () => {
  await pool.query("UPDATE topics SET verify_source = 'wiki' WHERE slug = 'music'");
  const good = q("השלם: 'אתמול היה טוב...'", 'ויהיה גם מחר', ['ומחר יהיה אחרת', 'ויהיה עוד יותר טוב', 'ויהיה גם היום']);
  const bad = q("השלם: 'הופה היי אנחנו...'", 'בדרך אל הים', ['יוצאים לטיול', 'שרים יחד', 'חברים טובים']);
  const provider = Object.assign(createFakeProvider([[good, bad]]), blindProvider({
    m1: { 'אתמול היה טוב': 'ויהיה גם מחר' }, m2: { 'אתמול היה טוב': 'ויהיה גם מחר' }, m3: {},
  }));
  provider.verify = async ({ questions }) => questions.map(() => true);
  const r = await runGeneration({
    provider, topicSlug: 'music', difficulty: 2, count: 2, batchSize: 2, delayMs: 0,
    wiki: async () => '', wikisource: async () => 'unknown',
  });
  expect(r).toMatchObject({ inserted: 1, rejected: 1, pending: 1 });
  const { rows } = await pool.query('SELECT correct_answer, is_active, needs_review, review_note FROM questions');
  expect(rows).toEqual([{ correct_answer: 'ויהיה גם מחר', is_active: false, needs_review: true, review_note: 'שני מודלים השלימו את השורה בדיוק כך' }]);
});
