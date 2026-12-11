import { formatPoints } from '../DiamondCounter';

jest.mock('@/components/RewardBurst', () => ({ useRewardTarget: () => {} }));

test('points get thousands separators', () => {
  expect(formatPoints(0)).toBe('0');
  expect(formatPoints(950)).toBe('950');
  expect(formatPoints(1250)).toBe('1,250');
  expect(formatPoints(1234567)).toBe('1,234,567');
});
