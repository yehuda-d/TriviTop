const { GoogleGenAI, Type } = require('@google/genai');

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

function createGeminiProvider({ apiKey = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL || 'gemini-2.5-flash' } = {}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  const ai = new GoogleGenAI({ apiKey });
  return {
    name: `gemini:${model}`,
    async generate(args) {
      const response = await ai.models.generateContent({
        model,
        contents: buildPrompt(args),
        config: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA, temperature: 0.9 },
      });
      const items = JSON.parse(response.text);
      return items.map(item => ({ ...item, difficulty: args.difficulty }));
    },
  };
}

module.exports = { createGeminiProvider, buildPrompt };
