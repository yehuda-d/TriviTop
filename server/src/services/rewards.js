function starsFor(correct, thresholds) {
  return thresholds.filter(t => correct >= t).length;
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

module.exports = { starsFor, pathReward, freeReward };
