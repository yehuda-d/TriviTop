const { Router } = require('express');

// ads.txt (AdSense, the website) and app-ads.txt (AdMob, the Android app, whose store listing points
// to trivitop.com): the one Google publisher account allowed to sell ads for TriviTop. Public value.
const PUBLISHER_ID = 'pub-3992304788759120';
const LINE = `google.com, ${PUBLISHER_ID}, DIRECT, f08c47fec0942fa0\n`;

const router = Router();
for (const path of ['/ads.txt', '/app-ads.txt']) {
  router.get(path, (req, res) => res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(LINE));
}

module.exports = { router, PUBLISHER_ID };
