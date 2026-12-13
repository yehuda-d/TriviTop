import { strings } from '@/strings/he';
import { fetchWithTimeout } from './http';
import { clearToken, ensureGuest } from './session';
import type {
  AchievementsResponse, AnswerResponse, DailyStatus, FinishResponse, FreeStatus, Leaderboard, LeaderboardPeriod, MoreQuestionsResponse, PathResponse, RecentOpponent, ReportReason, SpecialTopic, SpecialTopicsResponse, StartQuizBody, StartQuizResponse, Topic, User,
} from './types';

export class ApiError extends Error {
  constructor(public status: number, public userMessage: string, public code?: string, public data?: unknown) {
    super(`${status} ${code ?? ''}`.trim());
    this.name = 'ApiError';
  }
}

const USER_MESSAGES: Record<string, string> = {
  not_enough_questions: strings.notEnoughQuestions,
  free_limit: strings.freeLimitReached,
  avatar_locked: strings.avatarLocked,
  daily_done: strings.dailyDone,
  feedback_limit: strings.feedbackLimit,
  topic_locked: strings.topicLocked,
  rate_limited: strings.rateLimited,
};

type Opts = { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown };

async function once(path: string, { method = 'GET', body }: Opts): Promise<Response> {
  const token = await ensureGuest();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetchWithTimeout(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function attempt(path: string, opts: Opts): Promise<Response> {
  const retries = (opts.method ?? 'GET') === 'GET' ? 1 : 0;
  for (let i = 0; ; i++) {
    try {
      return await once(path, opts);
    } catch {
      if (i >= retries) throw new ApiError(0, strings.errorNetwork);
    }
  }
}

export async function request<T>(path: string, opts: Opts = {}): Promise<T> {
  let res = await attempt(path, opts);
  if (res.status === 401) {
    await clearToken();
    res = await attempt(path, opts);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = (data as { error?: string }).error;
    throw new ApiError(res.status, (code && USER_MESSAGES[code]) || strings.errorGeneric, code, data);
  }
  return data as T;
}

export type AppVersion = { latest: number; message: string; storeUrl: string };

export const api = {
  getMe: () => request<User>('/api/me'),
  updateMe: (body: { nickname?: string; avatar?: string }) => request<User>('/api/me', { method: 'PATCH', body }),
  deleteMe: () => request<void>('/api/me', { method: 'DELETE' }),
  getTopics: () => request<Topic[]>('/api/topics'),
  specialTopics: () => request<SpecialTopicsResponse>('/api/topics/special'),
  unlockTopic: (id: number) => request<{ topic: SpecialTopic; user: User }>(`/api/topics/${id}/unlock`, { method: 'POST' }),
  getPath: () => request<PathResponse>('/api/path'),
  startQuiz: (body: StartQuizBody) => request<StartQuizResponse>('/api/quiz/start', { method: 'POST', body }),
  answer: (sessionId: string, questionId: number, answer: string | null) =>
    request<AnswerResponse>(`/api/quiz/${sessionId}/answer`, { method: 'POST', body: { questionId, answer } }),
  moreQuestions: (sessionId: string) => request<MoreQuestionsResponse>(`/api/quiz/${sessionId}/more`, { method: 'POST' }),
  leaderboard: (period: LeaderboardPeriod) => request<Leaderboard>(`/api/leaderboard?period=${period}`),
  freeStatus: () => request<FreeStatus>('/api/quiz/free-status'),
  dailyStatus: () => request<DailyStatus>('/api/quiz/daily-status'),
  finishQuiz: (sessionId: string) => request<FinishResponse>(`/api/quiz/${sessionId}/finish`, { method: 'POST' }),
  reportQuestion: (id: number, reason: ReportReason) =>
    request<void>(`/api/questions/${id}/report`, { method: 'POST', body: { reason } }),
  achievements: () => request<AchievementsResponse>('/api/achievements'),
  claimAchievement: (key: string) =>
    request<{ diamonds: number; user: User }>(`/api/achievements/${encodeURIComponent(key)}/claim`, { method: 'POST' }),
  sendFeedback: (body: { message: string; appVersion?: string; device?: string }) =>
    request<void>('/api/feedback', { method: 'POST', body }),
  savePushToken: (token: string, build: number | null) => request<void>('/api/me/push-token', { method: 'POST', body: { token, build } }),
  appVersion: () => request<AppVersion>('/api/app/version'),
  duelRecent: () => request<{ opponents: RecentOpponent[] }>('/api/duel/recent'),
};
