const fs = require('fs');
const path = require('path');
const express = require('express');

// The browser build (Expo web export, base URL /play). index.html and the manifest are never cached,
// so a deploy is picked up at once; hashed bundles under _expo/static are cached for a year.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

function deviceKind(ua) {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'mobile';
  return 'desktop';
}

/**
 * @param {object} opts
 * @param {string} opts.dir            folder with index.html and _expo/static
 * @param {string} [opts.canonicalHost] other hosts are redirected here (Google sign-in and the
 *                                      guest token in localStorage only work on one origin)
 */
function createPlayRouter({ dir, canonicalHost }) {
  const router = express.Router();
  const indexFile = path.join(dir, 'index.html');

  router.use((req, res, next) => {
    const host = (req.get('host') || '').replace(/:\d+$/, '').toLowerCase();
    if (canonicalHost && host && host !== canonicalHost && !LOCAL_HOSTS.has(host)) {
      return res.redirect(301, `https://${canonicalHost}${req.originalUrl}`);
    }
    next();
  });

  router.use(express.static(dir, {
    index: false,
    fallthrough: true,
    setHeaders(res, filePath) {
      const rel = path.relative(dir, filePath).split(path.sep).join('/');
      res.set('Cache-Control', rel.startsWith('_expo/static/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }));

  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    // A missing asset must not get index.html: the browser would try to run HTML as a script.
    if (path.extname(req.path)) return res.status(404).end();
    if (!fs.existsSync(indexFile)) return res.status(404).end();
    console.log('play_visit', deviceKind(req.get('user-agent') || ''));
    res.set('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });

  return router;
}

module.exports = { createPlayRouter, deviceKind };
