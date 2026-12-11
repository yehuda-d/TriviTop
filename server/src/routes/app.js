const { Router } = require('express');
const release = require('../release');
const { STORE_URL } = require('../services/release');

const router = Router();

// Public: the latest build live in Google Play, so older apps can offer an update.
router.get('/version', (req, res) => {
  res.json({ latest: release.versionCode, message: release.message, storeUrl: STORE_URL });
});

module.exports = router;
