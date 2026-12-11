const pool = require('../db');
const { sendToTokens } = require('./push');

const STORE_URL = 'https://play.google.com/store/apps/details?id=com.trivitop.app';

// Tells every device on an older build that a new version is out, once per version.
// The config row is claimed atomically, so a restart (or a second instance) never sends it twice.
// Returns how many devices were notified.
async function announceRelease({ versionCode, message }) {
  const { rowCount } = await pool.query(
    `INSERT INTO config (key, value) VALUES ('announced_version_code', $1::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
     WHERE (config.value #>> '{}')::int < $2`,
    [JSON.stringify(versionCode), versionCode]);
  if (!rowCount) return 0;
  const { rows } = await pool.query('SELECT token FROM push_tokens WHERE build IS NULL OR build < $1', [versionCode]);
  return sendToTokens(rows.map(r => r.token), { title: '🎉 עדכון לטריוויטופ', body: message, data: { type: 'update', url: STORE_URL } });
}

module.exports = { announceRelease, STORE_URL };
