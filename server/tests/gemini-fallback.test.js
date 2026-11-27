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
