const path = require('path');
const express = require('express');
const { STORE_URL } = require('../services/release');
const { PUBLISHER_ID } = require('./adsTxt');

// Public landing page for the game (https://<server>/): what it is, screenshots and a Google Play button.
// Images live in server/public/site and are served from /site.
const router = express.Router();
router.use('/site', express.static(path.join(__dirname, '../../public/site'), { maxAge: '7d' }));

const TITLE = 'טריוויטופ: טריוויה וידע כללי בעברית';
const DESCRIPTION = 'משחק טריוויה בעברית: מסלול שלבים, דו-קרבות חיים מול חברים ויותר מ-40,000 שאלות ידע כללי. חינם ב-Google Play.';

const FEATURES = [
  ['👑', 'מסלול האתגרים', 'מתקדמים שלב אחרי שלב, כל שלב בנושא אחר. אוספים כוכבים ומביסים את הבוס בסוף כל עולם.'],
  ['⚔️', 'ראש בראש', 'דו-קרב חי של 7 שאלות מול חבר או יריב אקראי. מי שעונה נכון ומהר יותר מנצח.'],
  ['♾️', 'משחק חופשי', 'בוחרים נושא ורמת קושי ומשחקים בלי הגבלה. שוברים את השיא האישי בכל נושא.'],
  ['🔄', 'שאלות הפוכות', 'מוצאים את התשובה הלא נכונה, ויש רק 7 שניות לכל שאלה.'],
  ['🏆', 'טבלת שיאים', 'טבלה שבועית שמתאפסת בכל יום ראשון, וטבלה של כל הזמנים.'],
  ['🎁', 'אתגר יומי וגלגל מזל', 'אתגר חדש בכל יום, בונוס יומי, הישגים ואווטארים שנפתחים בדרך.'],
];

const TOPICS = [
  'היסטוריה', 'תנ"ך', 'ידיעת ישראל', 'גיאוגרפיה', 'דגלים', 'מדע', 'חלל', 'טבע', 'גוף האדם', 'ספורט',
  'סרטים', 'טלוויזיה', 'מוזיקה', 'ספרות', 'מיתולוגיה', 'אוכל', 'רכבים', 'מותגים', 'טכנולוגיה', 'קוד ותכנות',
];

const SCREENS = [
  ['screen-1.jpg', 'מסך הבית'],
  ['screen-2.jpg', 'שאלה במשחק'],
  ['screen-3.jpg', 'דו-קרב ראש בראש'],
  ['screen-4.jpg', 'מפת השלבים'],
  ['screen-5.jpg', 'גלגל המזל'],
];

const playButton = `<div class="buttons"><a class="play" href="${STORE_URL}"><span class="small">זמין עכשיו ב-</span><span class="big" dir="ltr">Google Play</span></a>
<a class="web" href="https://trivitop.com/play">שחק בדפדפן</a></div>
<p class="iphone">משחקים באייפון? שחקו ישר בדפדפן</p>`;

function page(base) {
  return `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="google-adsense-account" content="ca-${PUBLISHER_ID}">
<title>${TITLE}</title>
<meta name="description" content="${DESCRIPTION}">
<link rel="icon" href="/site/favicon.png">
<meta property="og:type" content="website">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${DESCRIPTION}">
<meta property="og:image" content="${base}/site/feature.jpg">
<meta property="og:url" content="${base}/">
<meta name="twitter:card" content="summary_large_image">
<style>
*{box-sizing:border-box}
html{background:#0a1638}
body{margin:0;background:linear-gradient(180deg,#0b1f4d 0%,#0a1638 100%);color:#e2e8f0;font-family:Arial,"Segoe UI",sans-serif;line-height:1.5}
a{color:inherit}
.wrap{max-width:960px;margin:0 auto;padding:0 20px}
header{text-align:center;padding:48px 0 24px}
header img{width:112px;height:112px;border-radius:26px;box-shadow:0 8px 28px rgba(0,0,0,.45)}
h1{color:#fde68a;font-size:40px;margin:16px 0 8px}
.tagline{font-size:19px;color:#cbd5e1;max-width:560px;margin:0 auto 24px}
.play{display:inline-flex;flex-direction:column;align-items:center;padding:12px 32px;border-radius:16px;background:linear-gradient(#fbbf24,#d97706);color:#0b1f4d;text-decoration:none;font-weight:bold;box-shadow:0 6px 20px rgba(251,191,36,.25)}
.play .small{font-size:14px}.play .big{font-size:24px}
.buttons{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;align-items:center}
.web{display:inline-flex;align-items:center;padding:14px 28px;border-radius:16px;border:2px solid #fbbf24;color:#fde68a;text-decoration:none;font-weight:bold;font-size:20px}
.iphone{margin-top:10px;font-size:15px;color:#cbd5e1}
.note{font-size:14px;color:#94a3b8;margin-top:10px}
.shots{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:24px 4px;justify-content:safe center}
.shots img{width:220px;height:auto;flex:none;border-radius:22px;border:3px solid #1e3a8a;scroll-snap-align:center;box-shadow:0 8px 24px rgba(0,0,0,.4)}
h2{color:#fde68a;text-align:center;font-size:28px;margin:40px 0 20px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
.card{background:rgba(30,58,138,.35);border:1px solid #1e3a8a;border-radius:18px;padding:20px}
.card .ic{font-size:30px}.card h3{margin:6px 0;color:#fff;font-size:20px}.card p{margin:0;color:#cbd5e1}
.topics{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.topics span{background:#13296b;border:1px solid #284a9e;border-radius:999px;padding:6px 14px;font-size:15px}
.cta{text-align:center;padding:40px 0}
footer{text-align:center;color:#94a3b8;font-size:14px;padding:24px 0 40px;border-top:1px solid #1e3a8a}
footer a{margin:0 8px}
</style></head><body>
<div class="wrap">
<header>
<img src="/site/icon-192.png" alt="האייקון של טריוויטופ">
<h1>טריוויטופ</h1>
<p class="tagline">טריוויה בעברית לכל מי שאוהב לדעת יותר: מסלול שלבים, דו-קרבות חיים מול חברים ויותר מ-40,000 שאלות ידע כללי.</p>
${playButton}
<p class="note">חינם לאנדרואיד</p>
</header>
<section class="shots" aria-label="צילומי מסך">
${SCREENS.map(([f, alt]) => `<img src="/site/${f}" alt="${alt}" loading="lazy" width="540" height="960">`).join('\n')}
</section>
<h2>מה יש במשחק?</h2>
<section class="grid">
${FEATURES.map(([ic, h, p]) => `<div class="card"><div class="ic">${ic}</div><h3>${h}</h3><p>${p}</p></div>`).join('\n')}
</section>
<h2>הנושאים</h2>
<section class="topics">
${TOPICS.map(t => `<span>${t}</span>`).join('')}
</section>
<p class="note" style="text-align:center">ועוד נושאים מיוחדים לאוהדים: גיבורי-על, סאגות חלל, המונדיאל, כדורסל אמריקאי ועוד.</p>
<section class="cta">
<h2>מוכנים לשחק?</h2>
${playButton}
</section>
<footer>
<a href="/privacy">מדיניות פרטיות</a> · <a href="/delete-account">מחיקת חשבון</a>
<div>© 2026 טריוויטופ</div>
</footer>
</div>
</body></html>`;
}

router.get('/', (req, res) => {
  // Behind Render's proxy req.protocol is http; share previews need the public https address.
  const proto = String(req.get('x-forwarded-proto') || req.protocol).split(',')[0].trim();
  const base = `${proto}://${req.get('host')}`;
  res.set('Cache-Control', 'public, max-age=600').type('html').send(page(base));
});

module.exports = router;
