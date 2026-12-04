const { Router } = require('express');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { withTransaction } = require('../services/tx');
const { applyDiamonds } = require('../services/diamonds');
const { applyCoins } = require('../services/coins');
const play = require('../services/playVerifier');

const NO_ADS_MAX_ACCOUNTS = 3;

const router = Router();
router.use(requireUser);

router.get('/products', async (req, res) => {
  const products = await getConfig('products');
  res.json(Object.entries(products).map(([productId, p]) => ({ productId, ...p })));
});

router.post('/verify', async (req, res) => {
  const { productId, purchaseToken } = req.body || {};
  const product = (await getConfig('products'))[productId];
  if (!product || typeof purchaseToken !== 'string' || !purchaseToken) return res.status(400).json({ error: 'invalid_request' });
  if (!process.env.GOOGLE_PLAY_SERVICE_ACCOUNT) return res.status(503).json({ error: 'store_unavailable' });

  const check = await play.verifyProductPurchase(productId, purchaseToken);
  if (!check.valid) return res.status(402).json({ error: 'invalid_purchase' });

  const out = await withTransaction(async (client) => {
    const kind = product.noAds ? 'non_consumable' : 'consumable';
    const ins = await client.query(
      `INSERT INTO purchases (user_id, product_id, purchase_token, order_id, kind) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (purchase_token) DO NOTHING`, [req.user.id, productId, purchaseToken, check.orderId || null, kind]);
    let granted = ins.rowCount === 1;
    if (product.noAds) {
      // Non-consumable: a valid token restores "no ads" after reinstall / on a new device,
      // but one token may serve at most NO_ADS_MAX_ACCOUNTS accounts (stops public token sharing).
      await client.query('SELECT 1 FROM purchases WHERE purchase_token = $1 FOR UPDATE', [purchaseToken]);
      const { rows: [g] } = await client.query(
        'SELECT count(*)::int AS n, bool_or(user_id = $2) AS mine FROM purchase_grants WHERE purchase_token = $1',
        [purchaseToken, req.user.id]);
      if (!g.mine && g.n >= NO_ADS_MAX_ACCOUNTS) return null;
      await client.query('INSERT INTO purchase_grants (purchase_token, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [purchaseToken, req.user.id]);
      await client.query('UPDATE users SET no_ads = true WHERE id = $1', [req.user.id]);
      granted = true;
    } else if (granted && product.coins) {
      await applyCoins(client, req.user.id, product.coins, 'purchase', check.orderId || purchaseToken);
    } else if (granted) {
      await applyDiamonds(client, req.user.id, product.diamonds, 'purchase', check.orderId || purchaseToken);
    }
    const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    return { granted, user: publicUser(u) };
  });
  if (!out) return res.status(403).json({ error: 'restore_limit' });
  res.json(out);
});

module.exports = router;
