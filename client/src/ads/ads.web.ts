// Web is a development preview only: no ads.
import { AdCancelledError } from './errors';

export { AdCancelledError };

export async function showRewarded(): Promise<string> {
  throw new AdCancelledError();
}

export async function showInterstitial(): Promise<void> {}
