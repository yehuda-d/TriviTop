import { act, renderHook } from '@testing-library/react-native';
import type { StartQuizResponse } from '@/api/types';
import { useQuiz } from '../useQuiz';

jest.mock('@/api/client', () => ({
  ApiError: jest.requireActual('@/api/client').ApiError,
  api: {
    answer: jest.fn(async () => ({ correct: true, correctAnswer: 'א', explanation: null })),
    moreQuestions: jest.fn(async () => ({
      questions: Array.from({ length: 10 }, (_, i) => ({ id: 100 + i, text: `נוספת${i}`, answers: ['א', 'ב', 'ג', 'ד'], imageUrl: null })),
      exhausted: false,
    })),
    finishQuiz: jest.fn(async () => ({ correct: 10, total: 10, stars: 3, prevStars: 0, diamondsEarned: 20, xpEarned: 100, user: { id: 1, nickname: 'x', avatar: '🦁', diamonds: 120, xp: 100 } })),
  },
}));
const { api, ApiError } = jest.requireMock('@/api/client');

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

test('already_answered response recovers the stored feedback', async () => {
  api.answer.mockRejectedValueOnce(new ApiError(400, 'x', 'already_answered', { correct: false, correctAnswer: 'ב', explanation: null }));
  const { result } = await renderHook(() => useQuiz(start));
  await act(async () => { result.current.choose('א'); });
  expect(result.current.state).toBe('feedback');
  expect(result.current.feedback).toEqual({ correct: false, correctAnswer: 'ב', explanation: null });
});

test('a failed timeout submit is not resent automatically', async () => {
  api.answer.mockRejectedValueOnce(new ApiError(0, 'אין חיבור לשרת'));
  const { result } = await renderHook(() => useQuiz(start));
  await act(async () => { jest.advanceTimersByTime(30_000); });
  await act(async () => { jest.advanceTimersByTime(10_000); });
  expect(api.answer).toHaveBeenCalledTimes(1);
  expect(result.current.state).toBe('answering');
  expect(result.current.error).toBe('אין חיבור לשרת');
  await act(async () => { result.current.choose('א'); });
  expect(api.answer).toHaveBeenCalledTimes(2);
  expect(result.current.state).toBe('feedback');
});

test('timer keeps running while the app is backgrounded (deadline-based)', async () => {
  const { result } = await renderHook(() => useQuiz(start));
  // Simulate the OS freezing JS timers: the clock moves 20s but no interval ticks fire.
  await act(async () => { jest.setSystemTime(Date.now() + 20_000); });
  await act(async () => { jest.advanceTimersByTime(1_000); });
  expect(result.current.secondsLeft).toBe(9);
});

jest.mock('@/api/economy', () => ({
  economy: {
    hint: jest.fn(async () => ({ removed: ['ב', 'ג'], user: { id: 1, nickname: 'x', avatar: '🦁', diamonds: 80, xp: 0 } })),
    skip: jest.fn(async () => ({ replacement: { id: 99, text: 'חדשה', answers: ['1', '2', '3', '4'], imageUrl: null }, user: { id: 1, nickname: 'x', avatar: '🦁', diamonds: 50, xp: 0 } })),
    reveal: jest.fn(async () => ({ correctAnswer: 'א', user: { id: 1, nickname: 'x', avatar: '🦁', diamonds: 0, xp: 0 } })),
    revive: jest.fn(),
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${Math.random()}` }));
const { economy } = jest.requireMock('@/api/economy');

test('hint stores removed answers; a double tap sends one request', async () => {
  const { result } = await renderHook(() => useQuiz(start));
  let user;
  await act(async () => {
    const a = result.current.applyHelper('hint', 'diamonds');
    const b = result.current.applyHelper('hint', 'diamonds');
    [user] = await Promise.all([a, b]);
  });
  expect(economy.hint).toHaveBeenCalledTimes(1);
  expect(economy.hint.mock.calls[0][1]).toMatchObject({ questionId: 1, payWith: 'diamonds' });
  expect(result.current.removed).toEqual(['ב', 'ג']);
  expect(result.current.used.hint).toBe(1);
  expect(user).toMatchObject({ diamonds: 80 });
});

test('skip swaps the current question in place; reveal marks the answer', async () => {
  const { result } = await renderHook(() => useQuiz(start));
  await act(async () => { await result.current.applyHelper('skip', 'diamonds'); });
  expect(result.current.question.id).toBe(99);
  expect(result.current.index).toBe(0);
  await act(async () => { await result.current.applyHelper('reveal', 'diamonds'); });
  expect(result.current.revealed).toBe('א');
});

test('a failed helper call is retried with the same requestId', async () => {
  economy.hint.mockRejectedValueOnce(new Error('network'));
  const { result } = await renderHook(() => useQuiz(start));
  await act(async () => { await result.current.applyHelper('hint', 'diamonds').catch(() => {}); });
  await act(async () => { await result.current.applyHelper('hint', 'diamonds'); });
  const ids = economy.hint.mock.calls.slice(-2).map((c: [string, { requestId: string }]) => c[1].requestId);
  expect(ids[0]).toBe(ids[1]);
});

test('the timer pauses (e.g. during an ad) and a skip restarts it for the new question', async () => {
  const { result } = await renderHook(() => useQuiz(start));
  await act(async () => { result.current.pauseTimer(); });
  await act(async () => { jest.advanceTimersByTime(60_000); });
  expect(result.current.state).toBe('answering');
  await act(async () => { result.current.resumeTimer(); });
  await act(async () => { jest.advanceTimersByTime(1_000); });
  expect(result.current.secondsLeft).toBe(29);
  await act(async () => { jest.advanceTimersByTime(20_000); });
  await act(async () => { await result.current.applyHelper('skip', 'diamonds'); });
  await act(async () => { jest.advanceTimersByTime(1_000); });
  expect(result.current.secondsLeft).toBe(29);
});

test('losing the last life switches to failed; revive returns to play; give up finishes', async () => {
  const startWithLives = { ...start, lives: 1 };
  api.answer.mockResolvedValueOnce({ correct: false, correctAnswer: 'א', explanation: null, lives: 0, failed: true });
  const { result } = await renderHook(() => useQuiz(startWithLives));
  expect(result.current.lives).toBe(1);
  await act(async () => { result.current.choose('ב'); });
  expect(result.current.state).toBe('failed');
  expect(result.current.lives).toBe(0);

  economy.revive.mockResolvedValueOnce({ lives: 1, failed: false, user: { id: 1, nickname: 'x', avatar: '🦁', diamonds: 70, xp: 0 } });
  let user;
  await act(async () => { user = await result.current.revive('diamonds'); });
  expect(result.current.state).toBe('feedback');
  expect(result.current.lives).toBe(1);
  expect(user).toMatchObject({ diamonds: 70 });
});

test('giving up after failing finishes the quiz', async () => {
  api.answer.mockResolvedValueOnce({ correct: false, correctAnswer: 'א', explanation: null, lives: 0, failed: true });
  const { result } = await renderHook(() => useQuiz({ ...start, lives: 1 }));
  await act(async () => { result.current.choose('ב'); });
  await act(async () => { result.current.giveUp(); });
  expect(api.finishQuiz).toHaveBeenCalledTimes(1);
  expect(result.current.state).toBe('done');
});

describe('endless free play', () => {
  const endlessStart: StartQuizResponse = { ...start, endless: true, lives: null, topicBest: 4 };

  test('tracks the streak and fetches the next batch near the end, then keeps going', async () => {
    api.answer.mockImplementation(async () => ({ correct: true, correctAnswer: 'א', explanation: null, streak: 1, bestStreak: 1, reward: null }));
    const { result } = await renderHook(() => useQuiz(endlessStart));
    for (let i = 0; i < 10; i++) {
      await act(async () => { result.current.choose('א'); });
      await act(async () => { result.current.next(); });
    }
    expect(api.moreQuestions).toHaveBeenCalledTimes(1);
    expect(api.finishQuiz).not.toHaveBeenCalled();
    expect(result.current.index).toBe(10);
    expect(result.current.question.id).toBe(100);
    expect(result.current.streak).toBe(1);
  });

  test('when the topic runs out of questions the game finishes', async () => {
    api.answer.mockImplementation(async () => ({ correct: true, correctAnswer: 'א', explanation: null, streak: 1, bestStreak: 1, reward: null }));
    api.moreQuestions.mockResolvedValue({ questions: [], exhausted: true });
    const { result } = await renderHook(() => useQuiz(endlessStart));
    for (let i = 0; i < 10; i++) {
      await act(async () => { result.current.choose('א'); });
      await act(async () => { result.current.next(); });
    }
    expect(api.finishQuiz).toHaveBeenCalledTimes(1);
  });

  test('endGame finishes at any time', async () => {
    const { result } = await renderHook(() => useQuiz(endlessStart));
    await act(async () => { result.current.endGame(); });
    expect(api.finishQuiz).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('done');
  });
});
