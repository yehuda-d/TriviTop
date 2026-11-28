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
// Only fields inside the signed part are trusted (anything appended after the signature is ignored).
async function verifySsv(rawQuery, keyLoader = module.exports.getKeys) {
  const idx = rawQuery.indexOf('&signature=');
  if (idx < 0) throw new Error('missing signature');
  const content = rawQuery.slice(0, idx);
  const tail = new URLSearchParams(rawQuery.slice(idx + 1));
  const signature = tail.get('signature');
  const keyId = Number(tail.get('key_id'));
  let key = (await keyLoader()).find(k => Number(k.keyId) === keyId);
  if (!key && keyLoader === module.exports.getKeys) {
    cached = null; // key rotation: refetch once
    key = (await keyLoader()).find(k => Number(k.keyId) === keyId);
  }
  if (!key) throw new Error('unknown key_id');
  const ok = crypto.verify('sha256', Buffer.from(content), key.pem, Buffer.from(signature || '', 'base64url'));
  if (!ok) throw new Error('bad signature');
  const signed = new URLSearchParams(content);
  return {
    adUnit: signed.get('ad_unit'),
    customData: signed.get('custom_data'),
    transactionId: signed.get('transaction_id'),
    userId: signed.get('user_id'),
  };
}

// Our rewarded ad unit ids (full "ca-app-pub-x/123" or just "123"), from ADMOB_REWARDED_AD_UNITS.
function isOurAdUnit(adUnit) {
  const ours = (process.env.ADMOB_REWARDED_AD_UNITS || '').split(',').map(s => s.trim().split('/').pop()).filter(Boolean);
  return Boolean(adUnit) && ours.includes(String(adUnit).split('/').pop());
}

module.exports = { getKeys, verifySsv, isOurAdUnit };
