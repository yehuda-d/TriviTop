import { ApiError } from '@/api/client';
import { retryUntilVerified } from '../retry';

test('retries ad_not_verified, then returns', async () => {
  const fn = jest.fn().mockRejectedValueOnce(new ApiError(402, 'x', 'ad_not_verified')).mockResolvedValue('ok');
  expect(await retryUntilVerified(fn, async () => {})).toBe('ok');
  expect(fn).toHaveBeenCalledTimes(2);
});

test('other errors are thrown immediately', async () => {
  const fn = jest.fn().mockRejectedValue(new ApiError(409, 'x', 'no_spins_left'));
  await expect(retryUntilVerified(fn, async () => {})).rejects.toMatchObject({ code: 'no_spins_left' });
  expect(fn).toHaveBeenCalledTimes(1);
});
