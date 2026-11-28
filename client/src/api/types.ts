export type User = {
  id: number; nickname: string; avatar: string; diamonds: number; xp: number;
  noAds?: boolean; freeHints?: number; linked?: boolean;
};
export type Topic = { id: number; slug: string; name: string; icon: string };
export type TopicRef = { slug: string; name: string; icon: string };
export type PathLevel = {
  id: number; world: number; idx: number; topic: TopicRef | null;
  isBoss: boolean; isReverse: boolean; stars: number; unlocked: boolean;
};
export type PathResponse = { levels: PathLevel[]; currentLevelId: number | null };
export type PublicQuestion = { id: number; text: string; answers: string[]; imageUrl: string | null };
export type StartQuizBody =
  | { mode: 'free'; topicId: number; difficulty: 1 | 2 | 3 }
  | { mode: 'path'; levelId: number };
export type HelperKind = 'hint' | 'skip' | 'reveal';
export type StartQuizResponse = {
  sessionId: string; questionSeconds: number; questions: PublicQuestion[];
  helperCosts?: Record<HelperKind, number>; limits?: Record<HelperKind, number>;
};
export type AnswerResponse = { correct: boolean; correctAnswer: string; explanation: string | null };
export type FinishResponse = {
  correct: number; total: number; stars: number; prevStars: number;
  diamondsEarned: number; xpEarned: number; user: User; interstitial?: boolean;
};
export type ReportReason = 'wrong_answer' | 'unclear';
