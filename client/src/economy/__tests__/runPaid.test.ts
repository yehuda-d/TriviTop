import { ApiError } from '@/api/client';
import { runPaid } from '../runPaid';

const deps = (choice: 'ad' | 'store' | 'cancel' = 'ad') => ({
  showRewarded: jest.fn(async () => 'reward-1'),
  chooseOption: jest.fn(async () => choice),
  goToStore: jest.fn(),
  sleep: jest.fn(async () => {}),
});

test('pays with diamonds when the balance covers the cost', async () => {
  const d = deps();
  const run = jest.fn(async () => 'ok');
  expect(await runPaid({ cost: 20, purpose: 'hint', balance: 50, run }, d)).toBe('ok');
  expect(run).toHaveBeenCalledWith('diamonds');
  expect(d.chooseOption).not.toHaveBeenCalled();
});

test('uses a free hint token first', async () => {
  const run = jest.fn(async () => 'ok');
  await runPaid({ cost: 20, purpose: 'hint', balance: 500, tokens: 1, run }, deps());
  expect(run).toHaveBeenCalledWith('token');
});

test('insufficient balance: watch an ad, then pay with the reward', async () => {
  const d = deps('ad');
  const run = jest.fn(async () => 'ok');
  expect(await runPaid({ cost: 30, purpose: 'skip', balance: 5, run }, d)).toBe('ok');
  expect(d.showRewarded).toHaveBeenCalledWith('skip', undefined);
  expect(run).toHaveBeenCalledWith('ad', 'reward-1');
});

test('retries while the server has not yet verified the ad', async () => {
  const d = deps('ad');
  const notYet = new ApiError(402, 'x', 'ad_not_verified');
  const run = jest.fn().mockRejectedValueOnce(notYet).mockRejectedValueOnce(notYet).mockResolvedValue('ok');
  expect(await runPaid({ cost: 30, purpose: 'skip', balance: 0, run }, d)).toBe('ok');
  expect(run).toHaveBeenCalledTimes(3);
});

test('store or cancel resolve to null', async () => {
  const run = jest.fn();
  const store = deps('store');
  expect(await runPaid({ cost: 50, purpose: 'reveal', balance: 0, run }, store)).toBeNull();
  expect(store.goToStore).toHaveBeenCalled();
  expect(await runPaid({ cost: 50, purpose: 'reveal', balance: 0, run }, deps('cancel'))).toBeNull();
  expect(run).not.toHaveBeenCalled();
});
