function starsFor(correct, thresholds) {
  return thresholds.filter(t => correct >= t).length;
}

// With lives, a finished quiz has at most 2 mistakes (3 with a revive): stars = lives left, minimum 1.
function starsForMistakes(mistakes) {
  return Math.max(1, 3 - mistakes);
}

function pathReward({ prevStars, newStars, correct }, cfg) {
  const table = cfg.path_diamonds_by_stars;
  return {
    diamonds: Math.max(0, table[newStars] - table[prevStars]),
    xp: correct * cfg.path_xp_per_correct,
  };
}

// Endless free play: every N correct answers in a row pays XP and diamonds; diamonds stop at the daily cap.
function streakReward(streak, earnedToday, cfg) {
  if (streak <= 0 || streak % cfg.free_streak_every !== 0) return { diamonds: 0, xp: 0 };
  return {
    diamonds: Math.max(0, Math.min(cfg.free_streak_diamonds, cfg.free_daily_diamond_cap - earnedToday)),
    xp: cfg.free_streak_xp,
  };
}

module.exports = { starsFor, starsForMistakes, pathReward, streakReward };
