import { ApiError } from '@/api/client';
import { linkGoogleAccount } from '../googleFlow';

jest.mock('@/api/economy', () => ({ economy: { linkGoogle: jest.fn(), resolveGoogle: jest.fn() } }));
jest.mock('@/api/session', () => ({ setToken: jest.fn(async () => {}) }));
const { economy } = jest.requireMock('@/api/economy');
const { setToken } = jest.requireMock('@/api/session');

const other = { nickname: 'ותיק', avatar: '🦊', diamonds: 500, xp: 40 };

test('links directly when there is no conflict', async () => {
  economy.linkGoogle.mockResolvedValue({ linked: true, user: { id: 1 } });
  const r = await linkGoogleAccount({ getIdToken: async () => 'tok', choose: jest.fn() });
  expect(r).toEqual({ kind: 'linked', user: { id: 1 } });
});

test('conflict: switching to the saved profile stores the new token', async () => {
  economy.linkGoogle.mockRejectedValue(new ApiError(409, 'x', 'google_conflict', { error: 'google_conflict', other }));
  economy.resolveGoogle.mockResolvedValue({ token: 'new-token', user: { id: 2 } });
  const choose = jest.fn(async () => 'other' as const);
  const r = await linkGoogleAccount({ getIdToken: async () => 'tok', choose });
  expect(choose).toHaveBeenCalledWith(other);
  expect(economy.resolveGoogle).toHaveBeenCalledWith('tok', 'other');
  expect(setToken).toHaveBeenCalledWith('new-token');
  expect(r).toEqual({ kind: 'switched', user: { id: 2 } });
});

test('conflict: keeping the current profile does not touch the token', async () => {
  economy.linkGoogle.mockRejectedValue(new ApiError(409, 'x', 'google_conflict', { error: 'google_conflict', other }));
  economy.resolveGoogle.mockResolvedValue({ user: { id: 1 } });
  setToken.mockClear();
  const r = await linkGoogleAccount({ getIdToken: async () => 'tok', choose: async () => 'current' });
  expect(setToken).not.toHaveBeenCalled();
  expect(r).toEqual({ kind: 'linked', user: { id: 1 } });
});

test('cancelled sign-in returns null', async () => {
  expect(await linkGoogleAccount({ getIdToken: async () => null, choose: jest.fn() })).toBeNull();
});

test('conflict: cancelling (back button) resolves nothing', async () => {
  economy.linkGoogle.mockRejectedValue(new ApiError(409, 'x', 'google_conflict', { error: 'google_conflict', other }));
  economy.resolveGoogle.mockClear();
  const r = await linkGoogleAccount({ getIdToken: async () => 'tok', choose: async () => 'cancel' });
  expect(r).toBeNull();
  expect(economy.resolveGoogle).not.toHaveBeenCalled();
});
