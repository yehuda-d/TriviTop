import type { PublicQuestion, User } from '@/api/types';

export type DuelTopic = { id: number; name: string; icon: string };
export type DuelPerson = { nickname: string; avatar: string; xp?: number };
export type DuelStart = {
  duelId: string; topic: DuelTopic; reverse: boolean; total: number; seconds: number; introMs: number;
  you: DuelPerson; opponent: DuelPerson; user: User;
};
export type DuelQuestion = { index: number; total: number; question: PublicQuestion; seconds: number };
export type DuelAnswer = { answer: string | null; correct: boolean; points: number };
export type DuelReveal = {
  index: number; correctAnswer: string; you: DuelAnswer; opponent: DuelAnswer; scores: { you: number; opponent: number };
};
export type DuelEnd = {
  outcome: 'win' | 'lose' | 'draw'; reason: string; scores: { you: number; opponent: number };
  coinsEarned: number; diamondsEarned: number; pointsEarned: number; user: User | null; opponentId?: number | null;
};
export type DuelState = {
  duelId: string; status: 'waiting' | 'starting' | 'playing'; code: string | null; topic: DuelTopic; reverse: boolean;
  opponent: DuelPerson | null; index: number; total: number; question: PublicQuestion | null; secondsLeft: number | null;
  scores: { you: number; opponent: number } | null;
};
export type DuelAction =
  | { action: 'find'; topicId: number; reverse: boolean }
  | { action: 'invite'; topicId: number; reverse: boolean; notify?: number }
  | { action: 'join'; code: string };
