const { createGeminiProvider } = require('../src/questions/providers/gemini');

const item = { text: 'שאלה לדוגמה?', correct_answer: 'א', wrong_answers: [{ text: 'ב', closeness: 2 }, { text: 'ג', closeness: 2 }, { text: 'ד', closeness: 2 }], explanation: 'x' };

test('falls back to the next model when the first is overloaded', async () => {
  const calls = [];
  const client = { models: { generateContent: async ({ model }) => {
    calls.push(model);
    if (model === 'm1') throw Object.assign(new Error('high demand'), { status: 503 });
    return { text: JSON.stringify([item]) };
  } } };
  const p = createGeminiProvider({ apiKey: 'k', models: ['m1', 'm2'], client, retry: { retries: 0, baseDelayMs: 1, timeoutMs: 1000 } });
  const out = await p.generate({ topicName: 'היסטוריה', difficulty: 1, count: 1, avoid: [] });
  expect(out).toEqual([{ ...item, difficulty: 1 }]);
  expect(calls).toEqual(['m1', 'm2']);
});

test('GEMINI_MODEL accepts a comma-separated list', () => {
  process.env.GEMINI_MODEL = 'a, b';
  const p = createGeminiProvider({ apiKey: 'k', client: { models: {} } });
  expect(p.name).toBe('gemini:a,b');
  delete process.env.GEMINI_MODEL;
});

test('verify maps verdicts back to questions by index, missing ones count as rejected', async () => {
  let prompt;
  const client = { models: { generateContent: async ({ contents }) => {
    prompt = contents;
    return { text: JSON.stringify([{ index: 0, ok: true }, { index: 2, ok: false }]) };
  } } };
  const p = createGeminiProvider({ apiKey: 'k', models: ['m1'], client, retry: { retries: 0, baseDelayMs: 1, timeoutMs: 1000 } });
  const qs = [item, { ...item, text: 'שאלה ב?' }, { ...item, text: 'שאלה ג?' }];
  expect(await p.verify({ topicName: 'היסטוריה', questions: qs })).toEqual([true, false, false]);
  expect(prompt).toContain('שאלה ב?');
  expect(prompt).toContain('תשובה מסומנת כנכונה: א');
});

const quotaErr = () => Object.assign(
  new Error('429 RESOURCE_EXHAUSTED quota exceeded: generate_content_free_tier_requests, GenerateRequestsPerDayPerProjectPerModel-FreeTier'),
  { status: 429 });

test('a model whose daily quota is used up is skipped without retries for the rest of the run', async () => {
  const calls = [];
  const client = { models: { generateContent: async ({ model }) => {
    calls.push(model);
    if (model === 'm1') throw quotaErr();
    return { text: JSON.stringify([item]) };
  } } };
  const p = createGeminiProvider({ apiKey: 'k', models: ['m1', 'm2'], client, retry: { retries: 3, baseDelayMs: 1, timeoutMs: 1000 } });
  await p.generate({ topicName: 'היסטוריה', difficulty: 1, count: 1, avoid: [] });
  await p.generate({ topicName: 'היסטוריה', difficulty: 1, count: 1, avoid: [] });
  expect(calls).toEqual(['m1', 'm2', 'm2']);
});

test('when every model is out of daily quota, a QuotaExhaustedError stops the run', async () => {
  const { QuotaExhaustedError } = require('../src/questions/retry');
  const client = { models: { generateContent: async () => { throw quotaErr(); } } };
  const p = createGeminiProvider({ apiKey: 'k', models: ['m1', 'm2'], client, retry: { retries: 3, baseDelayMs: 1, timeoutMs: 1000 } });
  await expect(p.generate({ topicName: 'x', difficulty: 1, count: 1, avoid: [] })).rejects.toBeInstanceOf(QuotaExhaustedError);
});

test('runGeneration rethrows QuotaExhaustedError (also from verification) instead of looping', async () => {
  const { QuotaExhaustedError } = require('../src/questions/retry');
  const { runGeneration } = require('../src/questions/generate');
  const provider = { generate: async () => [item], verify: async () => { throw new QuotaExhaustedError(); } };
  await expect(runGeneration({ provider, topicSlug: 'history', difficulty: 1, count: 40, batchSize: 10, delayMs: 0, log: () => {} }))
    .rejects.toBeInstanceOf(QuotaExhaustedError);
});

afterAll(() => require('../src/db').end());

test('after a fallback, the next call starts from the model that worked', async () => {
  const calls = [];
  let busy = true;
  const client = { models: { generateContent: async ({ model }) => {
    calls.push(model);
    if (model === 'm1' && busy) throw Object.assign(new Error('high demand'), { status: 503 });
    return { text: JSON.stringify([item]) };
  } } };
  const p = createGeminiProvider({ apiKey: 'k', models: ['m1', 'm2', 'm3'], client, retry: { retries: 0, baseDelayMs: 1, timeoutMs: 1000 } });
  await p.generate({ topicName: 'x', difficulty: 1, count: 1, avoid: [] });
  busy = false;
  await p.generate({ topicName: 'x', difficulty: 1, count: 1, avoid: [] });
  expect(calls).toEqual(['m1', 'm2', 'm2']);
});
