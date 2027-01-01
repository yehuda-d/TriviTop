import { resolveApiUrl } from '../http';

describe('resolveApiUrl', () => {
  it('uses the env var on Android', () => {
    expect(resolveApiUrl('https://x.test', 'android', undefined)).toBe('https://x.test');
  });

  it('falls back to the Render URL on Android without an env var', () => {
    expect(resolveApiUrl(undefined, 'android', undefined)).toBe('https://trivitop.onrender.com');
  });

  it('uses the page origin on web', () => {
    expect(resolveApiUrl(undefined, 'web', 'https://trivitop.com')).toBe('https://trivitop.com');
  });

  it('prefers the real page origin over the build env var on web', () => {
    expect(resolveApiUrl('https://trivitop.onrender.com', 'web', 'https://trivitop.com')).toBe('https://trivitop.com');
  });

  it('keeps the env var on a localhost origin (dev server)', () => {
    expect(resolveApiUrl('http://localhost:3000', 'web', 'http://localhost:8081')).toBe('http://localhost:3000');
  });

  it('strips a trailing slash', () => {
    expect(resolveApiUrl('https://x.test/', 'android', undefined)).toBe('https://x.test');
    expect(resolveApiUrl(undefined, 'web', 'https://trivitop.com/')).toBe('https://trivitop.com');
  });
});
