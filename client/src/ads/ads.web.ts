// The browser version has no ads (phase 1 of the web version): every "watch a video" button is hidden.
import { AdCancelledError } from './errors';

export { AdCancelledError };

export const adsAvailable = false;

export async function showRewarded(): Promise<string> {
  throw new AdCancelledError();
}

export async function showInterstitial(): Promise<void> {}
