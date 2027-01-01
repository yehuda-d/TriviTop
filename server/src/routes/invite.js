const { Router } = require('express');
const { STORE_URL } = require('../services/release');

const router = Router();
const CODE_RE = /^[A-Z2-9]{6}$/;
const PLAY_WEB_URL = 'https://trivitop.com/play';

// Landing page for a shared duel link (https://<server>/invite/CODE). On Android, Chrome opens the app
// straight into the room through an intent:// link; without the app it falls back here with a Google Play button.
// Other devices (iPhone, desktop) can't open intent:// links or install the Android app, so they get a
// page that leads straight to the browser version of the game.
router.get('/:code', (req, res) => {
  const code = String(req.params.code).toUpperCase();
  if (!CODE_RE.test(code)) return res.status(404).send('Not found');
  const self = `${req.protocol}://${req.get('host')}/invite/${code}?noapp=1`;
  const intent = `intent://invite/${code}#Intent;scheme=trivitop;package=com.trivitop.app;`
    + `S.browser_fallback_url=${encodeURIComponent(self)};end`;
  const android = /Android/i.test(req.get('user-agent') || '');
  const noApp = req.query.noapp === '1' || !android;
  const webButton = (cls) => `<a class="${cls}" href="${PLAY_WEB_URL}/invite/${code}">שחק בדפדפן</a>`;
  res.set('Cache-Control', 'no-store').type('html').send(`<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>הזמנה לדו-קרב – טריוויטופ</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1f4d;color:#fde68a;font-family:Arial,sans-serif;text-align:center}
main{padding:24px;max-width:420px}h1{font-size:28px;margin:0 0 12px}p{color:#cbd5e1;font-size:17px;line-height:1.5}
a.btn{display:inline-block;margin-top:16px;padding:14px 28px;border-radius:14px;background:linear-gradient(#fbbf24,#d97706);color:#0b1f4d;font-weight:bold;font-size:19px;text-decoration:none}
a.btn.alt{background:none;border:2px solid #fbbf24;color:#fde68a;margin-inline-start:8px}
.code{font-size:26px;letter-spacing:4px;color:#fff;font-weight:bold}
.hint{font-size:15px;margin-top:20px}
</style></head><body><main>
<h1>⚔️ הוזמנת לדו-קרב!</h1>
<p>חבר מחכה לך בחדר בטריוויטופ. היכנס עכשיו – ההזמנה בתוקף רק כמה דקות.</p>
<p class="code">${code}</p>
${!android
    ? `<p>אפשר להצטרף ישר מהדפדפן, בלי להתקין כלום.</p>
${webButton('btn')}`
    : noApp
    ? `<p>נראה שהאפליקציה עדיין לא מותקנת אצלך.</p>
<a class="btn" href="${STORE_URL}">הורד מ-Google Play</a>
${webButton('btn alt')}
<p class="hint">אחרי ההתקנה, חזור לכאן ופתח שוב את הקישור כדי להיכנס לחדר.</p>`
    : `<a class="btn" href="${intent}">פתח בטריוויטופ</a><script>location.href=${JSON.stringify(intent)}</script>`}
</main></body></html>`);
});

module.exports = router;
