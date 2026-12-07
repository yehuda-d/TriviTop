const mockStore = new Map<string, string>();
jest.mock('@/api/tokenStorage', () => ({
  tokenStorage: {
    get: async (k: string) => mockStore.get(k) ?? null,
    set: async (k: string, v: string) => { mockStore.set(k, v); },
    remove: async (k: string) => { mockStore.delete(k); },
  },
}));
const mockRequestReview = jest.fn(() => Promise.resolve());
jest.mock('expo-store-review', () => ({ isAvailableAsync: () => Promise.resolve(true), requestReview: () => mockRequestReview() }));

const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  mockStore.clear();
  mockRequestReview.mockClear();
  jest.resetModules();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

// Each call is a fresh app session (the module remembers it asked during one run).
async function ask() {
  jest.resetModules();
  const { maybeAskForReview } = require('@/review');
  await maybeAskForReview();
  jest.runAllTimers();
}

test('not before two weeks of play', async () => {
  mockStore.set('trivitop_first_seen', String(Date.now() - 13 * DAY));
  await ask();
  expect(mockRequestReview).not.toHaveBeenCalled();
});

test('after two weeks it asks once, then waits 60 days', async () => {
  mockStore.set('trivitop_first_seen', String(Date.now() - 15 * DAY));
  await ask();
  expect(mockRequestReview).toHaveBeenCalledTimes(1);
  await ask(); // a later app session, same month
  expect(mockRequestReview).toHaveBeenCalledTimes(1);
  mockStore.set('trivitop_review_asked', String(Date.now() - 61 * DAY));
  await ask();
  expect(mockRequestReview).toHaveBeenCalledTimes(2);
});

test('the first launch is remembered, not overwritten', async () => {
  const { markFirstSeen } = require('@/review');
  mockStore.set('trivitop_first_seen', '123');
  markFirstSeen();
  await Promise.resolve();
  expect(mockStore.get('trivitop_first_seen')).toBe('123');
});
