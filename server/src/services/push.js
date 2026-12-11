const pool = require('../db');

// Push notifications through Expo's push service (it forwards to Firebase Cloud Messaging).
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/;

const isPushToken = t => typeof t === 'string' && t.length <= 200 && TOKEN_RE.test(t);

// Replaceable in tests; returns Expo's per-message tickets.
let transport = async (messages) => {
  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(messages),
  });
  const body = await res.json().catch(() => ({}));
  return Array.isArray(body.data) ? body.data : [];
};
function setTransport(fn) { transport = fn; }

// build: the app's Android versionCode (older apps don't send it).
async function saveToken(userId, token, build = null) {
  await pool.query(
    `INSERT INTO push_tokens (token, user_id, build) VALUES ($1, $2, $3)
     ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, build = EXCLUDED.build, updated_at = now()`, [token, userId, build]);
}

async function hasToken(userId) {
  const { rowCount } = await pool.query('SELECT 1 FROM push_tokens WHERE user_id = $1 LIMIT 1', [userId]);
  return rowCount > 0;
}

// Expo accepts up to 100 messages per request.
const BATCH = 100;

// Sends one message to each token. Never throws: a push is best effort. Returns how many were delivered to Expo.
async function sendToTokens(tokens, { title, body, data, channelId = 'default' }) {
  let delivered = 0;
  for (let i = 0; i < tokens.length; i += BATCH) {
    const batch = tokens.slice(i, i + BATCH);
    try {
      const messages = batch.map(to => ({ to, title, body, data, sound: 'default', channelId, priority: 'high' }));
      const tickets = await transport(messages);
      // Forget devices that uninstalled the app.
      const dead = tickets
        .map((t, j) => (t && t.status === 'error' && t.details && t.details.error === 'DeviceNotRegistered' ? batch[j] : null))
        .filter(Boolean);
      if (dead.length) await pool.query('DELETE FROM push_tokens WHERE token = ANY($1)', [dead]);
      delivered += batch.length - dead.length;
    } catch (err) {
      console.error('push failed', err.message);
    }
  }
  return delivered;
}

// Sends to every device of the user.
async function sendPush(userId, message) {
  try {
    const { rows } = await pool.query('SELECT token FROM push_tokens WHERE user_id = $1', [userId]);
    return await sendToTokens(rows.map(r => r.token), message);
  } catch (err) {
    console.error('push failed', err.message);
    return 0;
  }
}

module.exports = { isPushToken, saveToken, hasToken, sendPush, sendToTokens, setTransport };
