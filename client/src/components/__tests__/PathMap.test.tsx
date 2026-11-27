import { fireEvent, render, screen } from '@testing-library/react-native';
import type { PathLevel } from '@/api/types';
import { PathMap } from '../PathMap';

const levels: PathLevel[] = Array.from({ length: 25 }, (_, i) => ({
  id: 100 + i,
  world: Math.floor(i / 20) + 1,
  idx: (i % 20) + 1,
  topic: (i + 1) % 4 === 0 ? null : { slug: 'history', name: 'היסטוריה', icon: '🏛️' },
  isBoss: (i % 20) + 1 === 20,
  isReverse: false,
  stars: i === 0 ? 3 : 0,
  unlocked: i <= 1,
}));

test('current level is pressable, locked levels are not', async () => {
  const onPress = jest.fn();
  await render(<PathMap levels={levels} currentLevelId={101} onPressLevel={onPress} />);
  await fireEvent.press(screen.getByTestId('level-101'));
  expect(onPress).toHaveBeenCalledWith(levels[1]);
  await fireEvent.press(screen.getByTestId('level-104'));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('boss level shows a crown and worlds get banners', async () => {
  await render(<PathMap levels={levels} currentLevelId={101} onPressLevel={() => {}} />);
  expect(screen.getByTestId('level-119')).toHaveTextContent('👑');
  expect(screen.getByText('עולם 2')).toBeTruthy();
  expect(screen.getByText('★★★')).toBeTruthy();
});
