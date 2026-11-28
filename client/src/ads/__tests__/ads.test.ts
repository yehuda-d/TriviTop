import { AdCancelledError, showRewarded } from '../ads';

const listeners: Record<string, (...args: unknown[]) => void> = {};
const created: { unitId: string; opts: { serverSideVerificationOptions?: { customData?: string } } }[] = [];

jest.mock('react-native-google-mobile-ads', () => ({
  TestIds: { REWARDED: 'test-rewarded', INTERSTITIAL: 'test-interstitial' },
  RewardedAdEventType: { LOADED: 'loaded', EARNED_REWARD: 'earned' },
  AdEventType: { CLOSED: 'closed', ERROR: 'error', LOADED: 'iloaded' },
  RewardedAd: {
    createForAdRequest: (unitId: string, opts: never) => {
      created.push({ unitId, opts });
      return {
        addAdEventListener: (type: string, fn: (...a: unknown[]) => void) => { listeners[type] = fn; return () => {}; },
        load: () => setTimeout(() => listeners.loaded?.(), 0),
        show: jest.fn(async () => {}),
      };
    },
  },
  InterstitialAd: { createForAdRequest: jest.fn() },
}));

jest.mock('@/api/economy', () => ({ economy: { adIntent: jest.fn(), devGrant: jest.fn(async () => {}) } }));
const { economy } = jest.requireMock('@/api/economy');

beforeEach(() => { created.length = 0; Object.keys(listeners).forEach(k => delete listeners[k]); jest.clearAllMocks(); });

test('no-ads users get the reward without loading an ad', async () => {
  economy.adIntent.mockResolvedValue({ rewardId: 'r1', granted: true });
  await expect(showRewarded('hint', 's1')).resolves.toBe('r1');
  expect(created).toHaveLength(0);
});

test('earning the reward resolves with the rewardId passed as SSV custom data', async () => {
  economy.adIntent.mockResolvedValue({ rewardId: 'r2', granted: false });
  const p = showRewarded('wheel');
  await new Promise(r => setTimeout(r, 5));
  listeners.earned?.({ type: 'coins', amount: 1 });
  listeners.closed?.();
  await expect(p).resolves.toBe('r2');
  expect(created[0].opts.serverSideVerificationOptions?.customData).toBe('r2');
});

test('closing the ad early rejects with AdCancelledError', async () => {
  economy.adIntent.mockResolvedValue({ rewardId: 'r3', granted: false });
  const p = showRewarded('skip');
  await new Promise(r => setTimeout(r, 5));
  listeners.closed?.();
  await expect(p).rejects.toBeInstanceOf(AdCancelledError);
});
