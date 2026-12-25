const pool = require('./db');

const DEFAULTS = {
  start_diamonds: 100,
  stars_thresholds: [6, 8, 10],
  path_diamonds_by_stars: [0, 20, 30, 40],
  path_xp_per_correct: 10,
  free_batch: 10,
  free_more_when_left: 3,
  free_games_per_day: 5,
  free_streak_every: 5,
  free_streak_diamonds: 5,
  free_streak_xp: 25,
  free_daily_diamond_cap: 50,
  quiz_length: 15,
  question_seconds: 20,
  reverse_question_seconds: 7,
  reverse_max_text_length: 45,
  lives: 3,
  revive_cost: 50,
  master_quiz_length: 15,
  master_question_seconds: 10,
  master_difficulty_mix: { 1: 0, 2: 30, 3: 70 },
  master_xp_per_correct: 15,
  master_first_pass_diamonds: 25,
  hint_cost: 30,
  skip_cost: 50,
  reveal_cost: 80,
  hint_limit: 3,
  skip_limit: 1,
  reveal_limit: 1,
  daily_bonus: [10, 15, 20, 25, 30, 40, 50],
  wheel_extra_spins: 3,
  start_coins: 100,
  duel_entry: 20,
  duel_win_coins: 40,
  duel_win_diamonds: 10,
  duel_win_points: 50,
  duel_points_per_correct: 5,
  duel_questions: 7,
  duel_question_seconds: 15,
  duel_bot_wait_seconds: 10,
  duel_difficulty_mix: { 1: 30, 2: 50, 3: 20 },
  duel_invite_minutes: 10,
  duel_disconnect_seconds: 20,
  coin_refill_to: 40,
  coins_per_ad: 20,
  coin_ads_per_day: 3,
  diamonds_to_coins: { diamonds: 70, coins: 20 },
  wheel_prizes: [
    { type: 'diamonds', amount: 5, weight: 25 },
    { type: 'coins', amount: 20, weight: 15 },
    { type: 'diamonds', amount: 10, weight: 20 },
    { type: 'hint', amount: 1, weight: 12 },
    { type: 'diamonds', amount: 20, weight: 12 },
    { type: 'coins', amount: 50, weight: 5 },
    { type: 'double_xp', minutes: 60, weight: 8 },
    { type: 'diamonds', amount: 50, weight: 2 },
    { type: 'diamonds', amount: 100, weight: 1 },
  ],
  rewarded_diamonds: 15,
  rewarded_daily_limit: 20,
  interstitial_min_levels: 5,
  interstitial_every: 4,
  interstitial_min_seconds: 300,
  products: {
    diamonds_small: { diamonds: 100 },
    diamonds_medium: { diamonds: 350 },
    diamonds_large: { diamonds: 900 },
    no_ads: { noAds: true },
    coins_small: { coins: 300 },
    coins_large: { coins: 1000 },
  },
  daily_questions: 10,
  daily_question_seconds: 20,
  daily_difficulty_mix: { 1: 40, 2: 40, 3: 20 },
  daily_pass: 7,
  daily_rewards: {
    fail: { diamonds: 0, coins: 0, points: 10 },
    pass: { diamonds: 15, coins: 20, points: 50 },
    perfect: { diamonds: 30, coins: 40, points: 100 },
  },
  // Extra reward on these days of a streak of passed challenges (every 7th day pays the 7 bonus, every 3rd the 3 bonus).
  daily_streak_bonus: { 3: { diamonds: 10, coins: 20 }, 7: { diamonds: 30, coins: 50 } },
  // Special topics: unlock price, and how many active questions a topic needs before it is offered.
  special_topic_cost: 300,
  special_topic_min_questions: 60,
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
