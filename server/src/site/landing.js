// Data and pure helpers for the public landing pages (/, /topics/:slug).
// topicSamples.json holds 10 hand-checked questions per topic, picked from the live question bank;
// the daily question on the home page rotates through the same checked pool.
const samples = require('./topicSamples.json');

const TOPICS = [
  ['history', 'היסטוריה', '🏛️', 'מהאימפריות של העולם העתיק ועד המאה העשרים: מלכים, מלחמות, מהפכות ותגליות ששינו את העולם.'],
  ['tanakh', 'תנ"ך', '📜', 'מבראשית ועד דברי הימים: דמויות, סיפורים, נביאים ומלכים מהתנ"ך.'],
  ['israel', 'ידיעת ישראל', '🇮🇱', 'הרים, נחלים, ערים ואתרים: כמה טוב אתם מכירים את הארץ?'],
  ['geography', 'גיאוגרפיה', '🌍', 'בירות, נהרות, הרים ומדבריות מכל היבשות.'],
  ['flags', 'דגלים', '🚩', 'מזהים מדינה לפי הדגל שלה? הנה כמה דגלים לבדוק את עצמכם.'],
  ['science', 'מדע', '🔬', 'פיזיקה, כימיה וביולוגיה: השאלות שמאחורי הדברים שקורים סביבנו.'],
  ['space', 'חלל', '🚀', 'כוכבי לכת, כוכבים, גלקסיות ומשימות חלל.'],
  ['nature', 'טבע', '🌿', 'בעלי חיים, צמחים ותופעות טבע מרתקות.'],
  ['body', 'גוף האדם', '🫀', 'איברים, מערכות ותאים: מה אתם יודעים על הגוף שלכם?'],
  ['sports', 'ספורט', '⚽', 'כדורגל, כדורסל, טניס ועוד: חוקים, מונחים ומשחקים.'],
  ['movies', 'סרטים', '🎬', 'במאים, שחקנים ודמויות מהסרטים הגדולים, מהוליווד ומהקולנוע הישראלי.'],
  ['tv', 'טלוויזיה וסדרות', '📺', 'סדרות אהובות, דמויות בלתי נשכחות וסיטקומים קלאסיים.'],
  ['music', 'מוזיקה', '🎵', 'כלי נגינה, מלחינים, להקות ושירים ישראליים.'],
  ['literature', 'ספרות', '📚', 'סופרים, ספרים ודמויות מהספרות העברית והעולמית.'],
  ['mythology', 'מיתולוגיה', '⚡', 'אלים, גיבורים ויצורים מהמיתולוגיה היוונית, הרומית, הנורדית והמצרית.'],
  ['food', 'אוכל', '🍔', 'מטבחים מכל העולם, מרכיבים ומאכלים, והמדע שמאחורי האוכל.'],
  ['cars', 'רכבים', '🚗', 'איך עובד הרכב: מנוע, בלמים, תיבת הילוכים ועוד.'],
  ['brands', 'מותגים', '🏷️', 'החברות והמותגים שמוכרים לכולנו, ומי עומד מאחוריהם.'],
  ['tech', 'טכנולוגיה', '📱', 'מחשבים, אינטרנט, קבצים ובינה מלאכותית.'],
  ['code', 'קוד ותכנות', '💻', 'מושגי תכנות, Git, מבני נתונים ומסדי נתונים.'],
].map(([slug, name, icon, intro]) => ({ slug, name, icon, intro, questions: samples[slug] }));

const topicBySlug = (slug) => TOPICS.find(t => t.slug === slug);

// iPadOS in desktop mode reports itself as a Mac; it lands on 'desktop', whose main button is the browser too.
function deviceOf(ua) {
  const s = String(ua || '');
  if (/iPhone|iPad|iPod/i.test(s)) return 'ios';
  if (/Android/i.test(s)) return 'android';
  return 'desktop';
}

const IL_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' });
const todayIL = (now = new Date()) => IL_DATE.format(now);

// Round-robin over the topics (one question per topic per round), so the topic changes every day.
// Picture questions and ones without an explanation stay out: the card shows the explanation after answering.
const DAILY = [];
for (let round = 0; round < 10; round++) {
  for (const t of TOPICS) {
    const q = t.questions[round];
    if (q && q.explanation && !q.image) DAILY.push({ topic: t, question: q });
  }
}
const EPOCH = Date.UTC(2027, 0, 1);

function dailyQuestion(isoDate) {
  const day = Math.round((Date.parse(`${isoDate}T00:00:00Z`) - EPOCH) / 86400000);
  const { topic, question } = DAILY[((day % DAILY.length) + DAILY.length) % DAILY.length];
  return { topic: { slug: topic.slug, name: topic.name, icon: topic.icon }, question };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

module.exports = { TOPICS, topicBySlug, deviceOf, todayIL, dailyQuestion, esc };
