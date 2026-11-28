import { ApiError } from '@/api/client';
import type { AdPurpose, PayWith } from '@/api/economy';

export type PaidOptions<T> = {
  cost: number;
  purpose: AdPurpose;
  ref?: string;
  balance: number;
  tokens?: number;
  run: (payWith: PayWith, rewardId?: string) => Promise<T>;
};

export type PaidDeps = {
  showRewarded: (purpose: AdPurpose, ref?: string) => Promise<string>;
  chooseOption: (cost: number) => Promise<'ad' | 'store' | 'cancel'>;
  goToStore: () => void;
  sleep: (ms: number) => Promise<void>;
};

const VERIFY_RETRIES = 4;
const VERIFY_DELAY_MS = 1500;

// Free hint token → diamonds → (modal) rewarded ad or store. Returns null when the player backs out.
export async function runPaid<T>(opts: PaidOptions<T>, deps: PaidDeps): Promise<T | null> {
  if (opts.purpose === 'hint' && (opts.tokens ?? 0) > 0) return opts.run('token');
  if (opts.balance >= opts.cost) return opts.run('diamonds');

  const choice = await deps.chooseOption(opts.cost);
  if (choice === 'store') { deps.goToStore(); return null; }
  if (choice === 'cancel') return null;

  const rewardId = await deps.showRewarded(opts.purpose, opts.ref);
  // AdMob's server-side verification can land a moment after the ad closes.
  for (let attempt = 0; ; attempt++) {
    try {
      return await opts.run('ad', rewardId);
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'ad_not_verified') || attempt >= VERIFY_RETRIES) throw e;
      await deps.sleep(VERIFY_DELAY_MS);
    }
  }
}
