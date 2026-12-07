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

async function saveToken(userId, token) {
  await pool.query(
    `INSERT INTO push_tokens (token, user_id) VALUES ($1, $2)
     ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, updated_at = now()`, [token, userId]);
}

async function hasToken(userId) {
  const { rowCount } = await pool.query('SELECT 1 FROM push_tokens WHERE user_id = $1 LIMIT 1', [userId]);
  return rowCount > 0;
}

// Sends to every device of the user. Never throws: a push is best effort.
async function sendPush(userId, { title, body, data, channelId = 'default' }) {
  try {
    const { rows } = await pool.query('SELECT token FROM push_tokens WHERE user_id = $1', [userId]);
    if (!rows.length) return 0;
    const messages = rows.map(r => ({ to: r.token, title, body, data, sound: 'default', channelId, priority: 'high' }));
    const tickets = await transport(messages);
    // Forget devices that uninstalled the app.
    const dead = tickets
      .map((t, i) => (t && t.status === 'error' && t.details && t.details.error === 'DeviceNotRegistered' ? rows[i].token : null))
      .filter(Boolean);
    if (dead.length) await pool.query('DELETE FROM push_tokens WHERE token = ANY($1)', [dead]);
    return rows.length - dead.length;
  } catch (err) {
    console.error('push failed', err.message);
    return 0;
  }
}

module.exports = { isPushToken, saveToken, hasToken, sendPush, setTransport };
