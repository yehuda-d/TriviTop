import { Platform, Share } from 'react-native';
import { shareInvite, shareText } from '../share';

jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));

const text = 'עניתי נכון על 9 מתוך 10';
const url = 'https://trivitop.com/play';

test('uses the browser share sheet when there is one', async () => {
  const share = jest.fn(async () => {});
  await expect(shareText(text, url, { share })).resolves.toBe('shared');
  expect(share).toHaveBeenCalledWith({ text, url });
});

test('copies text and link when the browser cannot share', async () => {
  const writeText = jest.fn(async () => {});
  await expect(shareText(text, url, { clipboard: { writeText } })).resolves.toBe('copied');
  expect(writeText).toHaveBeenCalledWith(`${text}\n${url}`);
});

test('fails when it can neither share nor copy', async () => {
  await expect(shareText(text, url, {})).resolves.toBe('failed');
});

test('a cancelled share sheet does not fall back to copying', async () => {
  const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
  const share = jest.fn(async () => { throw abort; });
  const writeText = jest.fn(async () => {});
  await expect(shareText(text, url, { share, clipboard: { writeText } })).resolves.toBe('failed');
  expect(writeText).not.toHaveBeenCalled();
});

describe('shareInvite', () => {
  const g = globalThis as unknown as { navigator?: unknown; alert?: unknown };
  const savedNav = g.navigator;
  afterEach(() => { g.navigator = savedNav; delete g.alert; jest.restoreAllMocks(); });

  test('on web without a share sheet, copies the invite and says so', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const writeText = jest.fn(async () => {});
    g.navigator = { clipboard: { writeText } };
    g.alert = jest.fn();
    await shareInvite('בוא לדו-קרב!', 'https://trivitop.com/invite/AB12');
    expect(writeText).toHaveBeenCalledWith('בוא לדו-קרב!\nhttps://trivitop.com/invite/AB12');
    expect(g.alert).toHaveBeenCalled();
  });

  test('in the app, opens the native share sheet with the message', async () => {
    const spy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await shareInvite('בוא לדו-קרב!', 'https://trivitop.com/invite/AB12');
    expect(spy).toHaveBeenCalledWith({ message: 'בוא לדו-קרב!' });
  });
});
