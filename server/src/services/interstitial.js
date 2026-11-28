// Interstitial pacing (spec 5.11): never for no-ads users or new players, at most every N quizzes and M seconds.
function shouldShowInterstitial({ noAds, completedLevels, quizzesSinceAd, lastInterstitialAt }, cfg, now = new Date()) {
  if (noAds) return false;
  if (completedLevels < cfg.interstitial_min_levels) return false;
  if (quizzesSinceAd + 1 < cfg.interstitial_every) return false;
  if (lastInterstitialAt && (now - new Date(lastInterstitialAt)) / 1000 < cfg.interstitial_min_seconds) return false;
  return true;
}

module.exports = { shouldShowInterstitial };
