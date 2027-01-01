import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { adsAvailable, showRewarded } from '@/ads/ads';
import { PayModal } from '@/components/PayModal';
import { storeAvailable } from '@/store/iap';
import { paywallOptions } from './paywallOptions';
import { runPaid, type PaidOptions } from './runPaid';

const OPTIONS = paywallOptions(adsAvailable, storeAvailable);

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

// Wraps runPaid with the "not enough diamonds" modal.
export function usePaywall() {
  const [cost, setCost] = useState<number | null>(null);
  const resolver = useRef<((c: 'ad' | 'store' | 'cancel') => void) | null>(null);

  const chooseOption = useCallback((c: number) => new Promise<'ad' | 'store' | 'cancel'>((resolve) => {
    resolver.current = resolve;
    setCost(c);
  }), []);

  const onChoose = useCallback((choice: 'ad' | 'store' | 'cancel') => {
    setCost(null);
    resolver.current?.(choice);
    resolver.current = null;
  }, []);

  const pay = useCallback(<T,>(opts: PaidOptions<T>) => runPaid(opts, {
    showRewarded, chooseOption, sleep, goToStore: () => router.push('/store'),
  }), [chooseOption]);

  return { pay, modal: <PayModal cost={cost} options={OPTIONS} onChoose={onChoose} /> };
}
