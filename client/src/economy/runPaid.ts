import type { AdPurpose, PayWith } from '@/api/economy';
import { retryUntilVerified } from './retry';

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

// Free hint token → diamonds → (modal) rewarded ad or store. Returns null when the player backs out.
export async function runPaid<T>(opts: PaidOptions<T>, deps: PaidDeps): Promise<T | null> {
  if (opts.purpose === 'hint' && (opts.tokens ?? 0) > 0) return opts.run('token');
  if (opts.balance >= opts.cost) return opts.run('diamonds');

  const choice = await deps.chooseOption(opts.cost);
  if (choice === 'store') { deps.goToStore(); return null; }
  if (choice === 'cancel') return null;

  const rewardId = await deps.showRewarded(opts.purpose, opts.ref);
  return retryUntilVerified(() => opts.run('ad', rewardId), deps.sleep);
}
