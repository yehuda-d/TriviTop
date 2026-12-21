const { GoogleGenAI, Type } = require('@google/genai');
const { withRetry, isTransient, isQuotaExhausted, QuotaExhaustedError } = require('../retry');

const DIFFICULTY_HE = {
  1: 'קל — ידע כללי שכל ישראלי ממוצע יודע',
  2: 'בינוני — דורש קצת ידע בתחום',
  3: 'קשה — למביני עניין ומומחים',
};

const RESPONSE_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      text: { type: Type.STRING },
      correct_answer: { type: Type.STRING },
      wrong_answers: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: { text: { type: Type.STRING }, closeness: { type: Type.INTEGER } },
          required: ['text', 'closeness'],
        },
      },
      explanation: { type: Type.STRING },
    },
    required: ['text', 'correct_answer', 'wrong_answers', 'explanation'],
  },
};

function buildPrompt({ topicName, difficulty, count, avoid }) {
  return [
    `כתוב ${count} שאלות טריוויה בעברית בנושא "${topicName}".`,
    `רמת קושי: ${DIFFICULTY_HE[difficulty]}.`,
    'כללים:',
    '- לכל שאלה תשובה נכונה אחת בלבד, שאינה שנויה במחלוקת.',
    '- 3 תשובות שגויות סבירות. לכל תשובה שגויה closeness: 1 = רחוקה בבירור, 2 = סבירה, 3 = קרובה מאוד ומבלבלת.',
    '- אל תשאל שאלות שהתשובה שלהן משתנה עם הזמן (שיאים, "כיום", "נכון לעכשיו", אנשים בתפקיד).',
    difficulty === 1
      ? '- שאלות קצרות ופשוטות: עד 8 מילים (למשל "איך קראו לאח של משה?"), כל תשובה עד 30 תווים.'
      : '- שאלה עד 150 תווים, כל תשובה עד 40 תווים.',
    '- התשובה הנכונה אסור שתופיע בשאלה עצמה, ואסור שהניסוח יסגיר אותה (לא "מי היה אבא של בני קורח?").',
    '- explanation: משפט אחד קצר שמסביר את התשובה הנכונה.',
    '- עברית תקינה וטבעית, בלי ניקוד.',
    avoid.length ? `אל תחזור על השאלות האלה או על שאלות דומות להן:\n${avoid.map(t => `- ${t}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

// Newest flash models first, lite models last. Each has its own free daily quota, so more models = more questions a day.
const DEFAULT_MODELS = [
  'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash',
  'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite',
];
// Free-tier models are often overloaded: one quick retry, then move on to the next model.
const DEFAULT_RETRY = { retries: 1, baseDelayMs: 3000, timeoutMs: 120000 };

function modelsFromEnv() {
  const raw = process.env.GEMINI_MODEL;
  return raw ? raw.split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_MODELS;
}

// Tries each model in order; a model that stays overloaded after retries falls through to the next.
const VERIFY_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: { index: { type: Type.INTEGER }, ok: { type: Type.BOOLEAN }, reason: { type: Type.STRING } },
    required: ['index', 'ok'],
  },
};

// contexts (optional, one per question): source text (e.g. Wikipedia extracts) that must back the answer.
function buildVerifyPrompt({ topicName, questions, contexts }) {
  const list = questions.map((q, i) => [
    `#${i}: ${q.text}`,
    `תשובה מסומנת כנכונה: ${q.correct_answer}`,
    `תשובות שגויות: ${q.wrong_answers.map(w => w.text).join(' | ')}`,
    contexts ? `מקור:\n${contexts[i] || '(לא נמצא מקור)'}` : '',
  ].filter(Boolean).join('\n')).join('\n\n');
  return [
    `אתה בודק עובדות קפדן לשאלות טריוויה בעברית בנושא "${topicName}".`,
    'לכל שאלה החזר ok=true רק אם כל התנאים מתקיימים:',
    contexts
      ? '- המקור שמצורף לשאלה מאשר במפורש שהתשובה המסומנת נכונה. אם המקור לא מזכיר את העובדה, או שאין מקור – ok=false, גם אם נראה לך שהתשובה נכונה.'
      : null,
    '- התשובה המסומנת כנכונה אכן נכונה עובדתית.',
    '- אף אחת מהתשובות השגויות אינה נכונה גם היא (יש בדיוק תשובה נכונה אחת).',
    '- השאלה ברורה, חד-משמעית, ולא תלויה בזמן ("כיום", שיאים, בעלי תפקיד נוכחיים).',
    '- התשובה הנכונה לא כתובה בשאלה ולא ניתן לנחש אותה מהניסוח.',
    '- העברית תקינה וטבעית.',
    'אם יש ספק — ok=false וכתוב reason קצר.',
    '',
    list,
  ].filter(l => l !== null).join('\n');
}

const COMPLETE_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: { index: { type: Type.INTEGER }, continuation: { type: Type.STRING } },
    required: ['index', 'continuation'],
  },
};

// Blind lyric check: only the start of each line (and the song title, when known), never the marked answer.
function buildCompletePrompt({ items }) {
  return [
    'לפניך תחילות של שורות משירים עבריים.',
    'לכל אחת כתוב את ההמשך הישיר והמדויק שלה לפי מילות השיר המקורי: רק המילים שבאות מיד אחריה, עד סוף השורה.',
    'בלי ניקוד. אם אינך יודע בוודאות את המילים המדויקות, החזר continuation ריק. אל תנחש ואל תמציא.',
    '',
    ...items.map((it, i) => `#${i}: ${it.title ? `(מתוך "${it.title}") ` : ''}${it.stem}...`),
  ].join('\n');
}

function createGeminiProvider({ apiKey = process.env.GEMINI_API_KEY, models = modelsFromEnv(), client, retry = DEFAULT_RETRY } = {}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  const ai = client || new GoogleGenAI({ apiKey });

  // Models out of daily quota (or unavailable) are skipped for the rest of the run.
  const dead = new Set();
  // Start from the model that answered last time, instead of re-trying busy ones on every batch.
  let preferred = 0;
  // The model that answered the last call (the blind lyric check skips the model that wrote the question).
  let lastModel = null;

  // skip: models not to use for this call (they stay usable for later calls).
  async function callJson(contents, responseSchema, temperature, skip = []) {
    let lastErr;
    let tried = false;
    for (let i = 0; i < models.length; i++) {
      const index = (preferred + i) % models.length;
      const model = models[index];
      if (dead.has(model) || skip.includes(model)) continue;
      tried = true;
      try {
        const response = await withRetry(() => ai.models.generateContent({
          model,
          contents,
          config: { responseMimeType: 'application/json', responseSchema, temperature },
        }), retry);
        const parsed = JSON.parse(response.text);
        if (!skip.length) preferred = index;
        lastModel = model;
        return parsed;
      } catch (err) {
        lastErr = err;
        if (isQuotaExhausted(err) || /NOT_FOUND|no longer available/i.test(String(err.message))) {
          dead.add(model);
          continue;
        }
        if (!isTransient(err)) throw err;
      }
    }
    if (models.every(m => dead.has(m))) throw new QuotaExhaustedError();
    throw lastErr || new Error(tried ? 'no model answered' : 'no other model available');
  }
  return {
    name: `gemini:${models.join(',')}`,
    get lastModel() { return lastModel; },
    async generate(args) {
      const items = await callJson(buildPrompt(args), RESPONSE_SCHEMA, 0.9);
      return items.map(item => ({ ...item, difficulty: args.difficulty }));
    },
    async verify(args) {
      const verdicts = await callJson(buildVerifyPrompt(args), VERIFY_SCHEMA, 0);
      const ok = new Map(verdicts.map(v => [v.index, v.ok === true]));
      return args.questions.map((_, i) => ok.get(i) === true);
    },
    // items: [{ stem, title }] → { completions: one string per item ('' = the model does not know), model }.
    async complete({ items, skipModels = [] }) {
      const out = await callJson(buildCompletePrompt({ items }), COMPLETE_SCHEMA, 0, skipModels);
      const byIndex = new Map(out.map(o => [o.index, typeof o.continuation === 'string' ? o.continuation : '']));
      return { completions: items.map((_, i) => byIndex.get(i) || ''), model: lastModel };
    },
  };
}

module.exports = { createGeminiProvider, buildPrompt, buildVerifyPrompt, buildCompletePrompt, DEFAULT_MODELS };
