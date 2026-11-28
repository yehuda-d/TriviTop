import { buy, recoverPurchases, restore } from '../iap';

const mockCalls: string[] = [];
let mockPurchaseListener: ((p: unknown) => void) | null = null;

jest.mock('expo-iap', () => ({
  initConnection: jest.fn(async () => true),
  fetchProducts: jest.fn(async () => []),
  requestPurchase: jest.fn(async () => { setTimeout(() => mockPurchaseListener?.({ productId: 'diamonds_small', purchaseToken: 'tok-1' }), 0); return null; }),
  finishTransaction: jest.fn(async () => { mockCalls.push('finish'); }),
  getAvailablePurchases: jest.fn(async () => [{ productId: 'no_ads', purchaseToken: 'na-1' }]),
  purchaseUpdatedListener: (fn: (p: unknown) => void) => { mockPurchaseListener = fn; return { remove: () => { mockPurchaseListener = null; } }; },
  purchaseErrorListener: () => ({ remove: () => {} }),
}));
jest.mock('@/api/economy', () => ({ economy: { verifyPurchase: jest.fn() } }));
const { economy } = jest.requireMock('@/api/economy');
const iap = jest.requireMock('expo-iap');

beforeEach(() => { mockCalls.length = 0; jest.clearAllMocks(); });

test('buy verifies on the server before finishing the transaction', async () => {
  economy.verifyPurchase.mockImplementation(async () => { mockCalls.push('verify'); return { granted: true, user: { diamonds: 100 } }; });
  const { user } = await buy('diamonds_small');
  expect(mockCalls).toEqual(['verify', 'finish']);
  expect(iap.finishTransaction).toHaveBeenCalledWith(expect.objectContaining({ isConsumable: true }));
  expect(user).toMatchObject({ diamonds: 100 });
});

test('a failed verification does not finish the transaction', async () => {
  economy.verifyPurchase.mockRejectedValue(new Error('invalid'));
  await expect(buy('diamonds_small')).rejects.toThrow();
  expect(iap.finishTransaction).not.toHaveBeenCalled();
});

test('restore verifies an owned no_ads purchase', async () => {
  economy.verifyPurchase.mockResolvedValue({ granted: true, user: { noAds: true } });
  expect(await restore()).toMatchObject({ noAds: true });
  expect(economy.verifyPurchase).toHaveBeenCalledWith('no_ads', 'na-1');
});

test('recoverPurchases verifies and finishes leftover consumables, keeping failed ones', async () => {
  iap.getAvailablePurchases.mockResolvedValueOnce([
    { productId: 'diamonds_large', purchaseToken: 'c-1' },
    { productId: 'diamonds_small', purchaseToken: 'c-2' },
  ]);
  economy.verifyPurchase.mockImplementation(async (_id: string, token: string) => {
    if (token === 'c-2') throw new Error('server down');
    return { granted: true, user: { diamonds: 900 } };
  });
  const user = await recoverPurchases();
  expect(user).toMatchObject({ diamonds: 900 });
  expect(iap.finishTransaction).toHaveBeenCalledTimes(1);
  expect(iap.finishTransaction).toHaveBeenCalledWith(expect.objectContaining({ isConsumable: true, purchase: expect.objectContaining({ purchaseToken: 'c-1' }) }));
});
