import * as SecureStore from 'expo-secure-store';

import { ensureGuest } from '../session';

import { ApiError, api } from '../client';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
    deleteItemAsync: jest.fn(async (k: string) => { store.delete(k); }),
    __store: store,
  };
});

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const json = (status: number, body: unknown) => Promise.resolve({ ok: status < 400, status, json: async () => body } as Response);
const guest = { token: 'tok-1', user: { id: 1, nickname: 'שחקן1234', avatar: '🦁', diamonds: 100, xp: 0 } };

beforeEach(() => {
  store.clear();
  global.fetch = jest.fn();
});

test('concurrent ensureGuest calls create exactly one guest', async () => {
  (global.fetch as jest.Mock).mockImplementation(() => json(201, guest));
  const [a, b] = await Promise.all([ensureGuest(), ensureGuest()]);
  expect(a).toBe('tok-1');
  expect(b).toBe('tok-1');
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(store.get('trivitop_token')).toBe('tok-1');
});

test('network failure becomes ApiError with Hebrew message', async () => {
  store.set('trivitop_token', 'tok-1');
  (global.fetch as jest.Mock).mockRejectedValue(new TypeError('Network request failed'));
  const err = await api.getMe().catch(e => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err.status).toBe(0);
  expect(err.userMessage).toBe('אין חיבור לשרת');
  expect(global.fetch).toHaveBeenCalledTimes(2); // GET retried once
});

test('429 rate_limited becomes a Hebrew "too many requests" message', async () => {
  store.set('trivitop_token', 'tok-1');
  (global.fetch as jest.Mock).mockImplementation(() => json(429, { error: 'rate_limited' }));
  const err = await api.getMe().catch(e => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err.status).toBe(429);
  expect(err.code).toBe('rate_limited');
  expect(err.userMessage).toBe('יותר מדי פעולות בזמן קצר – חכה רגע ונסה שוב');
});

test('401 triggers one re-signup and a successful retry', async () => {
  store.set('trivitop_token', 'stale');
  (global.fetch as jest.Mock)
    .mockImplementationOnce(() => json(401, { error: 'unauthorized' }))
    .mockImplementationOnce(() => json(201, guest))
    .mockImplementationOnce(() => json(200, guest.user));
  const me = await api.getMe();
  expect(me.nickname).toBe('שחקן1234');
  const lastCall = (global.fetch as jest.Mock).mock.calls[2];
  expect(lastCall[1].headers.Authorization).toBe('Bearer tok-1');
});

test('409 not_enough_questions maps to the Hebrew message', async () => {
  store.set('trivitop_token', 'tok-1');
  (global.fetch as jest.Mock).mockImplementation(() => json(409, { error: 'not_enough_questions', message: 'x' }));
  const err = await api.startQuiz({ mode: 'free', topicId: 1, difficulty: 1 }).catch(e => e);
  expect(err.status).toBe(409);
  expect(err.code).toBe('not_enough_questions');
  expect(err.userMessage).toBe('אין מספיק שאלות בנושא הזה כרגע');
  expect(global.fetch).toHaveBeenCalledTimes(1); // POST not retried
});
