const { GoogleGenAI, Type } = require('@google/genai');
const { withRetry, isTransient } = require('../retry');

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
    '- שאלה עד 150 תווים, כל תשובה עד 40 תווים.',
    '- explanation: משפט אחד קצר שמסביר את התשובה הנכונה.',
    '- עברית תקינה וטבעית, בלי ניקוד.',
    avoid.length ? `אל תחזור על השאלות האלה או על שאלות דומות להן:\n${avoid.map(t => `- ${t}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

const DEFAULT_MODELS = ['gemini-3.6-flash', 'gemini-3.1-flash-lite'];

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

function buildVerifyPrompt({ topicName, questions }) {
  const list = questions.map((q, i) => [
    `#${i}: ${q.text}`,
    `תשובה מסומנת כנכונה: ${q.correct_answer}`,
    `תשובות שגויות: ${q.wrong_answers.map(w => w.text).join(' | ')}`,
  ].join('\n')).join('\n\n');
  return [
    `אתה בודק עובדות קפדן לשאלות טריוויה בעברית בנושא "${topicName}".`,
    'לכל שאלה החזר ok=true רק אם כל התנאים מתקיימים:',
    '- התשובה המסומנת כנכונה אכן נכונה עובדתית.',
    '- אף אחת מהתשובות השגויות אינה נכונה גם היא (יש בדיוק תשובה נכונה אחת).',
    '- השאלה ברורה, חד-משמעית, ולא תלויה בזמן ("כיום", שיאים, בעלי תפקיד נוכחיים).',
    '- העברית תקינה וטבעית.',
    'אם יש ספק — ok=false וכתוב reason קצר.',
    '',
    list,
  ].join('\n');
}

function createGeminiProvider({ apiKey = process.env.GEMINI_API_KEY, models = modelsFromEnv(), client, retry } = {}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  const ai = client || new GoogleGenAI({ apiKey });

  async function callJson(contents, responseSchema, temperature) {
    let lastErr;
    for (const model of models) {
      try {
        const response = await withRetry(() => ai.models.generateContent({
          model,
          contents,
          config: { responseMimeType: 'application/json', responseSchema, temperature },
        }), retry);
        return JSON.parse(response.text);
      } catch (err) {
        lastErr = err;
        if (!isTransient(err) && !/NOT_FOUND|no longer available/i.test(String(err.message))) throw err;
      }
    }
    throw lastErr;
  }
  return {
    name: `gemini:${models.join(',')}`,
    async generate(args) {
      const items = await callJson(buildPrompt(args), RESPONSE_SCHEMA, 0.9);
      return items.map(item => ({ ...item, difficulty: args.difficulty }));
    },
    async verify(args) {
      const verdicts = await callJson(buildVerifyPrompt(args), VERIFY_SCHEMA, 0);
      const ok = new Map(verdicts.map(v => [v.index, v.ok === true]));
      return args.questions.map((_, i) => ok.get(i) === true);
    },
  };
}

module.exports = { createGeminiProvider, buildPrompt, buildVerifyPrompt, DEFAULT_MODELS };
