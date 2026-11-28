const { Router } = require('express');
const { requireUser, publicUser } = require('../auth');
const { getConfig } = require('../config');
const { withTransaction } = require('../services/tx');
const { applyDiamonds } = require('../services/diamonds');
const play = require('../services/playVerifier');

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
      // Non-consumable: a valid token restores "no ads" on any account (reinstall / new device).
      await client.query('UPDATE users SET no_ads = true WHERE id = $1', [req.user.id]);
      granted = true;
    } else if (granted) {
      await applyDiamonds(client, req.user.id, product.diamonds, 'purchase', check.orderId || purchaseToken);
    }
    const { rows: [u] } = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    return { granted, user: publicUser(u) };
  });
  res.json(out);
});

module.exports = router;
