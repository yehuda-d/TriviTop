import { router } from 'expo-router';
import { api } from '@/api/client';
import type { StartQuizBody } from '@/api/types';
import { quizStore } from './store';

export async function startQuizAndGo(body: StartQuizBody, replace = false) {
  const start = await api.startQuiz(body);
  quizStore.put(start, body);
  const target = { pathname: '/quiz/[sessionId]' as const, params: { sessionId: start.sessionId } };
  if (replace) router.replace(target); else router.push(target);
}
