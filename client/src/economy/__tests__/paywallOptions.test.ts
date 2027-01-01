import { paywallOptions } from '../paywallOptions';

test('offers an ad and the store when both exist (Android)', () => {
  expect(paywallOptions(true, true)).toEqual(['ad', 'store']);
});

test('offers nothing on web, where there are no ads and no store', () => {
  expect(paywallOptions(false, false)).toEqual([]);
});

test('offers only the store when ads are unavailable', () => {
  expect(paywallOptions(false, true)).toEqual(['store']);
});
