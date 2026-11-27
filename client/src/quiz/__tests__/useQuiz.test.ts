import { act, renderHook } from '@testing-library/react-native';
import type { StartQuizResponse } from '@/api/types';
import { useQuiz } from '../useQuiz';

jest.mock('@/api/client', () => ({
  api: {
    answer: jest.fn(async () => ({ correct: true, correctAnswer: 'א', explanation: null })),
    finishQuiz: jest.fn(async () => ({ correct: 10, total: 10, stars: 3, prevStars: 0, diamondsEarned: 20, xpEarned: 100, user: { id: 1, nickname: 'x', avatar: '🦁', diamonds: 120, xp: 100 } })),
  },
}));
const { api } = jest.requireMock('@/api/client');

const start: StartQuizResponse = {
  sessionId: 's1',
  questionSeconds: 30,
  questions: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, text: `ש${i}`, answers: ['א', 'ב', 'ג', 'ד'], imageUrl: null })),
};

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => jest.useRealTimers());

test('double tap answers only once', async () => {
  const { result } = await renderHook(() => useQuiz(start));
  await act(async () => { result.current.choose('א'); result.current.choose('ב'); });
  expect(api.answer).toHaveBeenCalledTimes(1);
  expect(api.answer).toHaveBeenCalledWith('s1', 1, 'א');
  expect(result.current.state).toBe('feedback');
  expect(result.current.selected).toBe('א');
});

test('timer running out sends a null answer', async () => {
  const { result } = await renderHook(() => useQuiz(start));
  await act(async () => { jest.advanceTimersByTime(30_000); });
  expect(api.answer).toHaveBeenCalledWith('s1', 1, null);
  expect(result.current.state).toBe('feedback');
});

test('next after the last question finishes once and sets the result', async () => {
  const { result } = await renderHook(() => useQuiz(start));
  for (let i = 0; i < 10; i++) {
    await act(async () => { result.current.choose('א'); });
    await act(async () => { result.current.next(); result.current.next(); });
  }
  expect(api.finishQuiz).toHaveBeenCalledTimes(1);
  expect(result.current.state).toBe('done');
  expect(result.current.result?.stars).toBe(3);
});
