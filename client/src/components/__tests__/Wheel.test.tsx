import { angleFor, prizeLabel } from '../Wheel';

const norm = (a: number) => ((a % 360) + 360) % 360;

test('segment 0 lands under the top pointer', () => {
  expect(norm(angleFor(0, 7))).toBeCloseTo(norm(-(360 / 7) / 2), 5);
});

test('each further segment needs one more segment of rotation back', () => {
  expect(norm(angleFor(3, 7) - angleFor(0, 7))).toBeCloseTo(norm(-3 * (360 / 7)), 5);
});

test('includes full turns for the animation', () => {
  expect(angleFor(0, 7, 5)).toBeGreaterThanOrEqual(5 * 360 - 360);
});

test('coin prizes show the amount with the coin icon', () => {
  expect(prizeLabel({ type: 'coins', amount: 20 })).toEqual({ value: '20', icon: '🪙' });
});

test('double xp shows x2 with the lightning icon', () => {
  expect(prizeLabel({ type: 'double_xp', minutes: 60 })).toEqual({ value: 'x2', icon: '⚡' });
});
