import { currentBuild, needsUpdate } from '../UpdatePrompt';

jest.mock('expo-application', () => ({ nativeBuildVersion: '6' }));

test('reads the running build', () => {
  expect(currentBuild()).toBe(6);
});

test('offers an update only when the store build is newer', () => {
  expect(needsUpdate(7, 6)).toBe(true);
  expect(needsUpdate(6, 6)).toBe(false);
  expect(needsUpdate(5, 6)).toBe(false);
  expect(needsUpdate(7, null)).toBe(false);
  expect(needsUpdate(undefined, 6)).toBe(false);
});
