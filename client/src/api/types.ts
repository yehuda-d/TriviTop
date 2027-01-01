export type User = {
  id: number; nickname: string; avatar: string; diamonds: number; xp: number;
  noAds?: boolean; freeHints?: number; linked?: boolean; coins?: number;
};
export type Topic = { id: number; slug: string; name: string; icon: string };
// A special topic is played only after unlocking it; `ready` is false while its question bank is still being built.
export type SpecialTopic = Topic & { unlocked: boolean; ready: boolean };
export type SpecialTopicsResponse = { cost: number; topics: SpecialTopic[] };
export type TopicRef = { slug: string; name: string; icon: string };
export type PathLevel = {
  id: number; world: number; idx: number; topic: TopicRef | null;
  isBoss: boolean; isReverse: boolean; stars: number; unlocked: boolean; masterDone?: boolean;
};
export type PathResponse = { levels: PathLevel[]; currentLevelId: number | null };
export type PublicQuestion = { id: number; text: string; answers: string[]; imageUrl: string | null };
export type StartQuizBody =
  | { mode: 'free'; topicId: number; difficulty: 1 | 2 | 3; reverse?: boolean; payWith?: 'ad'; rewardId?: string }
  | { mode: 'path'; levelId: number }
  | { mode: 'master'; levelId: number }
  | { mode: 'daily' };
export type HelperKind = 'hint' | 'skip' | 'reveal';
export type StartQuizResponse = {
  sessionId: string; questionSeconds: number; questions: PublicQuestion[];
  mode?: 'path' | 'free' | 'master' | 'daily'; levelId?: number | null; lives?: number | null; reviveCost?: number;
  endless?: boolean; reverse?: boolean; topicBest?: number | null;
  helperCosts?: Record<HelperKind, number>; limits?: Record<HelperKind, number>;
};
export type StreakReward = { diamonds: number; xp: number };
export type AnswerResponse = {
  correct: boolean; correctAnswer: string; explanation: string | null; lives?: number | null; failed?: boolean;
  streak?: number; bestStreak?: number; reward?: StreakReward | null;
};
export type MoreQuestionsResponse = { questions: PublicQuestion[]; exhausted: boolean };
export type FreeStatus = { gamesToday: number; gamesLimit: number; bests: Record<string, number>; reverseBests?: Record<string, number> };
export type LeaderboardPeriod = 'week' | 'all';
export type LeaderboardRow = { rank: number; nickname: string; avatar: string; points: number; isMe: boolean };
export type Leaderboard = { period: LeaderboardPeriod; top: LeaderboardRow[]; me: { rank: number | null; points: number } };
export type FinishResponse = {
  correct: number; total: number; stars: number; prevStars: number;
  diamondsEarned: number; xpEarned: number; user: User; interstitial?: boolean;
  mode?: 'path' | 'free' | 'master' | 'daily'; levelId?: number | null; failed?: boolean; masterPassed?: boolean;
  /** Set after a passed (or master) level: the following level, now unlocked. */
  nextLevelId?: number | null;
  bestStreak?: number; topicBest?: number; newRecord?: boolean; reverse?: boolean;
  daily?: DailyOutcome;
};
export type Prize = { diamonds: number; coins: number; points?: number };
export type DailyOutcome = { tier: 'fail' | 'pass' | 'perfect'; streak: number; bonus: Prize | null; coinsEarned: number; pass: number };
export type DailyStatus = {
  played: boolean; result: FinishResponse | null; streak: number; questions: number; pass: number;
  rewards: Record<'fail' | 'pass' | 'perfect', Prize>; streakBonus: Record<string, Prize>;
};
export type ReportReason = 'wrong_answer' | 'unclear' | 'answer_in_question';

export type Achievement = {
  key: string; icon: string; title: string; desc: string; goal: number; diamonds: number;
  progress: number; done: boolean; claimed: boolean;
};
export type AchievementsResponse = { achievements: Achievement[]; unclaimed: number };
export type RecentOpponent = { id: number; nickname: string; avatar: string; wins: number; losses: number; reachable: boolean };
