const pool = require('./db');

const DEFAULTS = {
  start_diamonds: 100,
  stars_thresholds: [6, 8, 10],
  path_diamonds_by_stars: [0, 5, 10, 20],
  path_xp_per_correct: 10,
  free_xp_per_correct: 5,
  free_diamonds_per_correct: 0.5,
  quiz_length: 10,
  question_seconds: 30,
};

const TTL_MS = 60 * 1000;
let cache = null;
let cachedAt = 0;

async function loadAll() {
  if (cache && Date.now() - cachedAt < TTL_MS) return cache;
  const { rows } = await pool.query('SELECT key, value FROM config');
  cache = Object.fromEntries(rows.map(r => [r.key, r.value]));
  cachedAt = Date.now();
  return cache;
}

async function getConfig(key) {
  if (!(key in DEFAULTS)) throw new Error(`Unknown config key: ${key}`);
  const all = await loadAll();
  return key in all ? all[key] : DEFAULTS[key];
}

function clearConfigCache() {
  cache = null;
}

module.exports = { DEFAULTS, getConfig, clearConfigCache };
