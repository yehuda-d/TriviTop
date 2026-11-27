const { starsFor, pathReward, freeReward } = require('../src/services/rewards');
const { DEFAULTS: cfg } = require('../src/config');

test('starsFor uses 6/8/10 thresholds', () => {
  expect([5, 6, 7, 8, 9, 10].map(c => starsFor(c, cfg.stars_thresholds))).toEqual([0, 1, 1, 2, 2, 3]);
});

test('pathReward only pays the improvement over best stars', () => {
  expect(pathReward({ prevStars: 3, newStars: 3, correct: 10 }, cfg)).toEqual({ diamonds: 0, xp: 100 });
  expect(pathReward({ prevStars: 1, newStars: 3, correct: 10 }, cfg)).toEqual({ diamonds: 15, xp: 100 });
  expect(pathReward({ prevStars: 2, newStars: 1, correct: 6 }, cfg)).toEqual({ diamonds: 0, xp: 60 });
});

test('freeReward floors half a diamond per correct', () => {
  expect(freeReward({ correct: 7 }, cfg)).toEqual({ diamonds: 3, xp: 35 });
});
