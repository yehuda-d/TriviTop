const path = require('path');
const express = require('express');
const { STORE_URL } = require('../services/release');
const { PUBLISHER_ID } = require('./adsTxt');
const { TOPICS, topicBySlug, deviceOf, todayIL, dailyQuestion, esc } = require('../site/landing');

// Public landing pages: the home page (https://<server>/) with a question of the day, and a page per
// topic (/topics/<slug>) with 10 sample questions. The main button depends on the device: iPhone can
// only play in the browser, Android gets Google Play first, desktop gets the browser first.
// Images live in server/public/site and are served from /site.
const router = express.Router();
router.use('/site', express.static(path.join(__dirname, '../../public/site'), { maxAge: '7d' }));

const SITE = 'https://trivitop.com';
const TITLE = 'טריוויטופ: טריוויה וידע כללי בעברית';
const DESCRIPTION = 'משחק טריוויה בעברית: מסלול שלבים, דו-קרבות חיים מול חברים ויותר מ-40,000 שאלות ידע כללי. חינם, בדפדפן וב-Google Play.';

const FEATURES = [
  ['👑', 'מסלול האתגרים', 'שלב אחרי שלב, ובוס בסוף כל עולם'],
  ['⚔️', 'ראש בראש', 'דו-קרב חי מול חבר או יריב אקראי'],
  ['♾️', 'משחק חופשי', 'כל נושא, כל רמה, בלי הגבלה'],
  ['🔄', 'שאלות הפוכות', 'מוצאים את הטעות ב-7 שניות'],
  ['🏆', 'טבלת שיאים', 'שבועית ושל כל הזמנים'],
  ['🎁', 'אתגר יומי וגלגל', 'בונוסים, הישגים ואווטארים'],
];

const SCREENS = [
  ['screen-1.jpg', 'מסך הבית'],
  ['screen-2.jpg', 'שאלה במשחק'],
  ['screen-3.jpg', 'דו-קרב ראש בראש'],
  ['screen-4.jpg', 'מפת השלבים'],
  ['screen-5.jpg', 'גלגל המזל'],
];

const PLAY = '<a class="btn primary" href="/play">שחק עכשיו בדפדפן</a>';
const STORE = `<a class="btn primary" href="${STORE_URL}"><span><small>זמין עכשיו ב-</small><span dir="ltr">Google Play</span></span></a>`;
const STORE_GHOST = `<a class="btn ghost" href="${STORE_URL}">להורדה מ-Google Play</a>`;
const WEB_GHOST = '<a class="btn ghost" href="/play">או שחק בדפדפן</a>';

const CTA = {
  ios: { buttons: PLAY, note: 'בלי להוריד כלום. אפשר להוסיף למסך הבית כמו אפליקציה.', more: '/play' },
  android: { buttons: STORE + WEB_GHOST, note: 'חינם לאנדרואיד', more: STORE_URL },
  desktop: { buttons: PLAY + STORE_GHOST, note: 'משחקים ישר בדפדפן, או באפליקציה לאנדרואיד', more: '/play' },
};

const STYLE = `
*{box-sizing:border-box}
html{background:#0a1638}
body{margin:0;background:linear-gradient(180deg,#0b1f4d 0%,#0a1638 100%);color:#e2e8f0;font-family:Arial,"Segoe UI",sans-serif;line-height:1.5}
a{color:inherit}
.wrap{max-width:980px;margin:0 auto;padding:0 20px}
.hero{display:grid;grid-template-columns:1.05fr .95fr;gap:36px;align-items:center;padding:44px 0 28px}
.brand{display:flex;align-items:center;gap:12px}
.brand img{width:56px;height:56px;border-radius:14px}
.brand h1{margin:0;font-size:40px;color:#fbbf24;font-weight:900}
.lead{font-size:19px;color:#cbd5e1;margin:12px 0 20px}
.cta{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:14px 26px;border-radius:16px;font-weight:bold;font-size:19px;text-decoration:none;border:0}
.btn.primary{background:linear-gradient(#fbbf24,#d97706);color:#0b1f4d;box-shadow:0 6px 20px rgba(251,191,36,.28)}
.btn.primary small{display:block;font-size:12px;font-weight:normal}
.btn.ghost{background:none;border:2px solid #fbbf24;color:#fde68a;font-size:17px;padding:11px 22px}
.small{font-size:14px;color:#94a3b8;margin-top:10px}
.qotd{background:rgba(15,31,77,.9);border:2px solid #fbbf24;border-radius:22px;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.35)}
.qotd .label{display:flex;justify-content:space-between;align-items:center;color:#fde68a;font-weight:bold;font-size:14px}
.qotd .label span:last-child{color:#94a3b8;font-weight:normal}
.qotd h2{font-size:21px;margin:10px 0 14px;color:#fff}
.answers{display:grid;gap:10px}
.ans{background:#13296b;border:1px solid #284a9e;border-radius:14px;padding:12px 14px;font-size:17px;color:#fff;text-align:start;cursor:pointer;font-family:inherit}
.ans:hover{border-color:#fbbf24}
.ans.ok{background:rgba(34,197,94,.2);border-color:#22c55e}
.ans.bad{background:rgba(239,68,68,.2);border-color:#ef4444}
.ans[disabled]{cursor:default}
.result{display:none;margin-top:14px;border-top:1px solid #284a9e;padding-top:12px}
.result.show{display:block}
.verdict{font-weight:900;font-size:19px}
.result p{margin:6px 0 12px;color:#cbd5e1}
section{padding:34px 0}
h2.title{font-size:28px;color:#fbbf24;text-align:center;margin:0 0 20px}
.shots{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:10px;scrollbar-width:none}
.shots::-webkit-scrollbar{display:none}
.shots img{flex:0 0 auto;width:220px;height:auto;border-radius:22px;border:3px solid #1e3a8a;scroll-snap-align:center}
.dots{display:flex;gap:6px;justify-content:center;margin-top:8px}
.dots i{width:8px;height:8px;border-radius:50%;background:#284a9e}
.dots i.on{background:#fbbf24}
.features{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.feat{background:rgba(30,58,138,.35);border:1px solid #1e3a8a;border-radius:16px;padding:14px;text-align:center}
.feat .ic{font-size:28px}
.feat h3{color:#fff;font-size:16px;margin:4px 0 2px}
.feat p{font-size:13px;color:#cbd5e1;line-height:1.35;margin:0}
.topics{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.topics a{background:#13296b;border:1px solid #284a9e;border-radius:999px;padding:7px 15px;font-size:15px;text-decoration:none;display:inline-flex;gap:6px;align-items:center}
.topics a:hover{border-color:#fbbf24;color:#fde68a}
.note{text-align:center;color:#94a3b8;font-size:14px;margin-top:10px}
.final{text-align:center;background:rgba(30,58,138,.35);border:1px solid #1e3a8a;border-radius:22px;padding:28px 18px;margin:10px 0 30px}
.final h2{margin:0 0 14px;color:#fbbf24;font-size:28px}
.final .cta{justify-content:center}
footer{text-align:center;color:#94a3b8;font-size:14px;padding:20px 0 30px;border-top:1px solid #1e3a8a}
footer a{margin:0 8px}
.crumbs{font-size:14px;color:#94a3b8;padding-top:22px}
.crumbs a{text-decoration:none}
.topic-hero{text-align:center;padding:20px 0 10px}
.topic-hero .big{font-size:54px}
.topic-hero h1{margin:4px 0;color:#fbbf24;font-size:34px}
.topic-hero p{color:#cbd5e1;max-width:620px;margin:8px auto 18px;font-size:17px}
.topic-hero .cta{justify-content:center}
.qlist{display:grid;gap:12px;max-width:760px;margin:0 auto}
details.q{background:rgba(30,58,138,.35);border:1px solid #1e3a8a;border-radius:16px;padding:14px 16px}
details.q summary{cursor:pointer;list-style:none}
details.q summary::-webkit-details-marker{display:none}
details.q .qq{font-weight:bold;color:#fff;font-size:17px;display:flex;gap:10px}
details.q .n{color:#fbbf24;min-width:22px}
details.q .flag{display:block;margin:10px 32px 0 0;width:160px;height:auto;border-radius:6px;border:1px solid #284a9e}
details.q .opts{color:#cbd5e1;font-size:15px;margin:8px 32px 0 0}
details.q .reveal{color:#94a3b8;font-size:13px;margin:6px 32px 0 0}
details.q[open] .reveal{display:none}
details.q .a{margin:10px 32px 0 0;border-top:1px dashed #284a9e;padding-top:10px}
details.q .a b{color:#22c55e}
details.q .a p{margin:4px 0 0;color:#cbd5e1;font-size:15px}
@media (max-width:760px){
.hero{grid-template-columns:1fr;gap:22px;padding-top:28px;text-align:center}
.brand,.cta{justify-content:center}
.features{grid-template-columns:repeat(2,1fr)}
.shots img{width:70%}
}`;

function head({ title, description, url, base }) {
  return `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="google-adsense-account" content="ca-${PUBLISHER_ID}">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="/site/favicon.png">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${base}/site/feature.jpg">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
<style>${STYLE}</style></head><body>`;
}

const footer = (year) => `<footer>
<a href="/privacy">מדיניות פרטיות</a> · <a href="/delete-account">מחיקת חשבון</a>
<div>© ${year} טריוויטופ</div>
</footer>`;

const topicLink = (t) => `<a href="/topics/${t.slug}">${t.icon} ${esc(t.name)}</a>`;

function dailyCard({ topic, question }, cta) {
  return `<div class="qotd">
<div class="label"><span>🧠 שאלת היום</span><span>${topic.icon} ${esc(topic.name)}</span></div>
<h2>${esc(question.text)}</h2>
<div class="answers">
${question.options.map((o, i) => `<button class="ans"${i === question.answer ? ' data-ok' : ''}>${esc(o)}</button>`).join('\n')}
</div>
<div class="result"><div class="verdict"></div>
<p>${esc(question.explanation)}</p>
<a class="btn primary" style="font-size:17px;padding:11px 20px" href="${cta.more}">רוצה עוד? שחק עכשיו ←</a>
<p class="small">שאלה חדשה בכל יום</p>
</div>
</div>
<script>
document.querySelectorAll('.ans').forEach(function (b) {
  b.onclick = function () {
    var ok = b.hasAttribute('data-ok'), right = document.querySelector('.ans[data-ok]');
    document.querySelectorAll('.ans').forEach(function (x) { x.disabled = true; });
    right.classList.add('ok');
    if (!ok) b.classList.add('bad');
    var v = document.querySelector('.verdict');
    v.textContent = ok ? '✅ נכון!' : '❌ לא נכון. התשובה: ' + right.textContent;
    v.style.color = ok ? '#22c55e' : '#ef4444';
    document.querySelector('.result').classList.add('show');
  };
});
</script>`;
}

function homePage({ base, device, today }) {
  const cta = CTA[device];
  return `${head({ title: TITLE, description: DESCRIPTION, url: `${SITE}/`, base })}
<div class="wrap">
<div class="hero">
<div>
<div class="brand"><img src="/site/icon-192.png" alt="האייקון של טריוויטופ"><h1>טריוויטופ</h1></div>
<p class="lead">טריוויה בעברית לכל מי שאוהב לדעת יותר: מסלול שלבים, דו-קרבות חיים מול חברים ויותר מ-40,000 שאלות ידע כללי.</p>
<div class="cta">${cta.buttons}</div>
<p class="small">${cta.note}</p>
</div>
${dailyCard(dailyQuestion(today), cta)}
</div>
</div>
<section><div class="wrap">
<h2 class="title">ככה זה נראה</h2>
<div class="shots" aria-label="צילומי מסך">
${SCREENS.map(([f, alt]) => `<img src="/site/${f}" alt="${alt}" loading="lazy" width="540" height="960">`).join('\n')}
</div>
<div class="dots">${SCREENS.map((s, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('')}</div>
</div></section>
<section><div class="wrap">
<h2 class="title">מה יש במשחק?</h2>
<div class="features">
${FEATURES.map(([ic, h, p]) => `<div class="feat"><div class="ic">${ic}</div><h3>${h}</h3><p>${p}</p></div>`).join('\n')}
</div>
</div></section>
<section id="topics"><div class="wrap">
<h2 class="title">הנושאים</h2>
<div class="topics">${TOPICS.map(topicLink).join('')}</div>
<p class="note">לחיצה על נושא פותחת דף עם שאלות לדוגמה, תשובות והסברים</p>
<p class="note">ועוד נושאים מיוחדים לאוהדים: גיבורי-על, סאגות חלל, המונדיאל, כדורסל אמריקאי ועוד.</p>
</div></section>
<div class="wrap">
<div class="final"><h2>מוכנים לשחק?</h2><div class="cta">${cta.buttons}</div></div>
${footer(today.slice(0, 4))}
</div>
<script>
(function () {
  var s = document.querySelector('.shots'), d = document.querySelectorAll('.dots i');
  s.addEventListener('scroll', function () {
    var imgs = s.querySelectorAll('img'), mid = s.getBoundingClientRect().left + s.clientWidth / 2, best = 0, dist = 1e9;
    imgs.forEach(function (im, i) { var r = im.getBoundingClientRect(), x = Math.abs(r.left + r.width / 2 - mid); if (x < dist) { dist = x; best = i; } });
    d.forEach(function (el, i) { el.classList.toggle('on', i === best); });
  }, { passive: true });
})();
</script>
</body></html>`;
}

function questionItem(q, i) {
  return `<details class="q"><summary><div class="qq"><span class="n">${i + 1}.</span>${esc(q.text)}</div>
${q.image ? `<img class="flag" src="${esc(q.image)}" alt="דגל" loading="lazy">` : ''}
<div class="opts">${q.options.map(esc).join(' · ')}</div><div class="reveal">לחצו לתשובה ▾</div></summary>
<div class="a"><b>${esc(q.options[q.answer])}</b>${q.explanation ? `<p>${esc(q.explanation)}</p>` : ''}</div></details>`;
}

function topicPage({ base, device, today, topic }) {
  const cta = CTA[device];
  const i = TOPICS.indexOf(topic);
  const others = [1, 2, 3, 4].map(k => TOPICS[(i + k) % TOPICS.length]);
  const title = `שאלות טריוויה על ${topic.name} | טריוויטופ`;
  return `${head({ title, description: `${topic.intro} 10 שאלות לדוגמה עם תשובות והסברים.`, url: `${SITE}/topics/${topic.slug}`, base })}
<div class="wrap">
<div class="crumbs"><a href="/">טריוויטופ</a> › <a href="/#topics">נושאים</a> › ${esc(topic.name)}</div>
<div class="topic-hero">
<div class="big">${topic.icon}</div>
<h1>שאלות טריוויה על ${esc(topic.name)}</h1>
<p>${esc(topic.intro)} הנה 10 שאלות לדוגמה מתוך מאגר השאלות של טריוויטופ. נסו לענות לפני שאתם פותחים את התשובה.</p>
<div class="cta">${cta.buttons}</div>
</div>
<div class="qlist">
${topic.questions.map(questionItem).join('\n')}
</div>
<section>
<h2 class="title" style="font-size:22px">נושאים נוספים</h2>
<div class="topics">${others.map(topicLink).join('')}<a href="/#topics">כל הנושאים ←</a></div>
</section>
<div class="final"><h2>רוצים עוד שאלות?</h2><div class="cta">${cta.buttons}</div></div>
${footer(today.slice(0, 4))}
</div>
</body></html>`;
}

function context(req) {
  // Behind Render's proxy req.protocol is http; share previews need the public https address.
  const proto = String(req.get('x-forwarded-proto') || req.protocol).split(',')[0].trim();
  return { base: `${proto}://${req.get('host')}`, device: deviceOf(req.get('user-agent')), today: todayIL() };
}

function sendPage(res, html) {
  res.set('Cache-Control', 'public, max-age=600').vary('User-Agent').type('html').send(html);
}

router.get('/', (req, res) => sendPage(res, homePage(context(req))));

router.get('/topics/:slug', (req, res, next) => {
  const topic = topicBySlug(req.params.slug);
  if (!topic) return next();
  sendPage(res, topicPage({ ...context(req), topic }));
});

router.get('/sitemap.xml', (req, res) => {
  const urls = [`${SITE}/`, ...TOPICS.map(t => `${SITE}/topics/${t.slug}`)];
  res.set('Cache-Control', 'public, max-age=86400').type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `<url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`);
});

router.get('/robots.txt', (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400').type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
});

module.exports = router;
