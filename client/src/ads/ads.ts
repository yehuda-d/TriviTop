import { AdEventType, InterstitialAd, RewardedAd, RewardedAdEventType, TestIds } from 'react-native-google-mobile-ads';
import { economy, type AdPurpose } from '@/api/economy';
import { withMusicPaused } from '@/sound/sound';
import { AdCancelledError } from './errors';

export { AdCancelledError };

// Rewarded and interstitial ads exist only in the Android app (see ads.web.ts).
export const adsAvailable = true;

const REWARDED_ID = process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID || TestIds.REWARDED;
const INTERSTITIAL_ID = process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID || TestIds.INTERSTITIAL;
const TRUST_CLIENT = process.env.EXPO_PUBLIC_ADS_TRUST_CLIENT === 'true';

// Shows a rewarded ad tied to a server-side reward. Resolves with the rewardId once the user earned it.
// The server grants it via AdMob SSV (customData = rewardId); callers retry their paid action on ad_not_verified.
export async function showRewarded(purpose: AdPurpose, ref?: string): Promise<string> {
  const { rewardId, granted } = await economy.adIntent(purpose, ref);
  if (granted) return rewardId; // no-ads purchase: instant reward

  await withMusicPaused(() => new Promise<void>((resolve, reject) => {
    const ad = RewardedAd.createForAdRequest(REWARDED_ID, {
      serverSideVerificationOptions: { customData: rewardId },
    });
    let earned = false;
    ad.addAdEventListener(RewardedAdEventType.LOADED, () => { ad.show().catch(reject); });
    ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { earned = true; });
    ad.addAdEventListener(AdEventType.CLOSED, () => (earned ? resolve() : reject(new AdCancelledError())));
    ad.addAdEventListener(AdEventType.ERROR, () => reject(new AdCancelledError()));
    ad.load();
  }));

  if (TRUST_CLIENT) await economy.devGrant(rewardId).catch(() => {});
  return rewardId;
}

// Never throws: a failed interstitial just means no ad this time.
export async function showInterstitial(): Promise<void> {
  try {
    await withMusicPaused(() => new Promise<void>((resolve) => {
      const ad = InterstitialAd.createForAdRequest(INTERSTITIAL_ID);
      ad.addAdEventListener(AdEventType.LOADED, () => { ad.show().catch(() => resolve()); });
      ad.addAdEventListener(AdEventType.CLOSED, () => resolve());
      ad.addAdEventListener(AdEventType.ERROR, () => resolve());
      ad.load();
      setTimeout(resolve, 8000); // don't block navigation if the ad never loads
    }));
  } catch {
    // ignore
  }
}
