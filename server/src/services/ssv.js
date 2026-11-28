const crypto = require('crypto');

const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
const CACHE_MS = 24 * 60 * 60 * 1000;
let cached = null;
let cachedAt = 0;

// AdMob's public verifier keys: [{ keyId, pem }]
async function getKeys() {
  if (cached && Date.now() - cachedAt < CACHE_MS) return cached;
  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error(`verifier keys fetch failed: ${res.status}`);
  cached = (await res.json()).keys;
  cachedAt = Date.now();
  return cached;
}

// Verifies an AdMob server-side-verification callback query string.
// The signed content is everything before "&signature="; signature is base64url DER ECDSA-SHA256.
async function verifySsv(rawQuery, keyLoader = module.exports.getKeys) {
  const idx = rawQuery.indexOf('&signature=');
  if (idx < 0) throw new Error('missing signature');
  const content = rawQuery.slice(0, idx);
  const params = new URLSearchParams(rawQuery);
  const signature = params.get('signature');
  const keyId = Number(params.get('key_id'));
  const key = (await keyLoader()).find(k => Number(k.keyId) === keyId);
  if (!key) throw new Error('unknown key_id');
  const ok = crypto.verify('sha256', Buffer.from(content), key.pem, Buffer.from(signature, 'base64url'));
  if (!ok) throw new Error('bad signature');
  return {
    customData: params.get('custom_data'),
    transactionId: params.get('transaction_id'),
    userId: params.get('user_id'),
  };
}

module.exports = { getKeys, verifySsv };
