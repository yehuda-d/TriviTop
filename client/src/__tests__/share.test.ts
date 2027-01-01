import { shareText } from '../share';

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
