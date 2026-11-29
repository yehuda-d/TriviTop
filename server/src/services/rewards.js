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

function freeReward({ correct }, cfg) {
  return {
    diamonds: Math.floor(correct * cfg.free_diamonds_per_correct),
    xp: correct * cfg.free_xp_per_correct,
  };
}

module.exports = { starsFor, starsForMistakes, pathReward, freeReward };
