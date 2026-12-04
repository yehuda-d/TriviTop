// Must match server/src/avatars.js. The first ones are open; the rest unlock as total points (xp) grow.
export type AvatarTier = 'common' | 'silver' | 'gold' | 'diamond';
export type AvatarDef = { emoji: string; xp: number; tier: AvatarTier };

const tierOf = (xp: number): AvatarTier => (xp === 0 ? 'common' : xp <= 500 ? 'silver' : xp <= 3500 ? 'gold' : 'diamond');

export const AVATAR_LIST: AvatarDef[] = ([
  ['🦁', 0], ['🦊', 0], ['🐼', 0], ['🐯', 0], ['🦉', 0], ['🐬', 0], ['🐸', 0], ['🐺', 0],
  ['🐨', 100], ['🐧', 175], ['🦄', 250], ['🐙', 375], ['🦅', 500],
  ['🦈', 750], ['🐲', 1000], ['🦖', 1500], ['🦩', 2000], ['🐆', 2750], ['🦚', 3500],
  ['🧙', 4250], ['🥷', 5000], ['🧞', 7500], ['🦸', 10000], ['👑', 15000],
] as const).map(([emoji, xp]) => ({ emoji, xp, tier: tierOf(xp) }));

export const AVATARS = AVATAR_LIST.map(a => a.emoji);
export const avatarTier = (emoji?: string | null): AvatarTier => AVATAR_LIST.find(a => a.emoji === emoji)?.tier ?? 'common';
