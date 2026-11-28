import { ApiError } from '@/api/client';

const defaultSleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

// After a rewarded ad, AdMob's server-side verification can reach our server a moment later.
// Retry the paid action while the server still answers ad_not_verified.
export async function retryUntilVerified<T>(
  fn: () => Promise<T>, sleep: (ms: number) => Promise<void> = defaultSleep, retries = 4, delayMs = 1500,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'ad_not_verified') || attempt >= retries) throw e;
      await sleep(delayMs);
    }
  }
}
