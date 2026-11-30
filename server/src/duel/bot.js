const { AVATARS } = require('../auth');

const NAMES = ['נועה', 'איתי', 'מאיה', 'יונתן', 'שירה', 'עומר', 'תמר', 'אורי', 'הילה', 'דניאל', 'רוני', 'אלון', 'ליה', 'עידו', 'יעל', 'אריאל'];
const pick = (arr, rand) => arr[Math.floor(rand() * arr.length)];

// A stand-in opponent when nobody else is searching. Its level follows the player's points.
function create(user, rand = Math.random) {
  const skill = Math.min(1, (user.xp || 0) / 20000);
  return {
    nickname: `${pick(NAMES, rand)}${Math.floor(rand() * 90) + 10}`,
    avatar: pick(AVATARS, rand),
    xp: Math.max(0, Math.round((user.xp || 0) * (0.7 + rand() * 0.6))),
    accuracy: Math.min(0.85, Math.max(0.35, 0.45 + skill * 0.3 + (rand() - 0.5) * 0.2)),
  };
}

// When the bot answers (ms after the question appears) and whether it gets it right.
function plan(bot, { difficulty, questionMs }, rand = Math.random) {
  const accuracy = bot.accuracy - (difficulty === 3 ? 0.12 : difficulty === 1 ? -0.08 : 0);
  return { correct: rand() < accuracy, delayMs: Math.round(questionMs * (0.2 + rand() * 0.5)) };
}

module.exports = { create, plan };
