import { fireEvent, render, screen } from '@testing-library/react-native';
import { GoldButton } from '../GoldButton';

test('renders title and calls onPress', async () => {
  const onPress = jest.fn();
  await render(<GoldButton title="המשך" onPress={onPress} />);
  await fireEvent.press(screen.getByText('המשך'));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('does not call onPress when disabled', async () => {
  const onPress = jest.fn();
  await render(<GoldButton title="גלגל מזל" onPress={onPress} disabled subtitle="בקרוב" />);
  await fireEvent.press(screen.getByText('גלגל מזל'));
  expect(onPress).not.toHaveBeenCalled();
});
