// Player avatars. The first ones are open to everyone; the rest unlock as the player's total points (xp) grow.
// Tier sets the frame colour in the app. Must match client/src/avatars.ts.
const AVATAR_LIST = [
  ['🦁', 0], ['🦊', 0], ['🐼', 0], ['🐯', 0], ['🦉', 0], ['🐬', 0], ['🐸', 0], ['🐺', 0],
  ['🐨', 100], ['🐧', 175], ['🦄', 250], ['🐙', 375], ['🦅', 500],
  ['🦈', 750], ['🐲', 1000], ['🦖', 1500], ['🦩', 2000], ['🐆', 2750], ['🦚', 3500],
  ['🧙', 4250], ['🥷', 5000], ['🧞', 7500], ['🦸', 10000], ['👑', 15000],
].map(([emoji, xp]) => ({ emoji, xp }));

const AVATARS = AVATAR_LIST.map(a => a.emoji);
const FREE_AVATARS = AVATAR_LIST.filter(a => a.xp === 0).map(a => a.emoji);

function avatarUnlocked(emoji, xp) {
  const a = AVATAR_LIST.find(x => x.emoji === emoji);
  return Boolean(a) && xp >= a.xp;
}

module.exports = { AVATAR_LIST, AVATARS, FREE_AVATARS, avatarUnlocked };
