const { JWT } = require('google-auth-library');

const PACKAGE = 'com.trivitop.app';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
let jwt = null;

function client() {
  if (!jwt) {
    const sa = JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT);
    jwt = new JWT({ email: sa.client_email, key: sa.private_key, scopes: [SCOPE] });
  }
  return jwt;
}

// Asks Google Play whether a one-time product purchase token is a completed purchase.
async function verifyProductPurchase(productId, purchaseToken) {
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}`
    + `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;
  try {
    const { data } = await client().request({ url });
    return { valid: data.purchaseState === 0, orderId: data.orderId, consumed: data.consumptionState === 1 };
  } catch (err) {
    if (err.response && [400, 404, 410].includes(err.response.status)) return { valid: false };
    throw err;
  }
}

module.exports = { verifyProductPurchase };
