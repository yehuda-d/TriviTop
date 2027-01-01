import { isBusyScreen, isIosSafari, onSignInNudge, requestSignInNudge, shouldNudgeSignIn, shouldShowHomeGuide } from '../nudges';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.UTC(2027, 0, 1, 12);

describe('shouldNudgeSignIn', () => {
  test('never nudges a player who is already signed in', () => {
    expect(shouldNudgeSignIn({ linked: true, lastShownAt: null, now })).toBe(false);
  });
  test('nudges when it was never shown', () => {
    expect(shouldNudgeSignIn({ linked: false, lastShownAt: null, now })).toBe(true);
  });
  test('waits a full day between nudges', () => {
    expect(shouldNudgeSignIn({ linked: false, lastShownAt: now - 23 * HOUR, now })).toBe(false);
    expect(shouldNudgeSignIn({ linked: false, lastShownAt: now - 25 * HOUR, now })).toBe(true);
  });
});

describe('isIosSafari', () => {
  const iphoneSafari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  const iphoneChrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
  const androidChrome = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';

  test('iPhone Safari', () => expect(isIosSafari(iphoneSafari)).toBe(true));
  test('Chrome on iPhone has no "add to home screen" in the share sheet', () => expect(isIosSafari(iphoneChrome)).toBe(false));
  test('Android Chrome', () => expect(isIosSafari(androidChrome)).toBe(false));
  test('iPad reporting as a Mac, recognised by its touch screen', () => {
    expect(isIosSafari(mac, 5)).toBe(true);
    expect(isIosSafari(mac, 0)).toBe(false);
  });
});

describe('shouldShowHomeGuide', () => {
  const base = { iosSafari: true, standalone: false, linked: true, dismissedAt: null, now };
  test('not for guests: the home-screen app has its own storage on iPhone, so a guest would start over there', () => {
    expect(shouldShowHomeGuide({ ...base, linked: false })).toBe(false);
  });
  test('not once the game is already on the home screen', () => {
    expect(shouldShowHomeGuide({ ...base, standalone: true })).toBe(false);
  });
  test('not outside iPhone Safari', () => {
    expect(shouldShowHomeGuide({ ...base, iosSafari: false })).toBe(false);
  });
  test('shows the first time, then waits three days after "got it"', () => {
    expect(shouldShowHomeGuide(base)).toBe(true);
    expect(shouldShowHomeGuide({ ...base, dismissedAt: now - 2 * DAY })).toBe(false);
    expect(shouldShowHomeGuide({ ...base, dismissedAt: now - 4 * DAY })).toBe(true);
  });
});

test('requestSignInNudge does nothing in the native app', () => {
  const fn = jest.fn();
  const off = onSignInNudge(fn);
  requestSignInNudge('result');
  off();
  expect(fn).not.toHaveBeenCalled();
});

test('the nudge waits while a question timer may be running', () => {
  expect(isBusyScreen('/quiz/abc123')).toBe(true);
  expect(isBusyScreen('/duel/room')).toBe(true);
  expect(isBusyScreen('/result')).toBe(false);
  expect(isBusyScreen('/')).toBe(false);
});
