import type { FinishResponse, StartQuizBody, StartQuizResponse } from '@/api/types';

// In-memory hand-off between screens (quiz data is too large for route params).
type Entry = { start: StartQuizResponse; body: StartQuizBody; result?: FinishResponse };
const sessions = new Map<string, Entry>();

export const quizStore = {
  put(start: StartQuizResponse, body: StartQuizBody) { sessions.set(start.sessionId, { start, body }); },
  get(sessionId: string) { return sessions.get(sessionId); },
  setResult(sessionId: string, result: FinishResponse) {
    const e = sessions.get(sessionId);
    if (e) e.result = result;
  },
};
