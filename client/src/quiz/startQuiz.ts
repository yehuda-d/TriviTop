import { router } from 'expo-router';
import { api } from '@/api/client';
import type { StartQuizBody } from '@/api/types';
import { showRewarded } from '@/ads/ads';
import { retryUntilVerified } from '@/economy/retry';
import { quizStore } from './store';

export async function startQuizAndGo(body: StartQuizBody, replace = false) {
  const start = await api.startQuiz(body);
  // "Play again" must not resend a used ad reward.
  const stored = body.mode === 'free' ? { mode: body.mode, topicId: body.topicId, difficulty: body.difficulty, reverse: body.reverse } : body;
  quizStore.put(start, stored);
  const target = { pathname: '/quiz/[sessionId]' as const, params: { sessionId: start.sessionId } };
  if (replace) router.replace(target); else router.push(target);
}

// Past the daily free games: one rewarded video = one more game.
export async function startFreeWithAd(body: Extract<StartQuizBody, { mode: 'free' }>, replace = false) {
  const rewardId = await showRewarded('free_game');
  await retryUntilVerified(() => startQuizAndGo({ ...body, payWith: 'ad', rewardId }, replace));
}
