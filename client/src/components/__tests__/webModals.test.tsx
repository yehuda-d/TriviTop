import { render, screen } from '@testing-library/react-native';
import { strings } from '@/strings/he';
import { FailedModal } from '../FailedModal';
import { PayModal } from '../PayModal';

const failedProps = { visible: true, canRevive: true, reviveCost: 30, balance: 100, busy: false, error: null, onAd: jest.fn(), onDiamonds: jest.fn(), onGiveUp: jest.fn() };

test('revive offers a video only where ads exist', async () => {
  await render(<FailedModal {...failedProps} showAd />);
  expect(screen.queryByText(strings.reviveAd)).not.toBeNull();
  await render(<FailedModal {...failedProps} showAd={false} />);
  expect(screen.queryByText(strings.reviveAd)).toBeNull();
  expect(screen.queryByText(strings.reviveDiamonds(30))).not.toBeNull();
});

test('paywall on Android offers a video and the store', async () => {
  await render(<PayModal cost={20} options={['ad', 'store']} onChoose={jest.fn()} />);
  expect(screen.queryByText(strings.watchAd)).not.toBeNull();
  expect(screen.queryByText(strings.buyDiamonds)).not.toBeNull();
  expect(screen.queryByText(strings.cancel)).not.toBeNull();
});

test('paywall on web explains how to earn diamonds and only offers to close', async () => {
  await render(<PayModal cost={20} options={[]} onChoose={jest.fn()} />);
  expect(screen.queryByText(strings.notEnoughDiamondsWeb)).not.toBeNull();
  expect(screen.queryByText(strings.watchAd)).toBeNull();
  expect(screen.queryByText(strings.buyDiamonds)).toBeNull();
  expect(screen.queryByText(strings.close)).not.toBeNull();
});
